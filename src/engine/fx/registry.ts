import type React from "react";
import type { FxEventType, StylePackConfig, SupportedFps } from "../types.ts";
import { LetterboxFX, VignettePulseFX } from "./AtmosphereFX.tsx";
import { BloomSwellFX } from "./BloomSwellFX.tsx";
import { DesatPulseFX } from "./DesatPulseFX.tsx";
import { FlashFX } from "./FlashFX.tsx";
import { FlickerFX } from "./FlickerFX.tsx";
import { GlitchSliceFX } from "./GlitchSliceFX.tsx";
import { ImpactFrameFX } from "./ImpactFrameFX.tsx";
import { RgbSplitFX } from "./RgbSplitFX.tsx";
import { ShutterWipeFX } from "./ShutterWipeFX.tsx";
import { SplitCurtainFX } from "./SplitCurtainFX.tsx";
import { TimeSliceFX } from "./TimeSliceFX.tsx";
import { TimeWarpRgbFX } from "./TimeWarpRgbFX.tsx";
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
  "shutter-wipe": ShutterWipeFX,
  "bloom-swell": BloomSwellFX,
  flicker: FlickerFX,
  "time-warp-rgb": TimeWarpRgbFX,
  "time-slice": TimeSliceFX,
  "desat-pulse": DesatPulseFX,
  "split-curtain": SplitCurtainFX,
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
