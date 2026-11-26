import type React from "react";
import { applyEasing } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

export function computeBloomIntensity(
  localFrame: number,
  durationFrames: number,
  mode: string,
): number {
  if (durationFrames <= 0 || localFrame < 0 || localFrame >= durationFrames) {
    return 0;
  }
  const p = durationFrames === 1 ? 1 : localFrame / (durationFrames - 1);
  if (mode === "swell") {
    // Ramps up into a white/pink overexposure peak at the cut
    return applyEasing(p, "cubicOut");
  }
  if (mode === "fade-from-black") {
    return 1 - applyEasing(p, "cubicOut");
  }
  if (mode === "bell") {
    return Math.sin(p * Math.PI);
  }
  // peak-decay
  return 1 - applyEasing(p, "expoOut");
}

/**
 * Soft bloom/overexposure swell, bell glow cross-dissolve, or black intro fade.
 */
export const BloomSwellFX: React.FC<FxPassProps> = ({
  localFrame,
  durationFrames,
  params,
}) => {
  const mode = typeof params.mode === "string" ? params.mode : "bell";
  const color =
    typeof params.color === "string"
      ? params.color
      : mode === "fade-from-black"
        ? "#000000"
        : "#ffffff";
  const peakOpacity =
    typeof params.peakOpacity === "number"
      ? Math.min(1, Math.max(0, params.peakOpacity))
      : mode === "fade-from-black"
        ? 1
        : 0.65;
  const brightnessBoost =
    typeof params.brightnessBoost === "number"
      ? params.brightnessBoost
      : mode === "fade-from-black"
        ? 0
        : 0.45;

  const strength = computeBloomIntensity(localFrame, durationFrames, mode);
  if (strength <= 0.002) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        backgroundColor: color,
        opacity: peakOpacity * strength,
        mixBlendMode: mode === "fade-from-black" ? "normal" : "screen",
        backdropFilter:
          brightnessBoost > 0
            ? `brightness(${(1 + brightnessBoost * strength).toFixed(3)}) saturate(${(1 + 0.2 * strength).toFixed(3)})`
            : undefined,
        WebkitBackdropFilter:
          brightnessBoost > 0
            ? `brightness(${(1 + brightnessBoost * strength).toFixed(3)}) saturate(${(1 + 0.2 * strength).toFixed(3)})`
            : undefined,
      }}
    />
  );
};
