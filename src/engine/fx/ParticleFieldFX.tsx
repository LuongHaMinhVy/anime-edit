import type React from "react";
import { AbsoluteFill } from "remotion";
import { seededRandom } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

export type ParticlePreset =
  | "embers"
  | "dust"
  | "snow"
  | "sparks"
  | "speed-lines";

export interface ParticleState {
  id: number;
  xPct: number;
  yPct: number;
  size: number;
  opacity: number;
  rotationDeg: number;
  color: string;
  stretch: number;
}

/**
 * Deterministic procedural particle solver modeled after Trapcode Particular.
 * Computes exact particle positions at any frame with zero mutable state so
 * parallel Remotion workers render identical frames.
 */
export function generateParticles(
  preset: ParticlePreset,
  frame: number,
  fps: number,
  count: number,
  seed: number,
  color: string,
  secondaryColor: string,
  speed = 1,
): ParticleState[] {
  const safeCount = Math.min(120, Math.max(4, Math.round(count)));
  const timeSec = (frame / Math.max(1, fps)) * speed;
  const rng = seededRandom(seed);
  const particles: ParticleState[] = [];

  for (let i = 0; i < safeCount; i++) {
    const baseX = rng();
    const baseY = rng();
    const phase = rng() * Math.PI * 2;
    const rate = 0.45 + rng() * 0.95;
    const sizeUnit = rng();
    const pickSecondary = rng() > 0.62;
    const pColor = pickSecondary ? secondaryColor : color;

    if (preset === "speed-lines") {
      // Anime radial speed lines around the perimeter
      const angleDeg = (i / safeCount) * 360 + (rng() - 0.5) * 6;
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 18 + phase);
      particles.push({
        id: i,
        xPct: 50,
        yPct: 50,
        size: 1.4 + sizeUnit * 2.8,
        opacity: 0.25 + pulse * 0.55,
        rotationDeg: angleDeg,
        color: pColor,
        stretch: 28 + sizeUnit * 24,
      });
      continue;
    }

    let x = baseX;
    let y = baseY;
    let rot = rng() * 360;
    let stretch = 1;
    let size = 3 + sizeUnit * 6;

    if (preset === "embers") {
      y = 1 - ((baseY + timeSec * 0.26 * rate) % 1);
      x =
        (baseX + Math.sin(timeSec * 2.2 * rate + phase) * 0.055 + 1) % 1;
      size = 2.5 + sizeUnit * 5.5;
      stretch = 1.6;
      rot = -12 + Math.sin(timeSec * 3 + phase) * 20;
    } else if (preset === "snow") {
      y = (baseY + timeSec * 0.16 * rate) % 1;
      x = (baseX + Math.sin(timeSec * 1.4 + phase) * 0.04 + 1) % 1;
      size = 3 + sizeUnit * 7;
    } else if (preset === "sparks") {
      const life = (baseY + timeSec * 0.85 * rate) % 1;
      const dir = (baseX - 0.5) * 1.4;
      x = (0.5 + dir * life + 1) % 1;
      y = (0.85 - life * 0.95 + 0.32 * life * life + 1) % 1;
      size = 2 + sizeUnit * 3.5;
      stretch = 3.2;
      rot = Math.atan2(-0.95 + 0.64 * life, dir) * (180 / Math.PI);
    } else {
      // dust
      x = (baseX + timeSec * 0.045 * rate + Math.sin(timeSec + phase) * 0.02 + 1) % 1;
      y = (baseY + Math.cos(timeSec * 0.7 + phase) * 0.03 + 1) % 1;
      size = 2 + sizeUnit * 4.5;
    }

    const edgeFade =
      Math.min(1, y * 5) * Math.min(1, (1 - y) * 5);
    const shimmer = 0.55 + 0.45 * Math.sin(timeSec * 4.5 + phase);
    particles.push({
      id: i,
      xPct: x * 100,
      yPct: y * 100,
      size,
      opacity: Math.max(0.08, Math.min(0.95, edgeFade * shimmer)),
      rotationDeg: rot,
      color: pColor,
      stretch,
    });
  }

  return particles;
}

export const ParticleFieldFX: React.FC<FxPassProps> = ({
  frame,
  fps,
  params,
}) => {
  const presetRaw = typeof params.preset === "string" ? params.preset : "embers";
  const preset: ParticlePreset =
    presetRaw === "dust" ||
    presetRaw === "snow" ||
    presetRaw === "sparks" ||
    presetRaw === "speed-lines"
      ? presetRaw
      : "embers";

  const count = typeof params.count === "number" ? params.count : 38;
  const seed = typeof params.seed === "number" ? params.seed : 101;
  const speed = typeof params.speed === "number" ? params.speed : 1;
  const opacity = Math.min(
    1,
    Math.max(0, typeof params.opacity === "number" ? params.opacity : 0.78),
  );
  const defaultColors: Record<ParticlePreset, [string, string]> = {
    embers: ["#ff7b29", "#ffd166"],
    dust: ["#e2e8f0", "#93c5fd"],
    snow: ["#ffffff", "#dbeafe"],
    sparks: ["#fde047", "#ff4d6d"],
    "speed-lines": ["#ffffff", "#7dd3fc"],
  };
  const color =
    typeof params.color === "string" ? params.color : defaultColors[preset][0];
  const secondaryColor =
    typeof params.secondaryColor === "string"
      ? params.secondaryColor
      : defaultColors[preset][1];

  const particles = generateParticles(
    preset,
    frame,
    fps,
    count,
    seed,
    color,
    secondaryColor,
    speed,
  );

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        opacity,
        mixBlendMode: preset === "snow" ? "normal" : "screen",
      }}
    >
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        width="100%"
        height="100%"
      >
        {preset === "speed-lines"
          ? particles.map((pt) => {
              const rad = (pt.rotationDeg * Math.PI) / 180;
              const innerR = 320 + (pt.id % 5) * 26;
              const outerR = 760;
              const x1 = 500 + Math.cos(rad) * innerR;
              const y1 = 500 + Math.sin(rad) * innerR;
              const x2 = 500 + Math.cos(rad) * outerR;
              const y2 = 500 + Math.sin(rad) * outerR;
              return (
                <line
                  key={pt.id}
                  x1={x1.toFixed(1)}
                  y1={y1.toFixed(1)}
                  x2={x2.toFixed(1)}
                  y2={y2.toFixed(1)}
                  stroke={pt.color}
                  strokeWidth={pt.size.toFixed(1)}
                  strokeLinecap="round"
                  opacity={pt.opacity.toFixed(2)}
                />
              );
            })
          : particles.map((pt) => {
              const cx = pt.xPct * 10;
              const cy = pt.yPct * 10;
              return (
                <ellipse
                  key={pt.id}
                  cx={cx.toFixed(1)}
                  cy={cy.toFixed(1)}
                  rx={(pt.size * pt.stretch).toFixed(1)}
                  ry={pt.size.toFixed(1)}
                  fill={pt.color}
                  opacity={pt.opacity.toFixed(2)}
                  transform={`rotate(${pt.rotationDeg.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})`}
                />
              );
            })}
      </svg>
    </AbsoluteFill>
  );
};
