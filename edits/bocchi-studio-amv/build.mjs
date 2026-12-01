import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_EDIT = path.join(__dirname, "edit.json");

const FPS = 60;
const TOTAL_FRAMES = 733;

// Piecewise velocity flow (strictly interpolation: "none" across the entire project)
const VEL_FLOW = {
  mode: "velocity",
  curve: [
    { t: 0, speed: 1.45 },
    { t: 0.25, speed: 0.56 },
    { t: 0.75, speed: 0.62 },
    { t: 1.0, speed: 1.55 },
  ],
  interpolation: "none",
};

const VEL_PUNCH = {
  mode: "velocity",
  curve: [
    { t: 0, speed: 1.75 },
    { t: 0.28, speed: 0.68 },
    { t: 0.72, speed: 0.76 },
    { t: 1.0, speed: 1.8 },
  ],
  interpolation: "none",
};

const CONST_1X = {
  mode: "constant",
  rate: 1.0,
  interpolation: "none",
};

const CONST_BREATH = {
  mode: "constant",
  rate: 0.85,
  interpolation: "none",
};

// Curated clip bank verified at 0.5s / frame precision on contact sheets
const CLIP_BANK = {
  // === ACT 1 & ACT 4 BOOKENDS ===
  kessoku_shirt_hands: {
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 5.88,
    outSec: 6.9,
    focalX: 0.5,
    focalY: 0.52,
    scale: 1.18,
    retime: CONST_1X,
  },
  bocchi_eyes_closed: {
    // 10.97-11.01s verified closed-eyes frames before 11.05s snap-open
    // Zero shake/whip on shot_002 allows scale 1.04 for extra outer eye margin
    clipId: "clip_003",
    path: "assets/1/Bocchi the Rock! - S1E11 (11).mp4",
    inSec: 10.45,
    outSec: 11.02,
    focalX: 0.425,
    focalY: 0.47,
    scale: 1.04,
    retime: CONST_BREATH,
    holdLastFrame: true,
  },
  bocchi_eyes_open_snap: {
    clipId: "clip_003",
    path: "assets/1/Bocchi the Rock! - S1E11 (11).mp4",
    inSec: 11.35,
    outSec: 12.15,
    focalX: 0.425,
    focalY: 0.47,
    scale: 1.15,
    retime: VEL_PUNCH,
  },
  twilight_sky_wide: {
    // 1.50-3.35s uninterrupted twilight sky pan (cuts cleanly before 3.4s group cut)
    clipId: "clip_028",
    path: "assets/1/Bocchi the Rock! - S1E11 (34).mp4",
    inSec: 1.5,
    outSec: 3.35,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.18,
    retime: CONST_1X,
  },
  bocchi_calm_bookend: {
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 7.69,
    outSec: 8.85,
    focalX: 0.5,
    focalY: 0.45,
    scale: 1.18,
    retime: CONST_1X,
  },

  // === WIDE / BAND ESTABLISHING SHOTS (~25%) ===
  gym_stage_wide_a: {
    clipId: "clip_022",
    path: "assets/1/Bocchi the Rock! - S1E11 (29).mp4",
    inSec: 3.8,
    outSec: 6.2,
    focalX: 0.58,
    focalY: 0.38,
    scale: 1.16,
    retime: VEL_FLOW,
  },
  twilight_quartet_walk: {
    // Unused clip_028 4.50-8.50s: all 4 band members walking at twilight with pan across group
    clipId: "clip_028",
    path: "assets/1/Bocchi the Rock! - S1E11 (34).mp4",
    inSec: 4.5,
    outSec: 8.5,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.16,
    panX: [38, -38],
    retime: VEL_FLOW,
  },
  rehearsal_pan_lr: {
    // Pan across all 4 band members inside 9:16 overscan bounds
    clipId: "clip_025",
    path: "assets/1/Bocchi the Rock! - S1E11 (31).mp4",
    inSec: 1.5,
    outSec: 5.5,
    focalX: 0.5,
    focalY: 0.46,
    scale: 1.16,
    panX: [70, -70],
    retime: VEL_FLOW,
  },
  rehearsal_pan_rl: {
    clipId: "clip_025",
    path: "assets/1/Bocchi the Rock! - S1E11 (31).mp4",
    inSec: 6.0,
    outSec: 10.5,
    focalX: 0.5,
    focalY: 0.46,
    scale: 1.16,
    panX: [-65, 65],
    retime: VEL_FLOW,
  },

  // === MEDIUM PERFORMANCE & CHARACTER SHOTS (~55%) ===
  bocchi_sky_guitar_a: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 3.85,
    outSec: 5.55,
    focalX: 0.54,
    focalY: 0.36,
    scale: 1.16,
    retime: VEL_FLOW,
  },
  bocchi_sky_guitar_b: {
    // 4.45-5.88s keeps Bocchi's head/hairclip well below top edge with full sky clearance
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 4.45,
    outSec: 5.88,
    focalX: 0.54,
    focalY: 0.34,
    scale: 1.16,
    retime: VEL_FLOW,
  },
  kita_wind_smile: {
    clipId: "clip_014",
    path: "assets/1/Bocchi the Rock! - S1E11 (21).mp4",
    inSec: 5.25,
    outSec: 6.55,
    focalX: 0.61,
    focalY: 0.45,
    scale: 1.16,
    retime: VEL_FLOW,
  },
  kita_maid_smile: {
    // Clean chest-up Kita in school uniform (clip_013 19.95-21.85s) with generous headroom and both eyes centered
    clipId: "clip_013",
    path: "assets/1/Bocchi the Rock! - S1E11 (20).mp4",
    inSec: 19.95,
    outSec: 21.85,
    focalX: 0.44,
    focalY: 0.44,
    scale: 1.16,
    retime: VEL_PUNCH,
  },
  ryo_bass_backlight: {
    // Strictly < 2.85s to avoid Japanese caption overlay
    clipId: "clip_026",
    path: "assets/1/Bocchi the Rock! - S1E11 (32).mp4",
    inSec: 0.4,
    outSec: 2.7,
    focalX: 0.58,
    focalY: 0.38,
    scale: 1.16,
    retime: VEL_FLOW,
  },
  ryo_nijika_backstage_medium: {
    // clip_013 18.10-19.55s: Ryo & Nijika shoulder-to-shoulder backstage with generous headroom and zero gags
    clipId: "clip_013",
    path: "assets/1/Bocchi the Rock! - S1E11 (20).mp4",
    inSec: 18.1,
    outSec: 19.55,
    focalX: 0.42,
    focalY: 0.45,
    scale: 1.16,
    retime: VEL_PUNCH,
  },
  nijika_drums_ready: {
    // Clean Nijika drumkit medium shot strictly < 11.40s (before 12.0s gag glasses)
    clipId: "clip_024",
    path: "assets/1/Bocchi the Rock! - S1E11 (30).mp4",
    inSec: 8.2,
    outSec: 10.8,
    focalX: 0.72,
    focalY: 0.46,
    scale: 1.16,
    retime: VEL_PUNCH,
  },
  kita_stage_mic: {
    // Ends before 24.40s cut to Bocchi
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 22.7,
    outSec: 24.15,
    focalX: 0.635,
    focalY: 0.46,
    scale: 1.16,
    retime: VEL_PUNCH,
  },
  bocchi_pastel_chest_up: {
    // Clean solo Bocchi chest-up (11.20-11.75s) centered at 0.625 with full headroom and both eyes inside 9:16
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 11.2,
    outSec: 11.75,
    focalX: 0.625,
    focalY: 0.46,
    scale: 1.16,
    retime: VEL_FLOW,
  },
  bocchi_backstage_resolve: {
    // Unused clip_021 20.20-21.85s: Bocchi medium backstage with full head, hairpins, both eyes, and shoulders
    clipId: "clip_021",
    path: "assets/1/Bocchi the Rock! - S1E11 (28).mp4",
    inSec: 20.2,
    outSec: 21.85,
    focalX: 0.27,
    focalY: 0.45,
    scale: 1.16,
    retime: VEL_FLOW,
  },

  // === TIGHT CLOSE-UPS & INSTRUMENT DETAILS (~20%) ===
  lespaul_strum_detail: {
    clipId: "clip_024",
    path: "assets/1/Bocchi the Rock! - S1E11 (30).mp4",
    inSec: 3.8,
    outSec: 5.9,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.16,
    retime: VEL_PUNCH,
  },
  marshall_amp_detail: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 10.5,
    outSec: 12.8,
    focalX: 0.55,
    focalY: 0.5,
    scale: 1.16,
    retime: VEL_FLOW,
  },
};

// === COLOR GRADES (Crisp lineart + ink blacks + Deep Glow 2 + Halation) ===
const CC_ACT1 = {
  filmLook: "midnight-violet",
  sharpen: 0.48,
  unsharpRadius: 1.1,
  contrast: 1.12,
  saturation: 1.08,
  brightness: 0.98,
  shadowCrush: 0.62,
  blackCrushOffset: 0.085,
  glow: 0.44,
  glowQuality: "deep2",
  glowRadius: 13,
  glowThreshold: 0.74,
  halation: 0.35,
  vignette: 0.42,
  filmGrain: 0.05,
  letterbox: 0,
};

const CC_ACT2_BRIGHT = {
  filmLook: "fuji-velvia",
  sharpen: 0.52,
  unsharpRadius: 1.15,
  contrast: 1.14,
  saturation: 1.14,
  brightness: 1.0,
  shadowCrush: 0.65,
  blackCrushOffset: 0.085,
  glow: 0.5,
  glowQuality: "deep2",
  glowRadius: 14,
  glowThreshold: 0.74,
  halation: 0.35,
  vignette: 0.36,
  filmGrain: 0.05,
  letterbox: 0,
};

const CC_ACT2_DARK = {
  filmLook: "midnight-violet",
  sharpen: 0.52,
  unsharpRadius: 1.15,
  contrast: 1.16,
  saturation: 1.16,
  brightness: 0.98,
  shadowCrush: 0.68,
  blackCrushOffset: 0.095,
  glow: 0.52,
  glowQuality: "deep2",
  glowRadius: 14,
  glowThreshold: 0.74,
  halation: 0.35,
  vignette: 0.44,
  filmGrain: 0.05,
  letterbox: 0,
};

const CC_ACT3_CLIMAX = {
  filmLook: "fuji-velvia",
  sharpen: 0.55,
  unsharpRadius: 1.15,
  contrast: 1.16,
  saturation: 1.18,
  brightness: 1.0,
  shadowCrush: 0.7,
  blackCrushOffset: 0.1,
  glow: 0.56,
  glowQuality: "deep2",
  glowRadius: 15,
  glowThreshold: 0.73,
  halation: 0.35,
  vignette: 0.4,
  filmGrain: 0.05,
  letterbox: 0,
};

const CC_ACT4_TWILIGHT = {
  filmLook: "cinestill-800t",
  sharpen: 0.48,
  unsharpRadius: 1.1,
  contrast: 1.12,
  saturation: 1.12,
  brightness: 0.99,
  shadowCrush: 0.62,
  blackCrushOffset: 0.08,
  glow: 0.48,
  glowQuality: "deep2",
  glowRadius: 14,
  glowThreshold: 0.74,
  halation: 0.35,
  vignette: 0.42,
  filmGrain: 0.05,
  letterbox: 0,
};

const CC_ACT4_BOOKEND = {
  filmLook: "warm-anime-gold",
  sharpen: 0.48,
  unsharpRadius: 1.1,
  contrast: 1.12,
  saturation: 1.1,
  brightness: 1.0,
  shadowCrush: 0.62,
  blackCrushOffset: 0.08,
  glow: 0.46,
  glowQuality: "deep2",
  glowRadius: 14,
  glowThreshold: 0.75,
  halation: 0.35,
  diffusion: 0.22,
  vignette: 0.36,
  filmGrain: 0.05,
  letterbox: 0,
};

const shots = [];
const fxTrack = [];
let shotIdx = 1;
let fxIdx = 1;

const nextShotId = (tag) => `shot_${String(shotIdx++).padStart(3, "0")}_${tag}`;
const nextFxId = (tag) => `fx_${String(fxIdx++).padStart(3, "0")}_${tag}`;

function addShot(clipKey, startFrame, endFrame, opts = {}) {
  const src = CLIP_BANK[clipKey];
  if (!src) throw new Error(`Unknown clipKey: ${clipKey}`);
  shots.push({
    id: nextShotId(opts.tag ?? clipKey),
    clipId: src.clipId,
    startFrame,
    endFrame,
    source: { path: src.path, inSec: src.inSec, outSec: src.outSec },
    ...(src.holdLastFrame ? { holdLastFrame: true } : {}),
    retime: { ...src.retime },
    framing: {
      focalX: src.focalX,
      focalY: src.focalY,
      scale: opts.scale ?? src.scale,
      zoom: opts.zoom ?? [1.06, 1.0],
      ...(src.panX ? { panX: src.panX } : {}),
      ...(opts.rotateDeg ? { rotateDeg: opts.rotateDeg } : {}),
    },
    ...(opts.camera ? { camera: opts.camera } : {}),
    transitionIn: opts.transitionIn ?? { type: "hard-cut", durationFrames: 0 },
    gradeOverride: opts.gradeOverride,
  });
}

function addFx(type, startFrame, endFrame, params, tag = type) {
  fxTrack.push({
    id: nextFxId(tag),
    startFrame,
    endFrame,
    type,
    params,
  });
}

// === ACT 1: BACKSTAGE SHADOW & ACOUSTIC BREATH (f0-f79) ===
addShot("kessoku_shirt_hands", 0, 13, {
  tag: "act1_shirt_tension",
  zoom: [1.0, 1.12],
  transitionIn: { type: "hard-cut", durationFrames: 0 },
  gradeOverride: CC_ACT1,
});
addFx(
  "bloom-swell",
  0,
  7,
  { mode: "fade-from-black", color: "#000000", peakOpacity: 1 },
  "act1_fade_in",
);

addShot("bocchi_eyes_closed", 13, 79, {
  tag: "act1_closed_eyes_breath",
  zoom: [1.0, 1.06],
  transitionIn: { type: "hard-cut", durationFrames: 0 },
  gradeOverride: CC_ACT1,
});
addFx(
  "desat-pulse",
  13,
  20,
  { amount: 0.72, tint: "#93c5fd" },
  "act1_kick_desat",
);
addFx(
  "desat-pulse",
  52,
  62,
  { amount: 0.55, tint: "#cbd5e1" },
  "act1_trough_desat",
);

// === ACT 2: DROP IGNITION & DIRECTIONAL VELOCITY CHAIN (f79-f496) ===
// Subtle flicker during high-energy Acts 2-3 only
addFx(
  "flicker",
  79,
  610,
  { amplitude: 0.045, frequency: 1.0, bias: 0, seed: 2026 },
  "act23_flicker",
);

// f79 Drop Ignition: 0f hard cut + punch + shake + 1f impact + 1f flash
addShot("bocchi_eyes_open_snap", 79, 108, {
  tag: "act2_drop_eyes_snap",
  zoom: [1.04, 1.0],
  rotateDeg: [-1.0, 0.5],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 12, decayFrames: 14, axis: "xy" },
  },
  transitionIn: { type: "hard-cut", durationFrames: 0 },
  gradeOverride: CC_ACT2_BRIGHT,
});
addFx("impact-frame", 79, 80, { variant: "bw-high-contrast" }, "drop_impact");
addFx(
  "flash",
  80,
  81,
  { opacity: 0.7, color: "#ffffff" },
  "drop_flash",
);

addShot("bocchi_sky_guitar_a", 108, 125, {
  tag: "act2_guitar_sky",
  zoom: [1.0, 1.04],
  rotateDeg: [1.1, -0.6],
  camera: {
    punchOnStart: 0.08,
    motionBlurAmount: 0.75,
    shake: { intensity: 9, decayFrames: 10, axis: "xy" },
  },
  transitionIn: { type: "whip-right", durationFrames: 6 },
  gradeOverride: CC_ACT2_BRIGHT,
});

addShot("gym_stage_wide_a", 125, 155, {
  tag: "act2_gym_wide",
  zoom: [1.06, 1.0],
  rotateDeg: [-1.0, 0.6],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 10, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "zoom-out", durationFrames: 8 },
  gradeOverride: CC_ACT2_DARK,
});

addShot("lespaul_strum_detail", 155, 183, {
  tag: "act2_lespaul_strum",
  zoom: [1.0, 1.08],
  rotateDeg: [1.2, -0.7],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 10, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "zoom-in", durationFrames: 8 },
  gradeOverride: CC_ACT2_DARK,
});

addShot("kita_wind_smile", 183, 231, {
  tag: "act2_kita_wind",
  zoom: [1.04, 1.0],
  rotateDeg: [-1.1, 0.7],
  camera: {
    punchOnStart: 0.08,
    motionBlurAmount: 0.75,
    shake: { intensity: 9, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "whip-left", durationFrames: 9 },
  gradeOverride: CC_ACT2_BRIGHT,
});
addFx(
  "desat-pulse",
  193,
  201,
  { amount: 0.5, tint: "#f472b6" },
  "act2_kita_kick_accent",
);

addShot("ryo_bass_backlight", 231, 269, {
  tag: "act2_ryo_bass",
  zoom: [1.0, 1.06],
  rotateDeg: [1.0, -0.8],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 10, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "whip-up", durationFrames: 9 },
  gradeOverride: CC_ACT2_DARK,
});

addShot("rehearsal_pan_lr", 269, 297, {
  tag: "act2_band_pan_lr",
  zoom: [1.02, 1.02],
  camera: {
    punchOnStart: 0.08,
    motionBlurAmount: 0.75,
    shake: { intensity: 10, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "whip-right", durationFrames: 8 },
  gradeOverride: CC_ACT2_BRIGHT,
});

addShot("marshall_amp_detail", 297, 335, {
  tag: "act2_marshall_amp",
  zoom: [1.0, 1.08],
  rotateDeg: [-1.0, 0.5],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 9, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "zoom-in", durationFrames: 8 },
  gradeOverride: CC_ACT2_DARK,
});
addFx(
  "lens-flare",
  307,
  327,
  {
    x: 0.25,
    y: 0.38,
    endX: 0.8,
    endY: 0.52,
    color: "#38bdf8",
    secondaryColor: "#f472b6",
    intensity: 0.55,
    streakScale: 1.0,
    mode: "sweep",
  },
  "act2_amp_flare",
);

addShot("kita_stage_mic", 335, 360, {
  tag: "act2_kita_mic",
  zoom: [1.04, 1.0],
  rotateDeg: [1.1, -0.6],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 10, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "whip-left", durationFrames: 8 },
  gradeOverride: CC_ACT2_DARK,
});

addShot("bocchi_pastel_chest_up", 360, 383, {
  tag: "act2_bocchi_pastel_cu",
  zoom: [1.0, 1.04],
  rotateDeg: [-0.9, 0.5],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 10, decayFrames: 10, axis: "xy" },
  },
  transitionIn: { type: "zoom-in", durationFrames: 7 },
  gradeOverride: CC_ACT2_DARK,
});

addShot("bocchi_sky_guitar_b", 383, 421, {
  tag: "act2_guitar_tilt",
  zoom: [1.04, 1.0],
  rotateDeg: [1.2, -0.8],
  camera: {
    punchOnStart: 0.08,
    motionBlurAmount: 0.75,
    shake: { intensity: 9, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "zoom-out", durationFrames: 8 },
  gradeOverride: CC_ACT2_BRIGHT,
});

addShot("kita_maid_smile", 421, 458, {
  tag: "act2_kita_maid",
  zoom: [1.0, 1.04],
  rotateDeg: [-1.1, 0.6],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 10, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "whip-right", durationFrames: 8 },
  gradeOverride: CC_ACT2_BRIGHT,
});
addFx(
  "desat-pulse",
  437,
  445,
  { amount: 0.45, tint: "#e2e8f0" },
  "act2_maid_desat",
);

addShot("rehearsal_pan_rl", 458, 496, {
  tag: "act2_band_pan_rl",
  zoom: [1.02, 1.02],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.75,
    shake: { intensity: 10, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "whip-up", durationFrames: 9 },
  gradeOverride: CC_ACT2_BRIGHT,
});

// === ACT 3: HYBRID OPTICAL-SUBKICK CLIMAX (f496-f610) ===
// Fresh unused Act 3 shots; BeatCameraRig whips strictly on >=19f intervals;
// tight 7f sub-kicks (f503, f534/f541) hit with non-blurring time-slice + twitch (lightAmount 0.25).
addShot("ryo_nijika_backstage_medium", 496, 524, {
  tag: "act3_ryo_nijika_peak",
  zoom: [1.04, 1.0],
  rotateDeg: [-1.2, 0.7],
  camera: {
    punchOnStart: 0.1,
    motionBlurAmount: 0.65,
    shake: { intensity: 11, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "whip-left", durationFrames: 8 },
  gradeOverride: CC_ACT3_CLIMAX,
});
addFx(
  "flash",
  496,
  497,
  { opacity: 0.65, color: "#ffffff" },
  "act3_entry_flash",
);
addFx(
  "time-slice",
  503,
  507,
  {
    orientation: "horizontal",
    slices: 4,
    frameOffset: -4,
    spatialShiftPx: 14,
    phase: 0,
    tintColor: "#1C0830",
    tintOpacity: 0.24,
  },
  "act3_subkick_ts_503",
);
addFx(
  "twitch",
  503,
  509,
  {
    amount: 0.65,
    slidePx: 18,
    blurPx: 0,
    lightAmount: 0.25,
    rgbShiftPx: 6,
    colorTint: "#f472b6",
    decayFrames: 6,
    mode: "decay",
    seed: 503,
  },
  "act3_subkick_twitch_503",
);

addShot("twilight_quartet_walk", 524, 553, {
  tag: "act3_quartet_subkick",
  zoom: [1.0, 1.04],
  rotateDeg: [1.0, -0.6],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.65,
    shake: { intensity: 10, decayFrames: 10, axis: "xy" },
  },
  transitionIn: { type: "whip-right", durationFrames: 7 },
  gradeOverride: CC_ACT3_CLIMAX,
});
addFx(
  "time-slice",
  534,
  538,
  {
    orientation: "vertical",
    slices: 4,
    frameOffset: -4,
    spatialShiftPx: 16,
    phase: 1,
    tintColor: "#1C0830",
    tintOpacity: 0.25,
  },
  "act3_subkick_ts_534",
);
addFx(
  "twitch",
  534,
  540,
  {
    amount: 0.65,
    slidePx: 18,
    blurPx: 0,
    lightAmount: 0.25,
    rgbShiftPx: 6,
    colorTint: "#a855f7",
    decayFrames: 6,
    mode: "decay",
    seed: 534,
  },
  "act3_subkick_twitch_534",
);
addFx(
  "time-slice",
  541,
  545,
  {
    orientation: "horizontal",
    slices: 4,
    frameOffset: -4,
    spatialShiftPx: 14,
    phase: 0,
    tintColor: "#1C0830",
    tintOpacity: 0.22,
  },
  "act3_subkick_ts_541",
);
addFx(
  "twitch",
  541,
  546,
  {
    amount: 0.6,
    slidePx: 16,
    blurPx: 0,
    lightAmount: 0.25,
    rgbShiftPx: 5,
    colorTint: "#38bdf8",
    decayFrames: 5,
    mode: "decay",
    seed: 541,
  },
  "act3_subkick_twitch_541",
);

addShot("nijika_drums_ready", 553, 572, {
  tag: "act3_nijika_drums",
  zoom: [1.04, 1.0],
  rotateDeg: [-1.0, 0.5],
  camera: {
    punchOnStart: 0.09,
    motionBlurAmount: 0.6,
    shake: { intensity: 10, decayFrames: 9, axis: "xy" },
  },
  transitionIn: { type: "whip-up", durationFrames: 5 },
  gradeOverride: CC_ACT3_CLIMAX,
});

addShot("bocchi_backstage_resolve", 572, 610, {
  tag: "act3_backstage_resolve_climax",
  zoom: [1.0, 1.05],
  rotateDeg: [0.9, -0.5],
  camera: {
    punchOnStart: 0.1,
    motionBlurAmount: 0.55,
    shake: { intensity: 10, decayFrames: 12, axis: "xy" },
  },
  transitionIn: { type: "zoom-in", durationFrames: 6 },
  gradeOverride: CC_ACT3_CLIMAX,
});
addFx("impact-frame", 572, 573, { variant: "bw-high-contrast" }, "act3_climax_impact");
// Temporal RGB overdrive starts 3f after cut/impact so channels never bleed across shot boundary
addFx(
  "time-warp-rgb",
  575,
  610,
  { mode: "persistent", redOffset: 1, blueOffset: -1, prismPx: 1.5, prismYPx: 0.3 },
  "act3_climax_timewarp_rgb",
);

// === ACT 4: TWILIGHT EXHALE & BOOKEND (f610-f733) ===
addShot("twilight_sky_wide", 610, 686, {
  tag: "act4_twilight_sky",
  zoom: [1.06, 1.0],
  camera: {
    punchOnStart: 0.04,
  },
  transitionIn: { type: "zoom-out", durationFrames: 8 },
  gradeOverride: CC_ACT4_TWILIGHT,
});

addShot("bocchi_calm_bookend", 686, 733, {
  tag: "act4_calm_bookend",
  zoom: [1.0, 1.05],
  transitionIn: { type: "crossfade", durationFrames: 18 },
  gradeOverride: CC_ACT4_BOOKEND,
});

const timeline = {
  meta: {
    slug: "bocchi-studio-amv",
    title: "Backstage Shadow to Beat-Locked Overdrive",
    style: "ae-flow-overdrive",
    aspect: "9:16",
    width: 1080,
    height: 1920,
    fps: FPS,
    durationFrames: TOTAL_FRAMES,
    seed: 2026,
  },
  audio: {
    src: "prepared/bocchi-studio-amv.mp3",
    volume: 0.94,
    fadeInFrames: 2,
    fadeOutFrames: 18,
    sfx: [],
  },
  shots,
  fxTrack,
  textTrack: [],
};

mkdirSync(path.dirname(OUT_EDIT), { recursive: true });
writeFileSync(OUT_EDIT, `${JSON.stringify(timeline, null, 2)}\n`, "utf8");
console.log(
  `Wrote ${OUT_EDIT} (${shots.length} shots, ${fxTrack.length} FX events, ${TOTAL_FRAMES}f @ ${FPS}fps)`,
);
