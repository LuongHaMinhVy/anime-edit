import type { RetimeSpec, SupportedFps } from "../../../src/engine/types.ts";

export interface RetimeBuildArgs {
  inputPath: string;
  inSec: number;
  outSec: number;
  targetFps: SupportedFps;
  targetFrames: number;
  retime: RetimeSpec;
  outputPath: string;
}

export interface RetimeAdapter {
  name: "ffmpeg-pts" | "ffmpeg-minterpolate" | "rife";
  isAvailable(): Promise<boolean>;
  buildClip(args: RetimeBuildArgs): Promise<{ actualFrames: number }>;
}

export function probeVideoFrameCount(
  videoPath: string,
  ffprobeBin?: string,
): number;

export function buildSetptsFilter(
  retime: RetimeSpec,
  clipDurationSec: number,
): string;

export function bakeClipWithVideoFilter(options: {
  inputPath: string;
  inSec: number;
  outSec: number;
  targetFps: SupportedFps;
  videoFilter: string;
  outputPath: string;
}): Promise<{ actualFrames: number }>;

export const ffmpegPtsAdapter: RetimeAdapter;
