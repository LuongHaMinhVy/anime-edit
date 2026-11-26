import { ffmpegPtsAdapter } from "./ffmpeg-pts.mjs";
import { ffmpegMinterpolateAdapter } from "./ffmpeg-minterpolate.mjs";

/**
 * Resolves the retime adapter matching RetimeSpec.interpolation.
 * Explicitly fails on 'rife' in v1 rather than silently downgrading.
 */
export function getRetimeAdapter(interpolation) {
  if (interpolation === "none") {
    return ffmpegPtsAdapter;
  }
  if (interpolation === "minterpolate") {
    return ffmpegMinterpolateAdapter;
  }
  if (interpolation === "rife") {
    throw new Error(
      "Retime interpolation 'rife' is not installed in v1. Use 'none' or 'minterpolate', or install a v2 RIFE adapter.",
    );
  }
  throw new Error(
    `Unsupported retime interpolation "${String(interpolation)}". Expected "none", "minterpolate", or "rife".`,
  );
}
