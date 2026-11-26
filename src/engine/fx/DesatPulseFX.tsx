import type React from "react";
import { applyEasing } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

/**
 * Computes normalized desaturation strength [0..1] for a brief off-beat
 * silver-monochrome pulse (inspired by soft glaze 60fps TikTok edits).
 */
export function computeDesatPulseAmount(
  localFrame: number,
  durationFrames: number,
  maxAmount = 0.92,
): number {
  if (durationFrames <= 0 || localFrame < 0 || localFrame >= durationFrames) {
    return 0;
  }
  const clampedMax = Math.min(1, Math.max(0, maxAmount));
  if (durationFrames <= 2) {
    return clampedMax;
  }
  const p = localFrame / Math.max(1, durationFrames - 1);
  // Instant snap on frame 0..0.4, smooth expo release on tail
  const release = p <= 0.4 ? 1 : 1 - applyEasing((p - 0.4) / 0.6, "cubicOut");
  return Number((clampedMax * release).toFixed(4));
}

export const DesatPulseFX: React.FC<FxPassProps> = ({
  localFrame,
  durationFrames,
  params,
}) => {
  const maxAmount = typeof params.amount === "number" ? params.amount : 0.92;
  const tint = typeof params.tint === "string" ? params.tint : "#c8d6e8";
  const amount = computeDesatPulseAmount(localFrame, durationFrames, maxAmount);
  if (amount <= 0.01) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backdropFilter: `grayscale(${amount.toFixed(3)}) contrast(${(1 + amount * 0.08).toFixed(3)})`,
        WebkitBackdropFilter: `grayscale(${amount.toFixed(3)}) contrast(${(1 + amount * 0.08).toFixed(3)})`,
        backgroundColor: "transparent",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: tint,
          opacity: Number((amount * 0.08).toFixed(3)),
          mixBlendMode: "soft-light",
          pointerEvents: "none",
        }}
      />
    </div>
  );
};
