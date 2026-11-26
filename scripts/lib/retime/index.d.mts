import type { RetimeSpec } from "../../../src/engine/types.ts";
import type { RetimeAdapter } from "./ffmpeg-pts.d.mts";

export type { RetimeAdapter, RetimeBuildArgs } from "./ffmpeg-pts.d.mts";

export function getRetimeAdapter(
  interpolation: RetimeSpec["interpolation"],
): RetimeAdapter;
