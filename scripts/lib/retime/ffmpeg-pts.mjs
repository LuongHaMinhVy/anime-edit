import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { runFfmpeg } from "../ffmpeg.mjs";

const SUPPORTED_FPS = new Set([24, 30, 60]);

function parseRationalFps(raw) {
  if (typeof raw !== "string" || !raw.trim()) return 0;
  const trimmed = raw.trim();
  if (trimmed.includes("/")) {
    const [n, d] = trimmed.split("/");
    const num = Number(n);
    const den = Number(d);
    return Number.isFinite(num) && Number.isFinite(den) && num > 0 && den > 0
      ? num / den
      : 0;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Probes exact decoded video frame count using ffprobe -count_frames,
 * falling back to duration * fps when stream packet/frame count metadata is absent.
 */
export function probeVideoFrameCount(videoPath, ffprobeBin = "ffprobe") {
  if (!existsSync(videoPath)) {
    throw new Error(`Baked video file not found for frame probe: ${videoPath}`);
  }

  let stdout;
  try {
    stdout = execFileSync(
      ffprobeBin,
      [
        "-v",
        "error",
        "-count_frames",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=nb_read_frames,avg_frame_rate,r_frame_rate,duration",
        "-print_format",
        "json",
        videoPath,
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 8 * 1024 * 1024,
      },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to probe baked frame count for "${videoPath}": ${msg}`,
    );
  }

  const parsed = JSON.parse(stdout);
  const stream = Array.isArray(parsed?.streams) ? parsed.streams[0] : null;
  if (!stream) {
    throw new Error(`No video stream found when probing "${videoPath}".`);
  }

  const readFrames = Number(stream.nb_read_frames);
  if (Number.isInteger(readFrames) && readFrames >= 0) {
    return readFrames;
  }

  const duration = Number(stream.duration);
  const fps =
    parseRationalFps(stream.avg_frame_rate) ||
    parseRationalFps(stream.r_frame_rate);
  if (Number.isFinite(duration) && duration > 0 && fps > 0) {
    return Math.round(duration * fps);
  }

  throw new Error(
    `Could not determine frame count for baked video "${videoPath}".`,
  );
}

function buildVelocitySetptsExpression(curve, clipDurationSec) {
  if (!Array.isArray(curve) || curve.length === 0) {
    throw new Error('Retime mode "velocity" requires a non-empty curve array.');
  }

  const normalized = curve.map((pt, index) => {
    if (!pt || !Number.isFinite(pt.t) || pt.t < 0 || pt.t > 1) {
      throw new Error(
        `Velocity curve point ${index} has invalid normalized time t="${String(pt?.t)}" (expected [0..1]).`,
      );
    }
    if (!Number.isFinite(pt.speed) || pt.speed <= 0) {
      throw new Error(
        `Velocity curve point ${index} has invalid speed="${String(pt?.speed)}" (expected > 0).`,
      );
    }
    return { t: pt.t, speed: pt.speed };
  });

  normalized.sort((a, b) => a.t - b.t);

  if (normalized.length === 1) {
    return `setpts=(PTS-STARTPTS)/${normalized[0].speed}`;
  }

  const points = [];
  if (normalized[0].t > 0) {
    points.push({ t: 0, speed: normalized[0].speed });
  }
  for (const pt of normalized) {
    points.push(pt);
  }
  if (points[points.length - 1].t < 1) {
    points.push({ t: 1, speed: points[points.length - 1].speed });
  }

  // Analytically integrate 1 / speed(T) across each segment so output PTS stays
  // strictly continuous and monotonically increasing without frame jumps.
  let cumOutSec = 0;
  const segments = [];

  for (let i = 0; i < points.length - 1; i++) {
    const t0 = points[i].t * clipDurationSec;
    const t1 = points[i + 1].t * clipDurationSec;
    const dt = t1 - t0;
    if (dt <= 1e-6) {
      continue;
    }

    const v0 = Math.max(0.05, points[i].speed);
    const v1 = Math.max(0.05, points[i + 1].speed);

    let segOutDur;
    let expr;
    if (Math.abs(v1 - v0) < 1e-4) {
      segOutDur = dt / v0;
      expr = `(${cumOutSec.toFixed(6)}+(T-${t0.toFixed(6)})/${v0.toFixed(6)})`;
    } else {
      const slope = (v1 - v0) / dt;
      segOutDur = Math.log(v1 / v0) / slope;
      expr =
        `(${cumOutSec.toFixed(6)}+log(max(1e-6,(${v0.toFixed(6)}+(${slope.toFixed(6)})*(T-${t0.toFixed(6)}))/${v0.toFixed(6)}))/(${slope.toFixed(6)}))`;
    }

    segments.push({ t1, expr });
    cumOutSec += segOutDur;
  }

  if (segments.length === 0) {
    return `setpts=(PTS-STARTPTS)/${points[0].speed}`;
  }

  const firstSpeed = Math.max(0.05, points[0].speed);
  const lastSpeed = Math.max(0.05, points[points.length - 1].speed);
  const lastT = points[points.length - 1].t * clipDurationSec;

  let secExpr = `(${cumOutSec.toFixed(6)}+(T-${lastT.toFixed(6)})/${lastSpeed.toFixed(6)})`;
  for (let i = segments.length - 1; i >= 0; i--) {
    secExpr = `if(lt(T,${segments[i].t1.toFixed(6)}),${segments[i].expr},${secExpr})`;
  }
  secExpr = `if(lt(T,0),T/${firstSpeed.toFixed(6)},${secExpr})`;

  return `setpts=PTS-STARTPTS,setpts='(${secExpr})/TB'`;
}

/**
 * Magic Bullet Denoiser free FFmpeg equivalent using hqdn3d (spatial-temporal denoiser)
 * plus optional deband for anime compression/banding cleanup.
 */
export function buildDenoiseFilter(denoise) {
  if (!denoise || denoise === "none") return "";
  if (denoise === "light") return "hqdn3d=1.5:1.5:4:4";
  if (denoise === "medium") return "hqdn3d=3:2.5:6:5";
  if (denoise === "strong") return "hqdn3d=5:4:8:7";
  if (denoise === "anime-clean") {
    return "hqdn3d=2:1.5:4:3,deband=1thr=0.015:2thr=0.015:3thr=0.015";
  }
  throw new Error(
    `Unsupported denoise preset "${String(denoise)}". Expected none | light | medium | strong | anime-clean.`,
  );
}

/**
 * Builds the FFmpeg setpts filter expression for constant or piecewise velocity retiming.
 */
export function buildSetptsFilter(retime, clipDurationSec) {
  if (!retime || typeof retime !== "object") {
    throw new Error("Retime specification must be a non-null object.");
  }

  if (retime.mode === "constant") {
    const rate = retime.rate ?? 1.0;
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new Error(
        `Invalid constant retime rate "${String(retime.rate)}" (expected > 0).`,
      );
    }
    return rate === 1 ? "setpts=PTS-STARTPTS" : `setpts=(PTS-STARTPTS)/${rate}`;
  }

  if (retime.mode === "velocity") {
    return buildVelocitySetptsExpression(retime.curve, clipDurationSec);
  }

  throw new Error(
    `Unsupported retime mode "${String(retime.mode)}". Expected "constant" or "velocity".`,
  );
}

/**
 * Bakes a source clip slice [inSec, outSec] with the provided FFmpeg video filter
 * to normalized CFR 8-bit yuv420p H.264 with audio and soft subtitles stripped.
 */
export async function bakeClipWithVideoFilter({
  inputPath,
  inSec,
  outSec,
  targetFps,
  videoFilter,
  outputPath,
}) {
  if (!existsSync(inputPath)) {
    throw new Error(`Source video not found: ${inputPath}`);
  }
  if (!SUPPORTED_FPS.has(targetFps)) {
    throw new Error(
      `Unsupported targetFps "${String(targetFps)}". Supported values are 24, 30, or 60.`,
    );
  }
  if (!Number.isFinite(inSec) || inSec < 0) {
    throw new Error(`Invalid source inSec "${String(inSec)}".`);
  }
  if (!Number.isFinite(outSec) || outSec <= inSec) {
    throw new Error(
      `Invalid source window [${String(inSec)}, ${String(outSec)}]: outSec must be > inSec.`,
    );
  }

  const clipDurationSec = outSec - inSec;
  const resolvedOut = path.resolve(outputPath);
  const outDir = path.dirname(resolvedOut);
  mkdirSync(outDir, { recursive: true });

  const tmpOut = path.join(
    outDir,
    `.${path.basename(resolvedOut, ".mp4")}.tmp.${process.pid}.mp4`,
  );

  try {
    runFfmpeg([
      "-y",
      "-v",
      "error",
      "-ss",
      String(inSec),
      "-t",
      String(clipDurationSec),
      "-i",
      inputPath,
      "-vf",
      videoFilter,
      "-sn",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-r",
      String(targetFps),
      "-g",
      "15",
      "-movflags",
      "+faststart",
      tmpOut,
    ]);

    renameSync(tmpOut, resolvedOut);
  } catch (err) {
    rmSync(tmpOut, { force: true });
    throw err;
  }

  const actualFrames = probeVideoFrameCount(resolvedOut);
  return { actualFrames };
}

export const ffmpegPtsAdapter = {
  name: "ffmpeg-pts",
  isAvailable: async () => true,
  async buildClip({
    inputPath,
    inSec,
    outSec,
    targetFps,
    retime,
    denoise,
    outputPath,
  }) {
    const clipDurationSec = outSec - inSec;
    const denoiseFilter = buildDenoiseFilter(denoise);
    const setptsFilter = buildSetptsFilter(retime, clipDurationSec);
    const videoFilter = denoiseFilter
      ? `${denoiseFilter},${setptsFilter}`
      : setptsFilter;
    return bakeClipWithVideoFilter({
      inputPath,
      inSec,
      outSec,
      targetFps,
      videoFilter,
      outputPath,
    });
  },
};
