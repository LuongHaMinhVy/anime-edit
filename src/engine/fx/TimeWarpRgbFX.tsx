import type React from "react";
import { applyEasing } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

export interface ResolvedTimeWarpRgb {
  active: boolean;
  redOffsetFrames: number;
  blueOffsetFrames: number;
  prismPx: number;
  prismYPx: number;
  strength: number;
}

/**
 * Resolves temporal RGB channel offsets (S_TimeWarpRGB) plus optional subtle
 * spatial prism dispersion (BCC4Prism) for the current frame.
 */
export function resolveTimeWarpRgbParams(
  params: Record<string, number | string | boolean> | undefined,
  localFrame: number,
  durationFrames: number,
): ResolvedTimeWarpRgb {
  const mode = typeof params?.mode === "string" ? params.mode : "persistent";
  const progress =
    durationFrames > 1 ? localFrame / (durationFrames - 1) : 0;
  const strength =
    mode === "persistent" ? 1 : 1 - applyEasing(progress, "expoOut");

  const baseRed =
    typeof params?.redOffset === "number"
      ? params.redOffset
      : typeof params?.frameOffset === "number"
        ? params.frameOffset
        : 1;
  const baseBlue =
    typeof params?.blueOffset === "number"
      ? params.blueOffset
      : -Math.abs(baseRed);
  const basePrism = typeof params?.prismPx === "number" ? params.prismPx : 1.5;
  const basePrismY =
    typeof params?.prismYPx === "number" ? params.prismYPx : 0.4;

  const redOffsetFrames =
    strength > 0.15 ? Math.round(baseRed * (mode === "persistent" ? 1 : Math.max(0.5, strength))) : 0;
  const blueOffsetFrames =
    strength > 0.15 ? Math.round(baseBlue * (mode === "persistent" ? 1 : Math.max(0.5, strength))) : 0;
  const prismPx = Number((basePrism * strength).toFixed(2));
  const prismYPx = Number((basePrismY * strength).toFixed(2));

  const active =
    redOffsetFrames !== 0 ||
    blueOffsetFrames !== 0 ||
    Math.abs(prismPx) > 0.2 ||
    Math.abs(prismYPx) > 0.2;

  return {
    active,
    redOffsetFrames,
    blueOffsetFrames,
    prismPx,
    prismYPx,
    strength,
  };
}

/**
 * Registry placeholder pass for `time-warp-rgb`.
 * Actual temporal R/G/B frame compositing runs on the video shot stack inside
 * `AnimeEdit.tsx` so static pixels remain razor-sharp while moving edges trail RGB.
 */
export const TimeWarpRgbFX: React.FC<FxPassProps> = () => {
  return null;
};
