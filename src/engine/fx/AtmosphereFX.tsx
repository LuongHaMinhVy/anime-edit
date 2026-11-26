import type React from "react";
import { applyEasing } from "../timing.ts";
import type { FxPassComponent } from "./registry.ts";

export const VignettePulseFX: FxPassComponent = ({
  localFrame,
  durationFrames,
  params,
}) => {
  const peak =
    typeof params.intensity === "number"
      ? params.intensity
      : typeof params.amount === "number"
        ? params.amount
        : 0.45;
  const progress =
    durationFrames > 1 ? localFrame / (durationFrames - 1) : 0;
  const alpha = Math.max(0, peak * (1 - applyEasing(progress, "cubicOut")));
  if (alpha <= 0.005) {
    return null;
  }
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 40%, rgba(0,0,0,${alpha.toFixed(3)}) 100%)`,
      }}
    />
  );
};

export const LetterboxFX: FxPassComponent = ({ params }) => {
  const rawRatio =
    typeof params.barRatio === "number"
      ? params.barRatio
      : typeof params.ratio === "number"
        ? params.ratio
        : 0.11;
  const barRatio = Math.min(0.28, Math.max(0, rawRatio));
  const pct = (barRatio * 100).toFixed(2);
  if (barRatio <= 0) {
    return null;
  }
  return (
    <>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: `${pct}%`,
          backgroundColor: "#000000",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: `${pct}%`,
          backgroundColor: "#000000",
          pointerEvents: "none",
        }}
      />
    </>
  );
};
