import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { BeatsData } from "../../src/engine/types.ts";
import {
  assertFfmpegAvailable,
  probeMedia,
  runFfmpeg,
} from "../../scripts/lib/ffmpeg.mjs";
import { canonicalJson, hashShotBakeSpec } from "../../scripts/lib/hash.mjs";
import { analyzeAudioSamples, prepAudio } from "../../scripts/prep-audio.mjs";

const SAMPLE_RATE = 24000;

function makeSyntheticDropBuffer(
  durationSec: number,
  sampleRate = SAMPLE_RATE,
): { bass: Float32Array; full: Float32Array } {
  const totalSamples = Math.floor(durationSec * sampleRate);
  const bass = new Float32Array(totalSamples);
  const full = new Float32Array(totalSamples);

  // Quiet 2s intro with tiny low-level floor, followed by 120 BPM (0.5s) 80Hz pulses
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    if (t < 2.0) {
      const quiet = 0.005 * Math.sin(2 * Math.PI * 220 * t);
      bass[i] = 0.001 * Math.sin(2 * Math.PI * 80 * t);
      full[i] = quiet;
    } else {
      const beatPhase = (t - 2.0) % 0.5;
      const env = Math.exp(-beatPhase * 18);
      const pulse = 0.85 * env * Math.sin(2 * Math.PI * 80 * t);
      bass[i] = pulse;
      full[i] = pulse + 0.1 * env * Math.sin(2 * Math.PI * 440 * t);
    }
  }

  return { bass, full };
}

describe("hash utility", () => {
  it("serializes JSON deterministically regardless of key order", () => {
    const a = { z: 1, a: { d: 4, b: [3, { y: 2, x: 1 }] } };
    const b = { a: { b: [3, { x: 1, y: 2 }], d: 4 }, z: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });

  it("hashes shot bake specs into 12-char lowercase hex and preserves key-order invariance", () => {
    const specA = {
      sourcePath: "clips/gojo.mp4",
      inSec: 1.25,
      outSec: 2.5,
      targetFps: 60,
      retime: {
        mode: "velocity",
        interpolation: "minterpolate",
        curve: [
          { t: 0, speed: 1.6 },
          { t: 1, speed: 1.8 },
        ],
      },
    };
    const specB = {
      retime: {
        curve: [
          { speed: 1.6, t: 0 },
          { speed: 1.8, t: 1 },
        ],
        interpolation: "minterpolate",
        mode: "velocity",
      },
      targetFps: 60,
      outSec: 2.5,
      inSec: 1.25,
      sourcePath: "clips/gojo.mp4",
    };

    const hashA = hashShotBakeSpec(specA);
    const hashB = hashShotBakeSpec(specB);

    expect(hashA).toMatch(/^[0-9a-f]{12}$/);
    expect(hashA).toBe(hashB);

    expect(hashShotBakeSpec({ ...specA, inSec: 1.26 })).not.toBe(hashA);
    expect(hashShotBakeSpec({ ...specA, targetFps: 30 })).not.toBe(hashA);
    expect(
      hashShotBakeSpec({
        ...specA,
        retime: { mode: "constant", rate: 0.5, interpolation: "none" },
      }),
    ).not.toBe(hashA);
  });
});

describe("ffmpeg wrapper", () => {
  it("throws an actionable error when ffmpeg or ffprobe binary is missing", () => {
    expect(() =>
      assertFfmpegAvailable("nonexistent-ffmpeg-bin", "ffprobe"),
    ).toThrow(/nonexistent-ffmpeg-bin/i);
    expect(() =>
      assertFfmpegAvailable("ffmpeg", "nonexistent-ffprobe-bin"),
    ).toThrow(/nonexistent-ffprobe-bin/i);
  });

  it("succeeds when system ffmpeg and ffprobe are available", () => {
    expect(() => assertFfmpegAvailable()).not.toThrow();
  });

  it("throws an actionable error when probing a missing file", () => {
    expect(() =>
      probeMedia(path.join(tmpdir(), "definitely-missing-media-12345.mp4")),
    ).toThrow(/not found|does not exist|missing/i);
  });

  it("probes video dimensions, rational fps, duration, and audio presence on an MP4", () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), "anime-edit-probe-"));
    try {
      const mp4Path = path.join(tempDir, "sample.mp4");
      runFfmpeg([
        "-y",
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=320x240:r=24:d=1",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=1",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-shortest",
        mp4Path,
      ]);

      const info = probeMedia(mp4Path);
      expect(info.width).toBe(320);
      expect(info.height).toBe(240);
      expect(info.fps).toBeCloseTo(24, 1);
      expect(info.durationSec).toBeGreaterThan(0.8);
      expect(info.hasAudio).toBe(true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe("analyzeAudioSamples", () => {
  it("detects kick/drop beats, estimates ~120 BPM, and produces contiguous sections with a drop", () => {
    const fps = 30;
    const durationSec = 4;
    const totalFrames = durationSec * fps;
    const { bass, full } = makeSyntheticDropBuffer(durationSec, SAMPLE_RATE);

    const result = analyzeAudioSamples(bass, full, fps, totalFrames, SAMPLE_RATE);

    expect(result.energy).toHaveLength(totalFrames);
    expect(result.bass).toHaveLength(totalFrames);
    for (const v of result.energy) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    for (const v of result.bass) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }

    expect(result.bpmEstimate).toBeGreaterThanOrEqual(110);
    expect(result.bpmEstimate).toBeLessThanOrEqual(130);

    // Pulses occur at 2.0s (frame 60), 2.5s (75), 3.0s (90), 3.5s (105)
    const expectedPulseFrames = [60, 75, 90, 105];
    const kickOrDropBeats = result.beats.filter(
      (b) => b.kind === "kick" || b.kind === "drop",
    );
    expect(kickOrDropBeats.length).toBeGreaterThanOrEqual(3);

    for (const targetFrame of expectedPulseFrames) {
      const nearBeat = kickOrDropBeats.find(
        (b) => Math.abs(b.frame - targetFrame) <= 2,
      );
      expect(
        nearBeat,
        `expected kick/drop beat near frame ${targetFrame}`,
      ).toBeDefined();
    }

    // Verify contiguous sections covering [0, totalFrames]
    expect(result.sections.length).toBeGreaterThanOrEqual(2);
    expect(result.sections[0].startFrame).toBe(0);
    expect(result.sections[result.sections.length - 1].endFrame).toBe(
      totalFrames,
    );
    for (let i = 1; i < result.sections.length; i++) {
      expect(result.sections[i].startFrame).toBe(result.sections[i - 1].endFrame);
    }
    expect(result.sections.some((s) => s.label === "drop")).toBe(true);
  });

  it("classifies high-frequency non-bass pulses as snare or onset rather than kick", () => {
    const fps = 30;
    const durationSec = 2;
    const totalFrames = durationSec * fps;
    const totalSamples = durationSec * SAMPLE_RATE;
    const bass = new Float32Array(totalSamples);
    const full = new Float32Array(totalSamples);

    for (let i = 0; i < totalSamples; i++) {
      const t = i / SAMPLE_RATE;
      const phase = t % 0.5;
      const env = Math.exp(-phase * 22);
      full[i] = 0.8 * env * Math.sin(2 * Math.PI * 2400 * t);
    }

    const result = analyzeAudioSamples(bass, full, fps, totalFrames, SAMPLE_RATE);
    expect(result.beats.length).toBeGreaterThanOrEqual(2);
    expect(
      result.beats.every((b) => b.kind === "snare" || b.kind === "onset"),
    ).toBe(true);
  });

  it("rejects unsupported fps values", () => {
    const empty = new Float32Array(2400);
    expect(() =>
      // @ts-expect-error testing invalid fps runtime guard
      analyzeAudioSamples(empty, empty, 25, 10, 24000),
    ).toThrow(/fps/i);
  });
});

describe("prepAudio end-to-end", () => {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "anime-edit-prep-audio-"));

  afterAll(() => {
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it("extracts normalized MP3 and writes BeatsData JSON from a real synthetic WAV", () => {
    const wavPath = path.join(tempRoot, "synthetic.wav");
    runFfmpeg([
      "-y",
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=100:duration=2",
      "-ar",
      "48000",
      "-ac",
      "2",
      wavPath,
    ]);

    const slug = "test-synth";
    const result = prepAudio({
      input: wavPath,
      slug,
      fps: 30,
      repoRoot: tempRoot,
    });

    const mp3Path = path.join(tempRoot, "public", "prepared", `${slug}.mp3`);
    const beatsPath = path.join(tempRoot, "edits", slug, "beats.json");

    expect(existsSync(mp3Path)).toBe(true);
    expect(existsSync(beatsPath)).toBe(true);

    const mp3Probe = probeMedia(mp3Path);
    expect(mp3Probe.hasAudio).toBe(true);
    expect(mp3Probe.durationSec).toBeGreaterThan(1.5);

    const parsed = JSON.parse(readFileSync(beatsPath, "utf8")) as BeatsData;
    expect(parsed).toEqual(result);
    expect(parsed.slug).toBe(slug);
    expect(parsed.audioSrc).toBe(`prepared/${slug}.mp3`);
    expect(parsed.fps).toBe(30);
    expect(parsed.totalFrames).toBeGreaterThan(45);
    expect(parsed.energy).toHaveLength(parsed.totalFrames);
    expect(parsed.bass).toHaveLength(parsed.totalFrames);
    expect(parsed.sections[0].startFrame).toBe(0);
    expect(parsed.sections[parsed.sections.length - 1].endFrame).toBe(
      parsed.totalFrames,
    );
  });

  it("honors startSec and durationSec when trimming audio", () => {
    const wavPath = path.join(tempRoot, "long.wav");
    runFfmpeg([
      "-y",
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=120:duration=4",
      "-ar",
      "48000",
      "-ac",
      "2",
      wavPath,
    ]);

    const result = prepAudio({
      input: wavPath,
      slug: "test-trimmed",
      fps: 24,
      startSec: 1.0,
      durationSec: 1.5,
      repoRoot: tempRoot,
    });

    expect(result.fps).toBe(24);
    expect(result.durationSec).toBeGreaterThan(1.2);
    expect(result.durationSec).toBeLessThan(1.8);
    expect(result.energy).toHaveLength(result.totalFrames);
    expect(result.bass).toHaveLength(result.totalFrames);
  });

  it("prints CLI help cleanly without running prepAudio", () => {
    const cliPath = path.resolve(
      import.meta.dirname,
      "../../scripts/prep-audio.mjs",
    );
    const out = execFileSync(process.execPath, [cliPath, "--help"], {
      encoding: "utf8",
    });
    expect(out).toMatch(/--input/);
    expect(out).toMatch(/--slug/);
  });
});
