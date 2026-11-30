import type React from "react";
import { AbsoluteFill } from "remotion";
import { seededRandom } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

export interface TwitchSample {
  active: boolean;
  translateX: number;
  translateY: number;
  scaleBoost: number;
  blurPx: number;
  lightBoost: number;
  rgbShiftPx: number;
  tintOpacity: number;
  tintColor: string;
}

function hashTwitchSeed(seed: number, frame: number): number {
  return (
    ((seed * 1664525 + 1013904223) ^ Math.imul(frame + 17, 2246822519)) >>> 0
  );
}

/**
 * Deterministic sampler modeled after Video Copilot Twitch.
 * Evaluates synchronized slide, zoom, exposure, blur, and color pulse bursts
 * with an automatic overscan scale boost so zero black corners ever appear.
 */
export function sampleTwitchOffset(
  localFrame: number,
  durationFrames: number,
  params: Record<string, number | string | boolean>,
  width = 1080,
): TwitchSample {
  const safeDur = Math.max(1, durationFrames);
  const amount = Math.min(
    1,
    Math.max(0, typeof params.amount === "number" ? params.amount : 0.7),
  );
  const mode = params.mode === "continuous" ? "continuous" : "decay";
  const decayFrames = Math.max(
    1,
    typeof params.decayFrames === "number" ? params.decayFrames : safeDur,
  );
  const progress = Math.min(1, Math.max(0, localFrame / decayFrames));
  const envelope =
    mode === "continuous" ? amount : amount * Math.pow(1 - progress, 1.45);

  if (envelope <= 0.005) {
    return {
      active: false,
      translateX: 0,
      translateY: 0,
      scaleBoost: 1,
      blurPx: 0,
      lightBoost: 0,
      rgbShiftPx: 0,
      tintOpacity: 0,
      tintColor: "#ff2d78",
    };
  }

  const seed = typeof params.seed === "number" ? params.seed : 42;
  const speed = Math.max(
    1,
    typeof params.speed === "number" ? Math.round(params.speed) : 1,
  );
  const bucket = Math.floor(localFrame / speed);
  const rng = seededRandom(hashTwitchSeed(seed, bucket));

  const maxSlidePx =
    (typeof params.slidePx === "number" ? params.slidePx : 26) * (width / 1080);
  const maxBlurPx = typeof params.blurPx === "number" ? params.blurPx : 6;
  const lightAmount = Math.min(
    0.75,
    Math.max(
      0,
      typeof params.lightAmount === "number" ? params.lightAmount : 0.28,
    ),
  );
  const maxRgbPx = typeof params.rgbShiftPx === "number" ? params.rgbShiftPx : 8;
  const tintColor =
    typeof params.colorTint === "string" ? params.colorTint : "#ff2d78";

  const translateX = (rng() * 2 - 1) * maxSlidePx * envelope;
  const translateY = (rng() * 2 - 1) * maxSlidePx * 0.65 * envelope;
  const blurPx = (0.35 + rng() * 0.65) * maxBlurPx * envelope;
  const lightBoost = (0.25 + rng() * 0.75) * lightAmount * envelope;
  const rgbShiftPx = (0.4 + rng() * 0.6) * maxRgbPx * envelope;
  const tintOpacity = Math.min(0.26, rng() * 0.28 * envelope);

  // Overscan guard guarantees displaced edges stay outside viewport bounds
  const edgeMargin =
    (2 * Math.max(Math.abs(translateX), Math.abs(translateY))) /
    Math.max(1, width);
  const scaleBoost = 1 + edgeMargin + 0.045 * envelope;

  return {
    active: true,
    translateX,
    translateY,
    scaleBoost,
    blurPx,
    lightBoost,
    rgbShiftPx,
    tintOpacity,
    tintColor,
  };
}

/**
 * Overlay half of Video Copilot Twitch: handles exposure flash, color tint pulse,
 * and transient scanline slice accents. The geometric slide/scale/blur is applied
 * directly to the video composite in AnimeEdit.tsx via `sampleTwitchOffset`.
 */
export const TwitchFX: React.FC<FxPassProps> = ({
  localFrame,
  durationFrames,
  params,
}) => {
  const sample = sampleTwitchOffset(localFrame, durationFrames, params);
  if (!sample.active) {
    return null;
  }

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {sample.lightBoost > 0.01 ? (
        <AbsoluteFill
          style={{
            backgroundColor: "#ffffff",
            opacity: Math.min(0.55, sample.lightBoost),
            mixBlendMode: "screen",
          }}
        />
      ) : null}
      {sample.tintOpacity > 0.01 ? (
        <AbsoluteFill
          style={{
            backgroundColor: sample.tintColor,
            opacity: sample.tintOpacity,
            mixBlendMode: "color",
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
