import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const MAX_STDIO_BUFFER = 64 * 1024 * 1024;

function extractStderr(err) {
  if (!err || typeof err !== "object") {
    return String(err);
  }
  const anyErr = err;
  if (Buffer.isBuffer(anyErr.stderr)) {
    const text = anyErr.stderr.toString("utf8").trim();
    if (text) return text;
  } else if (typeof anyErr.stderr === "string" && anyErr.stderr.trim()) {
    return anyErr.stderr.trim();
  }
  return anyErr.message ? String(anyErr.message) : String(err);
}

/**
 * Verifies that both ffmpeg and ffprobe binaries are executable.
 * Throws an actionable error naming the missing binary if unavailable.
 */
export function assertFfmpegAvailable(
  ffmpegBin = "ffmpeg",
  ffprobeBin = "ffprobe",
) {
  for (const bin of [ffmpegBin, ffprobeBin]) {
    try {
      execFileSync(bin, ["-version"], {
        stdio: "pipe",
        maxBuffer: 4 * 1024 * 1024,
      });
    } catch (err) {
      const reason = extractStderr(err);
      throw new Error(
        `Required binary "${bin}" is not available or failed to run (${reason}). Please install FFmpeg (including ffmpeg and ffprobe) and add "${bin}" to your PATH.`,
      );
    }
  }
}

function parseRationalFps(raw) {
  if (typeof raw !== "string" || !raw.trim()) return 0;
  const trimmed = raw.trim();
  if (trimmed.includes("/")) {
    const [numStr, denStr] = trimmed.split("/");
    const num = Number(numStr);
    const den = Number(denStr);
    if (Number.isFinite(num) && Number.isFinite(den) && num > 0 && den > 0) {
      return num / den;
    }
    return 0;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Probes a media file via ffprobe and returns duration, dimensions, fps, and audio presence.
 */
export function probeMedia(filePath, ffprobeBin = "ffprobe") {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new Error("probeMedia requires a non-empty file path.");
  }
  if (!existsSync(filePath)) {
    throw new Error(`Media file not found: ${filePath}`);
  }

  let stdout;
  try {
    stdout = execFileSync(
      ffprobeBin,
      [
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        filePath,
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 16 * 1024 * 1024,
      },
    );
  } catch (err) {
    const detail = extractStderr(err);
    throw new Error(
      `Failed to probe media "${filePath}" using "${ffprobeBin}": ${detail}`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Invalid JSON output from "${ffprobeBin}" for "${filePath}": ${message}`,
    );
  }

  const streams = Array.isArray(parsed?.streams) ? parsed.streams : [];
  const videoStream = streams.find((s) => s?.codec_type === "video");
  const audioStream = streams.find((s) => s?.codec_type === "audio");

  if (!videoStream && !audioStream) {
    throw new Error(
      `Unreadable or empty media "${filePath}": no video or audio streams found.`,
    );
  }

  const rawDuration =
    Number(parsed?.format?.duration) ||
    Number(videoStream?.duration) ||
    Number(audioStream?.duration);

  if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
    throw new Error(
      `Could not determine valid duration for media "${filePath}".`,
    );
  }

  const width = videoStream ? Number(videoStream.width) || 0 : 0;
  const height = videoStream ? Number(videoStream.height) || 0 : 0;
  const fps = videoStream
    ? parseRationalFps(videoStream.avg_frame_rate) ||
      parseRationalFps(videoStream.r_frame_rate)
    : 0;

  return {
    durationSec: rawDuration,
    width,
    height,
    fps,
    hasAudio: Boolean(audioStream),
  };
}

/**
 * Runs ffmpeg synchronously with clean error reporting surfacing stderr on failure.
 */
export function runFfmpeg(args, opts = {}) {
  const ffmpegBin = opts.ffmpegBin ?? "ffmpeg";
  const stdio = opts.stdio ?? ["ignore", "pipe", "pipe"];
  const safeArgs = args.includes("-nostdin") ? args : ["-nostdin", ...args];

  try {
    const out = execFileSync(ffmpegBin, safeArgs, {
      stdio,
      maxBuffer: MAX_STDIO_BUFFER,
    });
    return Buffer.isBuffer(out) ? out : Buffer.alloc(0);
  } catch (err) {
    const detail = extractStderr(err);
    throw new Error(
      `FFmpeg execution failed (${ffmpegBin} ${safeArgs.join(" ")}): ${detail}`,
    );
  }
}
