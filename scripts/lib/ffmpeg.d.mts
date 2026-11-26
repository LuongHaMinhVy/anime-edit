export interface MediaProbeResult {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
}

export function assertFfmpegAvailable(
  ffmpegBin?: string,
  ffprobeBin?: string,
): void;

export function probeMedia(
  filePath: string,
  ffprobeBin?: string,
): MediaProbeResult;

export function runFfmpeg(
  args: string[],
  opts?: { ffmpegBin?: string; stdio?: "pipe" | "inherit" },
): Buffer;
