import type React from "react";
import type { FxPassProps } from "./registry.ts";

export function computeImpactFrameFilter(variant: string): string {
  if (variant === "invert") {
    return "invert(1) contrast(1.65)";
  }
  if (variant === "tint") {
    return "sepia(0.85) hue-rotate(-20deg) saturate(3) contrast(1.85)";
  }
  return "grayscale(1) contrast(3.2) brightness(1.08)";
}

export const ImpactFrameFX: React.FC<FxPassProps> = ({ params }) => {
  const variant =
    typeof params.variant === "string" ? params.variant : "bw-high-contrast";
  const filter = computeImpactFrameFilter(variant);
  const tintColor =
    typeof params.tintColor === "string" ? params.tintColor : "#ff2244";

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        backdropFilter: filter,
        WebkitBackdropFilter: filter,
        backgroundColor: variant === "tint" ? tintColor : "transparent",
        opacity: variant === "tint" ? 0.28 : 1,
        mixBlendMode: variant === "tint" ? "color" : "normal",
      }}
    />
  );
};
