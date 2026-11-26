import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertFfmpegAvailable,
  probeMedia,
  runFfmpeg,
} from "./lib/ffmpeg.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");
const SUPPORTED_FPS = new Set([24, 30, 60]);
const DEFAULT_SAMPLE_RATE = 24000;

function round4(value) {
  return Math.round(value * 10000) / 10000;
}

function assertSupportedFps(fps) {
  if (!SUPPORTED_FPS.has(fps)) {
    throw new Error(
      `Unsupported fps "${String(fps)}". Supported values are 24, 30, or 60.`,
    );
  }
}

function computePerFrameRms(samples, totalFrames, samplesPerFrame) {
  const rms = new Array(totalFrames).fill(0);
  for (let frame = 0; frame < totalFrames; frame++) {
    const start = Math.floor(frame * samplesPerFrame);
    const end = Math.min(
      samples.length,
      Math.floor((frame + 1) * samplesPerFrame),
    );
    if (start >= samples.length || end <= start) {
      rms[frame] = 0;
      continue;
    }
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    rms[frame] = Math.sqrt(sumSq / (end - start));
  }
  return rms;
}

function normalizeSeries(values) {
  let peak = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] > peak) peak = values[i];
  }
  if (peak <= 0) {
    return values.map(() => 0);
  }
  return values.map((v) => round4(Math.min(1, Math.max(0, v / peak))));
}

function computeHopRms(samples, hops, hopSize) {
  const env = new Float64Array(hops);
  let maxVal = 0;
  for (let h = 0; h < hops; h++) {
    const offset = h * hopSize;
    let sumSq = 0;
    for (let i = offset; i < offset + hopSize; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / hopSize);
    env[h] = rms;
    if (rms > maxVal) maxVal = rms;
  }
  return { env, maxVal };
}

function computeLogFlux(env, eps) {
  const flux = new Float64Array(env.length);
  for (let h = 1; h < env.length; h++) {
    flux[h] = Math.max(0, Math.log(env[h] + eps) - Math.log(env[h - 1] + eps));
  }
  return flux;
}

function meanRange(arr, start, end) {
  const s = Math.max(0, start);
  const e = Math.min(arr.length, end);
  if (e <= s) return 0;
  let sum = 0;
  for (let i = s; i < e; i++) {
    sum += arr[i];
  }
  return sum / (e - s);
}

function smoothSeries(values, radius) {
  const out = new Array(values.length).fill(0);
  for (let i = 0; i < values.length; i++) {
    out[i] = meanRange(values, i - radius, i + radius + 1);
  }
  return out;
}

function estimateBpm(beats) {
  if (beats.length < 2) {
    return 128;
  }
  const intervals = [];
  for (let i = 1; i < beats.length; i++) {
    const dt = beats[i].timeSec - beats[i - 1].timeSec;
    if (dt > 0.05) {
      intervals.push(dt);
    }
  }
  if (intervals.length === 0) {
    return 128;
  }
  intervals.sort((a, b) => a - b);
  const mid = Math.floor(intervals.length / 2);
  const medianDt =
    intervals.length % 2 === 1
      ? intervals[mid]
      : (intervals[mid - 1] + intervals[mid]) * 0.5;

  let bpm = 60 / medianDt;
  while (bpm < 70) bpm *= 2;
  while (bpm > 190) bpm /= 2;
  return Math.round(bpm * 10) / 10;
}

function segmentSections(energy, beats, fps, totalFrames) {
  const winRadius = Math.max(1, Math.round(fps * 0.25));
  const smoothed = smoothSeries(energy, winRadius);
  const overallMean = meanRange(energy, 0, totalFrames);
  let peakSmoothed = 0;
  let minSmoothed = Infinity;
  for (let i = 0; i < smoothed.length; i++) {
    if (smoothed[i] > peakSmoothed) peakSmoothed = smoothed[i];
    if (smoothed[i] < minSmoothed) minSmoothed = smoothed[i];
  }
  if (!Number.isFinite(minSmoothed)) minSmoothed = 0;

  const makeSection = (startFrame, endFrame, label) => ({
    startFrame,
    endFrame,
    label,
    avgEnergy: round4(meanRange(energy, startFrame, endFrame)),
  });

  const dropBeats = beats.filter((b) => b.kind === "drop");
  const rawSections = [];

  if (dropBeats.length > 0) {
    const firstDrop = dropBeats[0].frame;
    if (firstDrop > 0) {
      const preMean = meanRange(energy, 0, firstDrop);
      if (firstDrop >= Math.round(fps * 1.5)) {
        const mid = Math.floor(firstDrop / 2);
        const firstHalf = meanRange(energy, 0, mid);
        const secondHalf = meanRange(energy, mid, firstDrop);
        if (secondHalf > firstHalf * 1.35 && secondHalf > 0.12) {
          rawSections.push(makeSection(0, mid, "intro"));
          rawSections.push(makeSection(mid, firstDrop, "buildup"));
        } else {
          rawSections.push(
            makeSection(0, firstDrop, preMean < 0.25 ? "intro" : "buildup"),
          );
        }
      } else {
        rawSections.push(
          makeSection(0, firstDrop, preMean < 0.25 ? "intro" : "buildup"),
        );
      }
    }

    const dropPeak = Math.max(
      0.1,
      ...smoothed.slice(firstDrop, totalFrames),
    );
    const minOutroFrames = Math.max(1, Math.round(fps * 0.8));
    let lastActiveFrame = totalFrames - 1;
    while (
      lastActiveFrame > firstDrop &&
      smoothed[lastActiveFrame] < dropPeak * 0.35
    ) {
      lastActiveFrame--;
    }

    const outroStart = lastActiveFrame + 1;
    if (
      totalFrames - outroStart >= minOutroFrames &&
      outroStart - firstDrop >= Math.max(1, Math.round(fps * 0.3))
    ) {
      rawSections.push(makeSection(firstDrop, outroStart, "drop"));
      rawSections.push(makeSection(outroStart, totalFrames, "outro"));
    } else {
      rawSections.push(makeSection(firstDrop, totalFrames, "drop"));
    }
  } else if (peakSmoothed <= 0 || minSmoothed >= peakSmoothed * 0.5) {
    const label = overallMean >= 0.4 ? "drop" : "intro";
    rawSections.push(makeSection(0, totalFrames, label));
  } else {
    const highThresh = peakSmoothed * 0.55;
    let firstHigh = -1;
    let lastHigh = -1;
    for (let f = 0; f < totalFrames; f++) {
      if (smoothed[f] >= highThresh) {
        if (firstHigh === -1) firstHigh = f;
        lastHigh = f;
      }
    }

    if (firstHigh === -1) {
      rawSections.push(makeSection(0, totalFrames, "intro"));
    } else {
      if (firstHigh > 0) {
        rawSections.push(makeSection(0, firstHigh, "intro"));
      }
      const dropEnd = lastHigh + 1;
      rawSections.push(makeSection(firstHigh, dropEnd, "drop"));
      if (dropEnd < totalFrames) {
        rawSections.push(makeSection(dropEnd, totalFrames, "outro"));
      }
    }
  }

  // Filter any empty segments and guarantee strict contiguity across [0, totalFrames]
  const clean = rawSections.filter((s) => s.endFrame > s.startFrame);
  if (clean.length === 0) {
    return [makeSection(0, totalFrames, "intro")];
  }
  clean[0].startFrame = 0;
  for (let i = 1; i < clean.length; i++) {
    clean[i].startFrame = clean[i - 1].endFrame;
  }
  clean[clean.length - 1].endFrame = totalFrames;
  return clean.map((s) => makeSection(s.startFrame, s.endFrame, s.label));
}

/**
 * Pure audio analyzer computing per-frame RMS energy/bass, 10ms onset-flux beats,
 * BPM estimate in [70, 190], and contiguous section labels across [0, totalFrames].
 */
export function analyzeAudioSamples(
  bassSamples,
  fullSamples,
  fps,
  totalFrames,
  sampleRate = DEFAULT_SAMPLE_RATE,
) {
  assertSupportedFps(fps);
  if (!Number.isInteger(totalFrames) || totalFrames < 1) {
    throw new Error(`Invalid totalFrames "${String(totalFrames)}".`);
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error(`Invalid sampleRate "${String(sampleRate)}".`);
  }

  const samplesPerFrame = sampleRate / fps;
  const fullRms = computePerFrameRms(fullSamples, totalFrames, samplesPerFrame);
  const bassRms = computePerFrameRms(bassSamples, totalFrames, samplesPerFrame);

  const energy = normalizeSeries(fullRms);
  const bass = normalizeSeries(bassRms);

  // 10ms hop onset-flux detection
  const hop = Math.max(1, Math.round(sampleRate / 100));
  const minSampleLen = Math.min(bassSamples.length, fullSamples.length);
  const hops = Math.floor(minSampleLen / hop);

  const beats = [];
  if (hops >= 4) {
    const { env: bassEnv, maxVal: maxBassRms } = computeHopRms(
      bassSamples,
      hops,
      hop,
    );
    const { env: fullEnv, maxVal: maxFullRms } = computeHopRms(
      fullSamples,
      hops,
      hop,
    );

    const bassEps = Math.max(1e-3, maxBassRms * 0.02);
    const fullEps = Math.max(1e-3, maxFullRms * 0.02);

    const bassFlux = computeLogFlux(bassEnv, bassEps);
    const fullFlux = computeLogFlux(fullEnv, fullEps);

    const onset = new Float64Array(hops);
    for (let h = 0; h < hops; h++) {
      onset[h] = bassFlux[h] + fullFlux[h];
    }

    const minSepHops = Math.max(1, Math.round((0.12 * sampleRate) / hop));
    const candidates = [];
    for (let h = 1; h < hops - 1; h++) {
      if (onset[h] <= 0) continue;
      const winStart = Math.max(1, h - 4);
      const winEnd = Math.min(hops - 1, h + 4);
      let isPeak = true;
      for (let k = winStart; k <= winEnd; k++) {
        if (onset[k] > onset[h]) {
          isPeak = false;
          break;
        }
      }
      if (!isPeak) continue;

      const prev = candidates[candidates.length - 1];
      if (prev && h - prev.h < minSepHops) {
        if (onset[h] > prev.v) {
          candidates[candidates.length - 1] = { h, v: onset[h] };
        }
        continue;
      }
      candidates.push({ h, v: onset[h] });
    }

    let maxOnset = 0;
    for (const c of candidates) {
      if (c.v > maxOnset) maxOnset = c.v;
    }

    if (maxOnset > 0 && maxFullRms > 0) {
      const sortedVals = candidates.map((c) => c.v).sort((a, b) => a - b);
      const percentileCutoff =
        candidates.length > 8
          ? sortedVals[Math.floor(sortedVals.length * 0.45)]
          : 0;
      const minThreshold = Math.max(maxOnset * 0.25, percentileCutoff);

      const oneSecHops = Math.max(20, Math.round(sampleRate / hop));
      const minDropPreHops = Math.round((0.4 * sampleRate) / hop);
      const minDropCooldownHops = Math.round((1.5 * sampleRate) / hop);
      let lastDropH = -minDropCooldownHops;

      const byFrame = new Map();

      for (const c of candidates) {
        if (c.v < minThreshold) continue;
        if (fullEnv[c.h] < maxFullRms * 0.08) continue;

        const strength = round4(Math.min(1, c.v / maxOnset));
        const frame = Math.min(
          totalFrames - 1,
          Math.max(0, Math.round(((c.h * hop) / sampleRate) * fps)),
        );

        let kind;
        const prevMean = meanRange(fullEnv, c.h - oneSecHops, c.h);
        const nextMean = meanRange(fullEnv, c.h, c.h + oneSecHops);

        if (
          c.h >= minDropPreHops &&
          strength >= 0.45 &&
          c.h - lastDropH >= minDropCooldownHops &&
          nextMean >= maxFullRms * 0.2 &&
          prevMean < nextMean * 0.4 &&
          nextMean > prevMean * 2.0
        ) {
          kind = "drop";
          lastDropH = c.h;
        } else if (bassFlux[c.h] > 0 && bassFlux[c.h] >= 0.55 * fullFlux[c.h]) {
          kind = "kick";
        } else if (strength >= 0.5) {
          kind = "snare";
        } else {
          kind = "onset";
        }

        const existing = byFrame.get(frame);
        if (!existing || strength > existing.strength) {
          byFrame.set(frame, {
            frame,
            timeSec: round4(frame / fps),
            strength,
            kind,
          });
        }
      }

      const sortedBeats = Array.from(byFrame.values()).sort(
        (a, b) => a.frame - b.frame,
      );
      beats.push(...sortedBeats);
    }
  }

  const bpmEstimate = estimateBpm(beats);
  const sections = segmentSections(energy, beats, fps, totalFrames);

  return {
    bpmEstimate,
    energy,
    bass,
    beats,
    sections,
  };
}

function decodeMonoFloat32(filePath, audioFilter) {
  const args = ["-v", "error", "-i", filePath, "-vn"];
  if (audioFilter) {
    args.push("-af", audioFilter);
  }
  args.push("-f", "f32le", "-ac", "1", "-ar", String(DEFAULT_SAMPLE_RATE), "pipe:1");

  const buffer = runFfmpeg(args);
  const sampleCount = Math.floor(buffer.byteLength / 4);
  const samples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = buffer.readFloatLE(i * 4);
  }
  return samples;
}

/**
 * Extracts loudness-normalized 48kHz stereo MP3 audio and writes BeatsData JSON.
 */
export function prepAudio({
  input,
  slug,
  fps = 30,
  startSec = 0,
  durationSec,
  repoRoot = DEFAULT_REPO_ROOT,
}) {
  assertSupportedFps(fps);
  if (typeof slug !== "string" || !slug.trim()) {
    throw new Error("prepAudio requires a non-empty slug.");
  }
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("prepAudio requires a non-empty input path.");
  }

  const resolvedInput = path.resolve(input);
  if (!existsSync(resolvedInput)) {
    throw new Error(`Input audio/video file not found: ${resolvedInput}`);
  }

  assertFfmpegAvailable();

  const inputProbe = probeMedia(resolvedInput);
  if (!inputProbe.hasAudio) {
    throw new Error(`Input media has no audio stream: ${resolvedInput}`);
  }

  if (!Number.isFinite(startSec) || startSec < 0 || startSec >= inputProbe.durationSec) {
    throw new Error(
      `Invalid startSec "${String(startSec)}" for media duration ${inputProbe.durationSec}s.`,
    );
  }
  if (
    durationSec !== undefined &&
    (!Number.isFinite(durationSec) || durationSec <= 0)
  ) {
    throw new Error(`Invalid durationSec "${String(durationSec)}".`);
  }

  const mp3Out = path.join(repoRoot, "public", "prepared", `${slug}.mp3`);
  const beatsOut = path.join(repoRoot, "edits", slug, "beats.json");
  mkdirSync(path.dirname(mp3Out), { recursive: true });
  mkdirSync(path.dirname(beatsOut), { recursive: true });

  const samePath = path.resolve(resolvedInput) === path.resolve(mp3Out);
  const writeTarget = samePath ? `${mp3Out}.tmp.mp3` : mp3Out;

  const ffmpegArgs = ["-y", "-v", "error"];
  if (startSec > 0) {
    ffmpegArgs.push("-ss", String(startSec));
  }
  ffmpegArgs.push("-i", resolvedInput, "-vn");
  if (durationSec !== undefined) {
    ffmpegArgs.push("-t", String(durationSec));
  }
  ffmpegArgs.push(
    "-af",
    "loudnorm=I=-14:TP=-1.5:LRA=11",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-acodec",
    "libmp3lame",
    "-b:a",
    "192k",
    writeTarget,
  );

  runFfmpeg(ffmpegArgs);

  if (samePath) {
    renameSync(writeTarget, mp3Out);
  }

  const mp3Probe = probeMedia(mp3Out);
  const actualDurationSec = mp3Probe.durationSec;
  const totalFrames = Math.max(1, Math.round(actualDurationSec * fps));

  const bassSamples = decodeMonoFloat32(mp3Out, "lowpass=f=160");
  const fullSamples = decodeMonoFloat32(mp3Out, null);

  const analysis = analyzeAudioSamples(
    bassSamples,
    fullSamples,
    fps,
    totalFrames,
    DEFAULT_SAMPLE_RATE,
  );

  const beatsData = {
    slug,
    audioSrc: `prepared/${slug}.mp3`,
    fps,
    durationSec: round4(actualDurationSec),
    totalFrames,
    bpmEstimate: analysis.bpmEstimate,
    energy: analysis.energy,
    bass: analysis.bass,
    beats: analysis.beats,
    sections: analysis.sections,
  };

  writeFileSync(beatsOut, `${JSON.stringify(beatsData, null, 2)}\n`, "utf8");
  return beatsData;
}

function printUsage() {
  console.log(`Usage:
  pnpm run prep:audio -- --input <path> --slug <slug> [options]

Options:
  --input <path>      Source audio or video file (required)
  --slug <slug>       Edit project slug (required)
  --fps <24|30|60>    Target timeline FPS (default: 30)
  --start <sec>       Start offset in seconds (default: 0)
  --duration <sec>    Clip duration in seconds (optional)
  -h, --help          Show this help message`);
}

function parseCliArgs(rawArgs) {
  const argv = [...rawArgs];
  if (argv[0] === "--") {
    argv.shift();
  }

  const opts = {
    input: undefined,
    slug: undefined,
    fps: 30,
    startSec: 0,
    durationSec: undefined,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for flag ${arg}`);
      }
      i += 1;
      return argv[i];
    };

    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--input") opts.input = nextValue();
    else if (arg === "--slug") opts.slug = nextValue();
    else if (arg === "--fps") opts.fps = Number(nextValue());
    else if (arg === "--start") opts.startSec = Number(nextValue());
    else if (arg === "--duration") opts.durationSec = Number(nextValue());
    else throw new Error(`Unknown argument: ${arg}`);
  }

  return opts;
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      printUsage();
      process.exit(0);
    }
    if (!opts.input || !opts.slug) {
      printUsage();
      throw new Error("Both --input and --slug are required.");
    }
    const beatsData = prepAudio({
      input: opts.input,
      slug: opts.slug,
      fps: opts.fps,
      startSec: opts.startSec,
      durationSec: opts.durationSec,
    });
    console.log(
      `Prepared prepared/${opts.slug}.mp3 and edits/${opts.slug}/beats.json (${beatsData.totalFrames} frames @ ${beatsData.fps}fps, ~${beatsData.bpmEstimate} BPM, ${beatsData.beats.length} beats).`,
    );
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
