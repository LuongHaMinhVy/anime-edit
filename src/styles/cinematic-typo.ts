import type { StylePackConfig } from "../engine/types.ts";

export const CINEMATIC_TYPO_STYLE: StylePackConfig = {
  id: "cinematic-typo",
  name: "Cinematic Typo",
  defaultFps: 24,
  shotDurationSec: {
    buildup: [1.5, 3.0],
    drop: [1.2, 2.2],
  },
  defaultRetime: {
    mode: "constant",
    rate: 0.8,
    interpolation: "minterpolate",
  },
  transitions: [
    { type: "crossfade", durationAt30: 10 },
    { type: "hard-cut", durationAt30: 0 },
    { type: "zoom-in", durationAt30: 12 },
  ],
  camera: {
    punchOnStart: 0.02,
    shakeIntensity: 0,
    shakeDecayAt30: 0,
    zoomRange: [1.0, 1.05],
  },
  grade: {
    contrast: 1.1,
    saturation: 0.88,
    brightness: 0.96,
    vignette: 0.65,
    filmGrain: 0.28,
    letterbox: 0.1,
    sharpen: 0.25,
    unsharpRadius: 1.2,
    shadowCrush: 1.08,
    blackCrushOffset: 0.04,
    tintColor: "#1e293b",
    tintOpacity: 0.12,
  },
  fx: {
    impactFrameEnabled: false,
    impactFramesAt30: 0,
    impactVariant: "tint",
    rgbSplitOnKick: false,
    flashOnDrop: false,
    vignettePulse: false,
  },
  text: {
    defaultRoles: ["quote", "caption", "title"],
    defaultEntrance: "blur-slide",
    defaultExit: "blur-out",
    accentColor: "#f59e0b",
    textColor: "#f1f5f9",
  },
  beatSyncToleranceFramesAt30: null,
};
