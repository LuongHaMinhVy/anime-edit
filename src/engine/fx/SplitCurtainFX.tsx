import type React from "react";
import { applyEasing } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

/**
 * Computes staggered two-half curtain opacities for a split-screen dark/light
 * exposure wipe (right/bottom half drops and lifts slightly ahead of left/top).
 */
export function computeSplitCurtainOpacities(
  localFrame: number,
  durationFrames: number,
  peakOpacity = 0.92,
): { firstHalfOpacity: number; secondHalfOpacity: number } {
  if (durationFrames <= 0 || localFrame < 0 || localFrame >= durationFrames) {
    return { firstHalfOpacity: 0, secondHalfOpacity: 0 };
  }
  const p = localFrame / Math.max(1, durationFrames - 1);
  const clampedPeak = Math.min(1, Math.max(0, peakOpacity));

  const envelope = (phase: number): number => {
    if (phase <= 0 || phase >= 1) return 0;
    const bell = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
    return Number((clampedPeak * applyEasing(bell, "cubicOut")).toFixed(4));
  };

  // First half peaks earlier [0..0.75], second half lags [0.25..1.0]
  const p1 = Math.min(1, Math.max(0, p / 0.75));
  const p2 = Math.min(1, Math.max(0, (p - 0.25) / 0.75));
  return {
    firstHalfOpacity: envelope(p1),
    secondHalfOpacity: envelope(p2),
  };
}

export const SplitCurtainFX: React.FC<FxPassProps> = ({
  localFrame,
  durationFrames,
  params,
}) => {
  const color = typeof params.color === "string" ? params.color : "#05070c";
  const orientation =
    params.orientation === "horizontal" ? "horizontal" : "vertical";
  const peakOpacity = typeof params.opacity === "number" ? params.opacity : 0.92;
  const { firstHalfOpacity, secondHalfOpacity } = computeSplitCurtainOpacities(
    localFrame,
    durationFrames,
    peakOpacity,
  );

  if (firstHalfOpacity <= 0.005 && secondHalfOpacity <= 0.005) {
    return null;
  }

  const firstStyle: React.CSSProperties =
    orientation === "vertical"
      ? { top: 0, bottom: 0, right: 0, width: "50%" }
      : { left: 0, right: 0, bottom: 0, height: "50%" };

  const secondStyle: React.CSSProperties =
    orientation === "vertical"
      ? { top: 0, bottom: 0, left: 0, width: "50%" }
      : { left: 0, right: 0, top: 0, height: "50%" };

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {firstHalfOpacity > 0.005 ? (
        <div
          style={{
            position: "absolute",
            ...firstStyle,
            backgroundColor: color,
            opacity: firstHalfOpacity,
          }}
        />
      ) : null}
      {secondHalfOpacity > 0.005 ? (
        <div
          style={{
            position: "absolute",
            ...secondStyle,
            backgroundColor: color,
            opacity: secondHalfOpacity,
          }}
        />
      ) : null}
    </div>
  );
};
