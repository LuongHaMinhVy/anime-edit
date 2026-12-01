import type {
  AspectPreset,
  EasingName,
  SupportedFps,
} from "./types.ts";

/** Canonical pixel dimensions for each supported aspect preset. */
export const ASPECT_DIMENSIONS: Record<
  AspectPreset,
  { width: number; height: number }
> = {
  "9:16": { width: 1080, height: 1920 },
  "3:4": { width: 1080, height: 1440 },
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
  "4:3": { width: 1440, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
};

/**
 * Converts a frame duration defined at 30fps into the target timeline FPS
 * while preserving physical wall-clock duration.
 */
export function scaleFrames(framesAt30: number, fps: SupportedFps): number {
  return framesAt30 <= 0 ? 0 : Math.max(1, Math.round(framesAt30 * (fps / 30)));
}

/**
 * Pure TypeScript cubic-bezier easing solver (Newton-Raphson with bisection fallback)
 * so Node CLI scripts and Remotion components share identical curves with zero remotion imports.
 */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (u: number): number => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u: number): number => ((ay * u + by) * u + cy) * u;
  const sampleDerivX = (u: number): number => (3 * ax * u + 2 * bx) * u + cx;

  const solveU = (x: number): number => {
    let u = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(u) - x;
      if (Math.abs(err) < 1e-7) {
        return u;
      }
      const d = sampleDerivX(u);
      if (Math.abs(d) < 1e-6) {
        break;
      }
      u -= err / d;
    }

    let lo = 0;
    let hi = 1;
    u = Math.min(1, Math.max(0, x));
    for (let i = 0; i < 24; i++) {
      const xEst = sampleX(u);
      if (Math.abs(xEst - x) < 1e-7) {
        return u;
      }
      if (x > xEst) {
        lo = u;
      } else {
        hi = u;
      }
      u = (lo + hi) * 0.5;
    }
    return u;
  };

  return (t: number): number => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    if (x1 === y1 && x2 === y2) return t;
    return sampleY(solveU(t));
  };
}

const EASING_MAP: Record<EasingName, (t: number) => number> = {
  linear: (t) => t,
  expoIn: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  expoOut: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  expoInOut: (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t < 0.5
      ? Math.pow(2, 20 * t - 10) / 2
      : (2 - Math.pow(2, -20 * t + 10)) / 2;
  },
  backOut: cubicBezier(0.34, 1.48, 0.64, 1),
  cubicOut: (t) => 1 - Math.pow(1 - t, 3),
  whipSnap: cubicBezier(0.16, 1.0, 0.22, 1.0),
  flowFastIn: cubicBezier(0.06, 0.92, 0.18, 1.0),
  flowSnapOut: cubicBezier(0.82, 0.0, 0.94, 0.08),
  flowGraphS: cubicBezier(0.86, 0.0, 0.14, 1.0),
  flowElastic: (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 1 - Math.pow(2, -9 * t) * Math.cos(t * Math.PI * 2.5);
  },
  flowOvershoot: cubicBezier(0.18, 1.28, 0.42, 1.0),
  hold: (t) => (t >= 1 ? 1 : 0),
};

/** Evaluates a named easing curve with input clamped to [0, 1]. */
export function applyEasing(
  t: number,
  easing: EasingName = "cubicOut",
): number {
  const clamped = Math.min(1, Math.max(0, t));
  return EASING_MAP[easing](clamped);
}

/** Linearly interpolates between `a` and `b` by factor `t`. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Mulberry32 deterministic PRNG yielding floats in [0, 1). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes the minimum framing scale required to keep footage edges outside
 * the viewport under camera shake, rotation, and whip transitions.
 */
export function computeMinSafeScale(
  shakeIntensityPx: number,
  width: number,
  maxRotateDeg: number,
  hasWhip: boolean,
): number {
  if (shakeIntensityPx <= 0 && maxRotateDeg === 0 && !hasWhip) {
    return 1;
  }

  return Math.max(
    1.15,
    1 +
      (2 * Math.abs(shakeIntensityPx)) / Math.max(1, width) +
      Math.abs(Math.sin((Math.abs(maxRotateDeg) * Math.PI) / 180)) * 0.6 +
      (hasWhip ? 0.08 : 0),
  );
}
