import type React from "react";
import { applyEasing } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

export function computeFlashOpacity(
  localFrame: number,
  durationFrames: number,
  peakOpacity = 0.85,
): number {
  if (durationFrames <= 0 || localFrame < 0 || localFrame >= durationFrames) {
    return 0;
  }
  const progress =
    durationFrames === 1 ? 0 : localFrame / (durationFrames - 1);
  const eased = applyEasing(progress, "expoOut");
  return Math.max(0, Math.min(1, peakOpacity * (1 - eased)));
}

export const FlashFX: React.FC<FxPassProps> = ({
  localFrame,
  durationFrames,
  params,
}) => {
  const peak =
    typeof params.opacity === "number" ? params.opacity : 0.85;
  const color = typeof params.color === "string" ? params.color : "#ffffff";
  const opacity = computeFlashOpacity(localFrame, durationFrames, peak);

  if (opacity <= 0.001) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        backgroundColor: color,
        opacity,
      }}
    />
  );
};
