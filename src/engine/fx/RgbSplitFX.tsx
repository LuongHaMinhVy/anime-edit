import type React from "react";
import { applyEasing } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

export const RgbSplitFX: React.FC<FxPassProps> = ({
  localFrame,
  durationFrames,
  params,
}) => {
  const maxOffset = typeof params.offsetPx === "number" ? params.offsetPx : 10;
  const progress =
    durationFrames > 1 ? localFrame / (durationFrames - 1) : 0;
  const strength = 1 - applyEasing(progress, "expoOut");
  const shift = maxOffset * strength;

  if (shift <= 0.2) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        boxShadow: `inset ${shift.toFixed(1)}px 0 0 rgba(255, 30, 80, ${(0.45 * strength).toFixed(3)}), inset -${shift.toFixed(1)}px 0 0 rgba(0, 235, 255, ${(0.45 * strength).toFixed(3)})`,
        backdropFilter: `saturate(${(1 + 0.35 * strength).toFixed(2)}) contrast(${(1 + 0.12 * strength).toFixed(2)})`,
        WebkitBackdropFilter: `saturate(${(1 + 0.35 * strength).toFixed(2)}) contrast(${(1 + 0.12 * strength).toFixed(2)})`,
        mixBlendMode: "screen",
      }}
    />
  );
};
