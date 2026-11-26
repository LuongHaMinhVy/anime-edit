import type { AspectPreset } from "./types.ts";

export interface SafeAreaBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const TIKTOK_VERTICAL_SAFE_AREA: SafeAreaBox = {
  left: 0.06,
  right: 0.85,
  top: 0.1,
  bottom: 0.78,
};

const STANDARD_SAFE_AREA: SafeAreaBox = {
  left: 0.06,
  right: 0.94,
  top: 0.07,
  bottom: 0.93,
};

/**
 * Returns normalized [0..1] safe-area boundaries for text placement.
 * Vertical 9:16 reserves extra right/bottom/top margin for TikTok UI overlays.
 */
export function getSafeArea(aspect: AspectPreset): SafeAreaBox {
  return aspect === "9:16" ? TIKTOK_VERTICAL_SAFE_AREA : STANDARD_SAFE_AREA;
}

/** Checks whether normalized coordinates `(x, y)` fall within the aspect safe area. */
export function isPointInSafeArea(
  x: number,
  y: number,
  aspect: AspectPreset,
): boolean {
  const box = getSafeArea(aspect);
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}
