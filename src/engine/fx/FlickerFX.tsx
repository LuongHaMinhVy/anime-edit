import type React from "react";
import { seededRandom } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

/**
 * Deterministic S_Flicker brightness multiplier.
 * Combines multi-harmonic oscillation with seeded micro-jitter so exposure
 * breathes organically without ever strobing harshly.
 */
export function computeFlickerBrightness(
  frame: number,
  fps: number,
  amplitude = 0.065,
  frequency = 1.0,
  bias = 0,
  seed = 1337,
): number {
  const safeAmp = Math.min(0.22, Math.max(0, amplitude));
  if (safeAmp <= 0.0005) {
    return Math.min(1.25, Math.max(0.75, 1 + bias));
  }
  const t = (frame / Math.max(1, fps)) * Math.max(0.1, frequency);
  const wave =
    0.55 * Math.sin(t * Math.PI * 11.3) +
    0.3 * Math.sin(t * Math.PI * 23.7 + 1.1) +
    0.15 * Math.cos(t * Math.PI * 5.9 + 0.4);
  const rng = seededRandom(((frame + 1) * 7919 + seed * 31) >>> 0);
  const jitter = (rng() * 2 - 1) * 0.45;
  const combined = Math.max(-1, Math.min(1, wave * 0.7 + jitter * 0.3));
  const raw = 1 + bias + combined * safeAmp;
  return Number(Math.min(1.28, Math.max(0.75, raw)).toFixed(4));
}

/**
 * Continuous subtle exposure flicker modeled after Sapphire S_Flicker.
 */
export const FlickerFX: React.FC<FxPassProps> = ({ frame, fps, params }) => {
  const amplitude =
    typeof params.amplitude === "number" ? params.amplitude : 0.065;
  const frequency =
    typeof params.frequency === "number" ? params.frequency : 1.0;
  const bias = typeof params.bias === "number" ? params.bias : 0;
  const seed = typeof params.seed === "number" ? params.seed : 1337;

  const brightness = computeFlickerBrightness(
    frame,
    fps,
    amplitude,
    frequency,
    bias,
    seed,
  );

  if (Math.abs(brightness - 1) < 0.002) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        backdropFilter: `brightness(${brightness.toFixed(4)})`,
        WebkitBackdropFilter: `brightness(${brightness.toFixed(4)})`,
      }}
    />
  );
};
