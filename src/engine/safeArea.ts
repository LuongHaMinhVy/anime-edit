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

const PORTRAIT_4_5_SAFE_AREA: SafeAreaBox = {
  left: 0.06,
  right: 0.94,
  top: 0.08,
  bottom: 0.88,
};

const STANDARD_SAFE_AREA: SafeAreaBox = {
  left: 0.06,
  right: 0.94,
  top: 0.07,
  bottom: 0.93,
};

/**
 * Returns normalized [0..1] safe-area boundaries for text placement.
 * Vertical 9:16 reserves extra right/bottom/top margin for TikTok UI overlays;
 * 4:5 and 3:4 short portraits reserve clean feed margins.
 */
export function getSafeArea(aspect: AspectPreset): SafeAreaBox {
  if (aspect === "9:16") return TIKTOK_VERTICAL_SAFE_AREA;
  if (aspect === "4:5" || aspect === "3:4") return PORTRAIT_4_5_SAFE_AREA;
  return STANDARD_SAFE_AREA;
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
