import type { StylePackConfig } from "../engine/types.ts";

export const VELOCITY_FLOW_STYLE: StylePackConfig = {
  id: "velocity-flow",
  name: "Velocity Flow",
  defaultFps: 60,
  shotDurationSec: {
    buildup: [0.7, 1.2],
    drop: [0.4, 0.8],
  },
  defaultRetime: {
    mode: "velocity",
    curve: [
      { t: 0, speed: 1.6 },
      { t: 0.35, speed: 0.45 },
      { t: 0.75, speed: 0.5 },
      { t: 1, speed: 1.8 },
    ],
    interpolation: "none",
  },
  transitions: [
    { type: "whip-left", durationAt30: 7 },
    { type: "whip-right", durationAt30: 7 },
    { type: "whip-up", durationAt30: 8 },
    { type: "zoom-in", durationAt30: 6 },
    { type: "zoom-out", durationAt30: 8 },
  ],
  camera: {
    punchOnStart: 0.06,
    shakeIntensity: 6,
    shakeDecayAt30: 8,
  },
  grade: {
    contrast: 1.12,
    saturation: 1.18,
    brightness: 1.02,
    vignette: 0.35,
    filmGrain: 0.08,
    letterbox: 0,
  },
  fx: {
    impactFrameEnabled: false,
    impactFramesAt30: 0,
    impactVariant: "bw-high-contrast",
    rgbSplitOnKick: false,
    flashOnDrop: true,
    vignettePulse: true,
  },
  text: {
    defaultRoles: ["title", "jp-accent", "punch"],
    defaultEntrance: "pop-beat",
    defaultExit: "blur-out",
    accentColor: "#38bdf8",
    textColor: "#f8fafc",
  },
  beatSyncToleranceFramesAt30: 2,
};
