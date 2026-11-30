import {
  bakeClipWithVideoFilter,
  buildDenoiseFilter,
  buildSetptsFilter,
} from "./ffmpeg-pts.mjs";

export const ffmpegMinterpolateAdapter = {
  name: "ffmpeg-minterpolate",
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
    const baseFilter = denoiseFilter
      ? `${denoiseFilter},${setptsFilter}`
      : setptsFilter;
    const videoFilter =
      `${baseFilter},minterpolate=fps=${targetFps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1`;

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
