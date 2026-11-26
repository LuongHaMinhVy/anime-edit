import type React from "react";
import type { FxPassProps } from "./registry.ts";

export type TimeSliceOrientation = "horizontal" | "vertical";

export interface TimeSliceBand {
  index: number;
  isDisplaced: boolean;
  startPct: number;
  endPct: number;
  clipPath: string;
  offsetXPx: number;
  offsetYPx: number;
  frameOffset: number;
}

/**
 * Computes spatial clip bands and temporal frame offsets modeled after
 * Sapphire S_TimeSlice. Alternating bands sample `frame + frameOffset`
 * with an optional clamped lateral slip so edges stay overscan-safe.
 */
export function computeTimeSliceBands(
  orientation: TimeSliceOrientation = "horizontal",
  slices = 2,
  spatialShiftPx = 14,
  frameOffset = -3,
  phase = 0,
): TimeSliceBand[] {
  const count = Math.max(2, Math.min(8, Math.round(slices)));
  const clampedShift = Math.max(-24, Math.min(24, spatialShiftPx));
  const step = 100 / count;
  const bands: TimeSliceBand[] = [];

  for (let i = 0; i < count; i++) {
    const startPct = Number((i * step).toFixed(3));
    const endPct = Number(((i + 1) * step).toFixed(3));
    const isDisplaced = (i + Math.abs(Math.round(phase))) % 2 === 1;
    const dir = i % 2 === 0 ? 1 : -1;

    const clipPath =
      orientation === "vertical"
        ? `inset(0% ${(100 - endPct).toFixed(3)}% 0% ${startPct.toFixed(3)}%)`
        : `inset(${startPct.toFixed(3)}% 0% ${(100 - endPct).toFixed(3)}% 0%)`;

    const offsetXPx =
      isDisplaced && orientation === "horizontal" ? clampedShift * dir : 0;
    const offsetYPx =
      isDisplaced && orientation === "vertical" ? clampedShift * dir : 0;

    bands.push({
      index: i,
      isDisplaced,
      startPct,
      endPct,
      clipPath,
      offsetXPx,
      offsetYPx,
      frameOffset: isDisplaced ? Math.round(frameOffset) : 0,
    });
  }

  return bands;
}

/**
 * Optional tint/seam accent layer for `time-slice` (the actual temporally
 * shifted video slices render inside `AnimeEdit.tsx` on the video stack).
 */
export const TimeSliceFX: React.FC<FxPassProps> = ({ params }) => {
  const orientation = (
    params.orientation === "vertical" ? "vertical" : "horizontal"
  ) as TimeSliceOrientation;
  const slices = typeof params.slices === "number" ? params.slices : 2;
  const phase = typeof params.phase === "number" ? params.phase : 0;
  const tintColor =
    typeof params.tintColor === "string" ? params.tintColor : "";
  const tintOpacity =
    typeof params.tintOpacity === "number"
      ? Math.min(0.65, Math.max(0, params.tintOpacity))
      : 0;

  if (!tintColor || tintOpacity <= 0.005) {
    return null;
  }

  const bands = computeTimeSliceBands(orientation, slices, 0, 0, phase).filter(
    (b) => b.isDisplaced,
  );

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {bands.map((band) => (
        <div
          key={band.index}
          style={{
            position: "absolute",
            inset: 0,
            clipPath: band.clipPath,
            backgroundColor: tintColor,
            opacity: tintOpacity,
            mixBlendMode: "multiply",
          }}
        />
      ))}
    </div>
  );
};
