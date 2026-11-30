import type {
  DenoisePreset,
  RetimeSpec,
  SupportedFps,
} from "../../../src/engine/types.ts";

export interface RetimeBuildArgs {
  inputPath: string;
  inSec: number;
  outSec: number;
  targetFps: SupportedFps;
  targetFrames: number;
  retime: RetimeSpec;
  denoise?: DenoisePreset;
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

export function buildDenoiseFilter(denoise?: DenoisePreset | string): string;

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
