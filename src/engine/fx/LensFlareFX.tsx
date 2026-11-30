import type React from "react";
import { AbsoluteFill } from "remotion";
import { applyEasing } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

export interface LensFlareGhost {
  xPct: number;
  yPct: number;
  radiusPct: number;
  color: string;
  opacity: number;
}

/**
 * Computes optical-axis iris ghosts opposite the light source through frame center (50%, 50%),
 * modeled after Video Copilot Optical Flares / Sapphire S_LensFlare.
 */
export function computeLensFlareGhosts(
  sourceXPct: number,
  sourceYPct: number,
  color: string,
  secondaryColor: string,
  intensity: number,
): LensFlareGhost[] {
  const dx = 50 - sourceXPct;
  const dy = 50 - sourceYPct;
  const specs = [
    { t: 0.42, r: 5.5, col: secondaryColor, op: 0.22 },
    { t: 0.85, r: 3.2, col: color, op: 0.28 },
    { t: 1.35, r: 8.5, col: secondaryColor, op: 0.16 },
    { t: 1.72, r: 4.4, col: "#ffffff", op: 0.24 },
    { t: 2.08, r: 11.0, col: color, op: 0.13 },
  ];

  return specs.map((sp) => ({
    xPct: sourceXPct + dx * sp.t,
    yPct: sourceYPct + dy * sp.t,
    radiusPct: sp.r,
    color: sp.col,
    opacity: Math.min(0.65, sp.op * intensity),
  }));
}

export const LensFlareFX: React.FC<FxPassProps> = ({
  localFrame,
  durationFrames,
  params,
}) => {
  const safeDur = Math.max(1, durationFrames);
  const p = safeDur > 1 ? localFrame / (safeDur - 1) : 0;

  const startX = typeof params.x === "number" ? params.x : 0.22;
  const startY = typeof params.y === "number" ? params.y : 0.28;
  const endX = typeof params.endX === "number" ? params.endX : startX + 0.56;
  const endY = typeof params.endY === "number" ? params.endY : startY + 0.12;
  const intensity = Math.min(
    1.5,
    Math.max(0, typeof params.intensity === "number" ? params.intensity : 0.85),
  );
  const color = typeof params.color === "string" ? params.color : "#64d8ff";
  const secondaryColor =
    typeof params.secondaryColor === "string"
      ? params.secondaryColor
      : "#c084fc";
  const streakScale =
    typeof params.streakScale === "number" ? params.streakScale : 1.0;

  // Smooth bell envelope so flares bloom in and out cleanly across transitions
  const env =
    params.mode === "steady"
      ? 1
      : p < 0.2
        ? applyEasing(p / 0.2, "cubicOut")
        : p > 0.75
          ? 1 - applyEasing((p - 0.75) / 0.25, "cubicOut")
          : 1;

  const effIntensity = intensity * env;
  if (effIntensity <= 0.01) {
    return null;
  }

  const easedPos = applyEasing(p, "flowGraphS");
  const cx = (startX + (endX - startX) * easedPos) * 100;
  const cy = (startY + (endY - startY) * easedPos) * 100;
  const ghosts = computeLensFlareGhosts(
    cx,
    cy,
    color,
    secondaryColor,
    effIntensity,
  );

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        mixBlendMode: "screen",
        overflow: "hidden",
      }}
    >
      {/* Primary soft atmospheric halo */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(circle at ${cx.toFixed(1)}% ${cy.toFixed(1)}%, rgba(255,255,255,${(0.75 * effIntensity).toFixed(3)}) 0%, ${color} 9%, rgba(0,0,0,0) 36%)`,
          opacity: Math.min(1, effIntensity),
        }}
      />

      {/* Horizontal anamorphic streak */}
      <div
        style={{
          position: "absolute",
          left: `${(cx - 58 * streakScale).toFixed(1)}%`,
          top: `${cy.toFixed(1)}%`,
          width: `${(116 * streakScale).toFixed(1)}%`,
          height: `${(3.2 * streakScale).toFixed(1)}%`,
          transform: "translateY(-50%)",
          background: `linear-gradient(90deg, rgba(0,0,0,0) 0%, ${color} 32%, #ffffff 50%, ${color} 68%, rgba(0,0,0,0) 100%)`,
          filter: "blur(6px)",
          opacity: Math.min(0.92, 0.76 * effIntensity),
        }}
      />

      {/* Razor inner core streak */}
      <div
        style={{
          position: "absolute",
          left: `${(cx - 38 * streakScale).toFixed(1)}%`,
          top: `${cy.toFixed(1)}%`,
          width: `${(76 * streakScale).toFixed(1)}%`,
          height: "3px",
          transform: "translateY(-50%)",
          background:
            "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.95) 50%, rgba(255,255,255,0) 100%)",
          opacity: Math.min(1, 0.9 * effIntensity),
        }}
      />

      {/* Chromatic polygonal iris ghosts */}
      {ghosts.map((g, idx) => (
        <div
          key={idx}
          style={{
            position: "absolute",
            left: `${g.xPct.toFixed(1)}%`,
            top: `${g.yPct.toFixed(1)}%`,
            width: `${(g.radiusPct * 2).toFixed(1)}%`,
            aspectRatio: "1 / 1",
            transform: "translate(-50%, -50%)",
            borderRadius: "50%",
            background: `radial-gradient(circle, ${g.color} 0%, rgba(0,0,0,0) 72%)`,
            border: `1px solid ${g.color}`,
            opacity: g.opacity,
          }}
        />
      ))}
    </AbsoluteFill>
  );
};
