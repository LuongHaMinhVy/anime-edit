import type { ColorGradeTokens, FilmLookPreset, FilmStockPreset } from "../types.ts";

export interface MagicBulletLookDefinition {
  contrastMul: number;
  saturationMul: number;
  brightnessMul: number;
  grayscale?: number;
  halationFloor?: number;
  diffusionFloor?: number;
  shadowTint: string;
  shadowOpacity: number;
  midTint: string;
  midOpacity: number;
  hiTint: string;
  hiOpacity: number;
}

export const MAGIC_BULLET_LOOKS: Record<
  Exclude<FilmLookPreset, "none">,
  MagicBulletLookDefinition
> = {
  "kodak-2383": {
    contrastMul: 1.06,
    saturationMul: 1.04,
    brightnessMul: 1.0,
    shadowTint: "#0b2436",
    shadowOpacity: 0.22,
    midTint: "#f2c078",
    midOpacity: 0.08,
    hiTint: "#ffe4b5",
    hiOpacity: 0.06,
  },
  "fuji-velvia": {
    contrastMul: 1.08,
    saturationMul: 1.18,
    brightnessMul: 1.01,
    shadowTint: "#101b36",
    shadowOpacity: 0.18,
    midTint: "#38bdf8",
    midOpacity: 0.07,
    hiTint: "#f472b6",
    hiOpacity: 0.07,
  },
  "cyber-teal-orange": {
    contrastMul: 1.1,
    saturationMul: 1.08,
    brightnessMul: 0.99,
    shadowTint: "#062c33",
    shadowOpacity: 0.28,
    midTint: "#ff7a33",
    midOpacity: 0.09,
    hiTint: "#ffd166",
    hiOpacity: 0.06,
  },
  "midnight-violet": {
    contrastMul: 1.1,
    saturationMul: 1.06,
    brightnessMul: 0.97,
    shadowTint: "#1a0b2e",
    shadowOpacity: 0.28,
    midTint: "#9333ea",
    midOpacity: 0.08,
    hiTint: "#f0abfc",
    hiOpacity: 0.06,
  },
  "cinestill-800t": {
    contrastMul: 1.09,
    saturationMul: 1.05,
    brightnessMul: 0.98,
    halationFloor: 0.42,
    diffusionFloor: 0.2,
    shadowTint: "#082032",
    shadowOpacity: 0.26,
    midTint: "#38bdf8",
    midOpacity: 0.07,
    hiTint: "#ff5c39",
    hiOpacity: 0.09,
  },
  "bleach-bypass": {
    contrastMul: 1.24,
    saturationMul: 0.56,
    brightnessMul: 0.98,
    shadowTint: "#111827",
    shadowOpacity: 0.28,
    midTint: "#94a3b8",
    midOpacity: 0.08,
    hiTint: "#e2e8f0",
    hiOpacity: 0.08,
  },
  "warm-anime-gold": {
    contrastMul: 1.05,
    saturationMul: 1.14,
    brightnessMul: 1.03,
    diffusionFloor: 0.28,
    shadowTint: "#1e1b4b",
    shadowOpacity: 0.16,
    midTint: "#fbbf24",
    midOpacity: 0.1,
    hiTint: "#fef08a",
    hiOpacity: 0.1,
  },
  "noir-silver": {
    contrastMul: 1.32,
    saturationMul: 0.0,
    brightnessMul: 0.98,
    grayscale: 1,
    shadowTint: "#09090b",
    shadowOpacity: 0.3,
    midTint: "#a1a1aa",
    midOpacity: 0.05,
    hiTint: "#f4f4f5",
    hiOpacity: 0.08,
  },
};

export interface FilmStockParams {
  grainOpacity: number;
  baseFrequency: number;
  colorGrain: boolean;
  halationBoost: number;
}

export const MAGIC_BULLET_FILM_STOCKS: Record<
  Exclude<FilmStockPreset, "none">,
  FilmStockParams
> = {
  "35mm-kodak": {
    grainOpacity: 0.12,
    baseFrequency: 0.85,
    colorGrain: true,
    halationBoost: 0.22,
  },
  "16mm-gritty": {
    grainOpacity: 0.22,
    baseFrequency: 0.58,
    colorGrain: true,
    halationBoost: 0.34,
  },
  "8mm-vintage": {
    grainOpacity: 0.3,
    baseFrequency: 0.42,
    colorGrain: true,
    halationBoost: 0.45,
  },
};

/**
 * Computes a 4x5 SVG feColorMatrix for Magic Bullet Colorista temperature (-1..1),
 * tint (-1..1), and exposure (-1..1 EV).
 */
export function buildColoristaMatrix(
  temperature = 0,
  tint = 0,
  exposure = 0,
): string {
  const temp = Math.max(-1, Math.min(1, temperature));
  const tn = Math.max(-1, Math.min(1, tint));
  const evGain = Math.pow(2, Math.max(-1, Math.min(1, exposure)) * 0.55);

  const rGain = evGain * (1 + temp * 0.16 + tn * 0.07);
  const gGain = evGain * (1 - tn * 0.11);
  const bGain = evGain * (1 - temp * 0.16 + tn * 0.07);

  return [
    `${rGain.toFixed(4)} 0 0 0 0`,
    `0 ${gGain.toFixed(4)} 0 0 0`,
    `0 0 ${bGain.toFixed(4)} 0 0`,
    "0 0 0 1 0",
  ].join("  ");
}

/**
 * Resolves effective Magic Bullet Looks + Film parameters by combining base tokens
 * with any active `filmLook` and `filmStock` presets.
 */
export function resolveMagicBulletGrade(grade: ColorGradeTokens): {
  contrast: number;
  saturation: number;
  brightness: number;
  grayscale: number;
  halation: number;
  diffusion: number;
  grainOpacity: number;
  grainBaseFrequency: number;
  grainColor: boolean;
  shadowTintColor?: string;
  shadowTintOpacity: number;
  tintColor?: string;
  tintOpacity: number;
  highlightTintColor?: string;
  highlightTintOpacity: number;
} {
  const look =
    grade.filmLook && grade.filmLook !== "none"
      ? MAGIC_BULLET_LOOKS[grade.filmLook]
      : undefined;
  const stock =
    grade.filmStock && grade.filmStock !== "none"
      ? MAGIC_BULLET_FILM_STOCKS[grade.filmStock]
      : undefined;

  const grainSize = Math.max(0.4, Math.min(2.2, grade.filmGrainSize ?? 1));
  const baseFreq = (stock?.baseFrequency ?? 0.82) / grainSize;

  return {
    contrast: grade.contrast * (look?.contrastMul ?? 1),
    saturation: grade.saturation * (look?.saturationMul ?? 1),
    brightness: grade.brightness * (look?.brightnessMul ?? 1),
    grayscale: Math.max(grade.grayscale ?? 0, look?.grayscale ?? 0),
    halation: Math.max(
      grade.halation ?? 0,
      look?.halationFloor ?? 0,
      stock?.halationBoost ?? 0,
    ),
    diffusion: Math.max(grade.diffusion ?? 0, look?.diffusionFloor ?? 0),
    grainOpacity: Math.max(grade.filmGrain, stock?.grainOpacity ?? 0),
    grainBaseFrequency: Number(baseFreq.toFixed(3)),
    grainColor: grade.filmGrainColor ?? stock?.colorGrain ?? false,
    shadowTintColor: grade.shadowTintColor ?? look?.shadowTint,
    shadowTintOpacity: grade.shadowTintOpacity ?? look?.shadowOpacity ?? 0,
    tintColor: grade.tintColor ?? look?.midTint,
    tintOpacity: grade.tintOpacity ?? look?.midOpacity ?? 0,
    highlightTintColor: grade.highlightTintColor ?? look?.hiTint,
    highlightTintOpacity: grade.highlightTintOpacity ?? look?.hiOpacity ?? 0,
  };
}
