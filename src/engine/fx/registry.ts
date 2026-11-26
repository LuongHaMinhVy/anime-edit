import type React from "react";
import type { FxEventType, StylePackConfig, SupportedFps } from "../types.ts";
import { LetterboxFX, VignettePulseFX } from "./AtmosphereFX.tsx";
import { FlashFX } from "./FlashFX.tsx";
import { GlitchSliceFX } from "./GlitchSliceFX.tsx";
import { ImpactFrameFX } from "./ImpactFrameFX.tsx";
import { RgbSplitFX } from "./RgbSplitFX.tsx";
import { VideoOverlayFX } from "./VideoOverlayFX.tsx";

export interface FxPassProps {
  frame: number;
  localFrame: number;
  durationFrames: number;
  fps: SupportedFps;
  params: Record<string, number | string | boolean>;
  style: StylePackConfig;
}

export type FxPassComponent = React.FC<FxPassProps>;

export const FX_REGISTRY: Record<FxEventType, FxPassComponent> = {
  "impact-frame": ImpactFrameFX,
  flash: FlashFX,
  "rgb-split": RgbSplitFX,
  "vignette-pulse": VignettePulseFX,
  letterbox: LetterboxFX,
  "glitch-slice": GlitchSliceFX,
  "overlay-video": VideoOverlayFX,
};

/**
 * Extension seam for v2: swap any FX pass (e.g. CSS -> WebGL shader)
 * without altering EditTimeline schemas or FxStack orchestration.
 */
export function registerFxPass(
  type: FxEventType,
  component: FxPassComponent,
): void {
  FX_REGISTRY[type] = component;
}

export function getFxPass(type: FxEventType): FxPassComponent {
  return FX_REGISTRY[type];
}
