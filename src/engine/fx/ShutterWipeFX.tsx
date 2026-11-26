import type React from "react";
import type { FxPassProps } from "./registry.ts";

export type ShutterMode = "full" | "top" | "bottom" | "left" | "right";

export function computeShutterRect(
  mode: ShutterMode,
  coverage = 0.52,
): React.CSSProperties {
  const pct = `${(Math.min(1, Math.max(0.1, coverage)) * 100).toFixed(1)}%`;
  if (mode === "top") {
    return { top: 0, left: 0, right: 0, height: pct };
  }
  if (mode === "bottom") {
    return { bottom: 0, left: 0, right: 0, height: pct };
  }
  if (mode === "left") {
    return { top: 0, bottom: 0, left: 0, width: pct };
  }
  if (mode === "right") {
    return { top: 0, bottom: 0, right: 0, width: pct };
  }
  return { inset: 0 };
}

/**
 * 1-2 frame opaque full or half-frame shutter wipe (black or deep purple),
 * matching classic rhythm-loop anime edits like 1.mp4.
 */
export const ShutterWipeFX: React.FC<FxPassProps> = ({ params }) => {
  const mode = (
    typeof params.mode === "string" ? params.mode : "full"
  ) as ShutterMode;
  const color = typeof params.color === "string" ? params.color : "#000000";
  const coverage =
    typeof params.coverage === "number" ? params.coverage : 0.52;
  const opacity =
    typeof params.opacity === "number"
      ? Math.min(1, Math.max(0, params.opacity))
      : 1;

  return (
    <div
      style={{
        position: "absolute",
        pointerEvents: "none",
        backgroundColor: color,
        opacity,
        ...computeShutterRect(mode, coverage),
      }}
    />
  );
};
