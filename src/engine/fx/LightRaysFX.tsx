import type React from "react";
import { AbsoluteFill } from "remotion";
import { seededRandom } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

/**
 * Trapcode Shine (volumetric god-rays) + Trapcode Starglow (4/6-point chromatic star glints)
 * free procedural SVG implementation.
 */
export const LightRaysFX: React.FC<FxPassProps> = ({
  frame,
  fps,
  params,
}) => {
  const mode = params.mode === "starglow" ? "starglow" : "shine";
  const intensity = Math.min(
    1.2,
    Math.max(0, typeof params.intensity === "number" ? params.intensity : 0.6),
  );
  if (intensity <= 0.01) {
    return null;
  }

  const color = typeof params.color === "string" ? params.color : "#7dd3fc";
  const secondaryColor =
    typeof params.secondaryColor === "string"
      ? params.secondaryColor
      : "#f472b6";
  const timeSec = frame / Math.max(1, fps);

  if (mode === "starglow") {
    const count = Math.min(
      14,
      Math.max(2, typeof params.count === "number" ? Math.round(params.count) : 6),
    );
    const seed = typeof params.seed === "number" ? params.seed : 77;
    const rng = seededRandom(seed);
    const stars = Array.from({ length: count }, (_, idx) => {
      const x = 14 + rng() * 72;
      const y = 14 + rng() * 72;
      const baseSize = 26 + rng() * 44;
      const phase = rng() * Math.PI * 2;
      const pulse = 0.4 + 0.6 * Math.sin(timeSec * 5.2 + phase);
      return {
        id: idx,
        x,
        y,
        size: baseSize * (0.75 + 0.35 * pulse),
        opacity: Math.min(0.95, intensity * (0.35 + 0.65 * pulse)),
        color: idx % 2 === 0 ? color : secondaryColor,
      };
    });

    return (
      <AbsoluteFill
        style={{ pointerEvents: "none", mixBlendMode: "screen" }}
      >
        <svg viewBox="0 0 1000 1000" width="100%" height="100%">
          {stars.map((st) => {
            const cx = st.x * 10;
            const cy = st.y * 10;
            const r = st.size;
            return (
              <g key={st.id} opacity={st.opacity.toFixed(2)}>
                <line
                  x1={cx - r}
                  y1={cy}
                  x2={cx + r}
                  y2={cy}
                  stroke={st.color}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <line
                  x1={cx}
                  y1={cy - r}
                  x2={cx}
                  y2={cy + r}
                  stroke="#ffffff"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <line
                  x1={cx - r * 0.55}
                  y1={cy - r * 0.55}
                  x2={cx + r * 0.55}
                  y2={cy + r * 0.55}
                  stroke={st.color}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <line
                  x1={cx + r * 0.55}
                  y1={cy - r * 0.55}
                  x2={cx - r * 0.55}
                  y2={cy + r * 0.55}
                  stroke={secondaryColor}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <circle cx={cx} cy={cy} r={r * 0.14} fill="#ffffff" />
              </g>
            );
          })}
        </svg>
      </AbsoluteFill>
    );
  }

  // Trapcode Shine volumetric radial god-rays
  const originX =
    typeof params.originX === "number"
      ? params.originX
      : 0.5 + Math.sin(timeSec * 0.8) * 0.22;
  const originY = typeof params.originY === "number" ? params.originY : 0.08;
  const rayCount = Math.min(
    20,
    Math.max(4, typeof params.rays === "number" ? Math.round(params.rays) : 9),
  );
  const ox = originX * 1000;
  const oy = originY * 1000;
  const gradId = `shine-grad-${frame % 60}`;

  const rays = Array.from({ length: rayCount }, (_, idx) => {
    const spread = 135;
    const baseAngle = 90 - spread / 2 + (idx / Math.max(1, rayCount - 1)) * spread;
    const drift = Math.sin(timeSec * 1.4 + idx * 1.1) * 5;
    const angleRad = ((baseAngle + drift) * Math.PI) / 180;
    const halfWidthRad = (4.5 + (idx % 3) * 2.2) * (Math.PI / 180);
    const len = 1450;
    const x1 = ox + Math.cos(angleRad - halfWidthRad) * len;
    const y1 = oy + Math.sin(angleRad - halfWidthRad) * len;
    const x2 = ox + Math.cos(angleRad + halfWidthRad) * len;
    const y2 = oy + Math.sin(angleRad + halfWidthRad) * len;
    const op =
      intensity * (0.14 + 0.14 * (0.5 + 0.5 * Math.sin(timeSec * 2.3 + idx)));
    return {
      id: idx,
      points: `${ox.toFixed(1)},${oy.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`,
      opacity: Math.min(0.42, op),
    };
  });

  return (
    <AbsoluteFill
      style={{ pointerEvents: "none", mixBlendMode: "screen" }}
    >
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        width="100%"
        height="100%"
      >
        <defs>
          <radialGradient
            id={gradId}
            cx={`${(originX * 100).toFixed(1)}%`}
            cy={`${(originY * 100).toFixed(1)}%`}
            r="85%"
          >
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="30%" stopColor={color} stopOpacity="0.65" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </radialGradient>
        </defs>
        {rays.map((ray) => (
          <polygon
            key={ray.id}
            points={ray.points}
            fill={`url(#${gradId})`}
            opacity={ray.opacity.toFixed(3)}
          />
        ))}
      </svg>
    </AbsoluteFill>
  );
};
