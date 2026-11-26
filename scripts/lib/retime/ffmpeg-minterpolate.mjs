import { bakeClipWithVideoFilter, buildSetptsFilter } from "./ffmpeg-pts.mjs";

export const ffmpegMinterpolateAdapter = {
  name: "ffmpeg-minterpolate",
  isAvailable: async () => true,
  async buildClip({
    inputPath,
    inSec,
    outSec,
    targetFps,
    retime,
    outputPath,
  }) {
    const clipDurationSec = outSec - inSec;
    const setptsFilter = buildSetptsFilter(retime, clipDurationSec);
    const videoFilter =
      `${setptsFilter},minterpolate=fps=${targetFps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1`;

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
