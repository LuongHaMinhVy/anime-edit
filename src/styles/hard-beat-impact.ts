import type { StylePackConfig } from "../engine/types.ts";

export const HARD_BEAT_IMPACT_STYLE: StylePackConfig = {
  id: "hard-beat-impact",
  name: "Hard Beat Impact",
  defaultFps: 30,
  shotDurationSec: {
    buildup: [1.2, 2.0],
    drop: [0.2, 0.5],
  },
  defaultRetime: {
    mode: "constant",
    rate: 1.0,
    interpolation: "none",
  },
  transitions: [
    { type: "hard-cut", durationAt30: 0 },
    { type: "zoom-in", durationAt30: 5 },
    { type: "flash", durationAt30: 4 },
  ],
  camera: {
    punchOnStart: 0.1,
    shakeIntensity: 18,
    shakeDecayAt30: 10,
    zoomRange: [1.08, 1.0],
    rotateRangeDeg: [-1.4, 1.2],
  },
  grade: {
    contrast: 1.24,
    saturation: 1.1,
    brightness: 0.98,
    vignette: 0.48,
    filmGrain: 0.12,
    letterbox: 0,
    sharpen: 0.55,
    unsharpRadius: 1.3,
    shadowCrush: 1.14,
    blackCrushOffset: 0.07,
    glow: 0.12,
    glowRadius: 9,
    glowThreshold: 0.8,
  },
  fx: {
    impactFrameEnabled: true,
    impactFramesAt30: 2,
    impactVariant: "bw-high-contrast",
    rgbSplitOnKick: true,
    flashOnDrop: true,
    vignettePulse: true,
  },
  text: {
    defaultRoles: ["punch", "title"],
    defaultEntrance: "type-snap",
    defaultExit: "cut",
    accentColor: "#ef4444",
    textColor: "#ffffff",
  },
  beatSyncToleranceFramesAt30: 2,
};
