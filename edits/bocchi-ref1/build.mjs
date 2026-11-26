import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_EDIT = path.join(__dirname, "edit.json");

const FPS = 30;
const TOTAL_FRAMES = 590;

// Elastic Twixtor-style velocity curves (fast whip-in -> crisp hold -> fast whip-out)
const VEL_FLOW = {
  mode: "velocity",
  curve: [
    { t: 0, speed: 1.85 },
    { t: 0.28, speed: 0.78 },
    { t: 0.72, speed: 0.88 },
    { t: 1.0, speed: 2.0 },
  ],
  interpolation: "none",
};

const VEL_PUNCH = {
  mode: "velocity",
  curve: [
    { t: 0, speed: 2.2 },
    { t: 0.35, speed: 0.9 },
    { t: 0.75, speed: 1.1 },
    { t: 1.0, speed: 2.2 },
  ],
  interpolation: "none",
};

// 100% SOLO BOCCHI + ATMOSPHERIC ROCK/STAGE WIDE SHOTS (ZERO Kita, Ryo, or Nijika!)
// Healthy breathing-room framing (scale 1.18-1.36): face + shoulders + hands/guitar/maid dress + backdrop!
const CLIP_BANK = {
  // === WIDE / ATMOSPHERIC SOLO-BOCCHI & STAGE (Zero other characters!) ===
  stage_banner_wide: {
    clipId: "clip_022",
    path: "assets/1/Bocchi the Rock! - S1E11 (29).mp4",
    inSec: 0.2,
    outSec: 2.1,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.18,
    retime: VEL_FLOW,
  },
  night_sky_wide: {
    clipId: "clip_028",
    path: "assets/1/Bocchi the Rock! - S1E11 (34).mp4",
    inSec: 0.3,
    outSec: 2.8,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.18,
    retime: VEL_FLOW,
  },
  bocchi_room_wide: {
    // #35 2.50..4.30s: Wide atmospheric room shot of solo Bocchi kneeling
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 2.5,
    outSec: 4.3,
    focalX: 0.38,
    focalY: 0.54,
    scale: 1.18,
    retime: VEL_FLOW,
  },
  bocchi_sky_wide: {
    // #19 5.98..6.32s: Solo Bocchi popping up smiling against radiant white/blue sky
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 5.98,
    outSec: 6.32,
    focalX: 0.52,
    focalY: 0.66,
    scale: 1.28,
    retime: { mode: "constant", rate: 0.5, interpolation: "minterpolate" },
  },
  marshall_amp_wide: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 10.35,
    outSec: 12.85,
    focalX: 0.54,
    focalY: 0.5,
    scale: 1.18,
    retime: VEL_FLOW,
  },

  // === MEDIUM WAIST-UP / CHEST-UP SOLO BOCCHI (Face + shoulders + arms/guitar/dress + background!) ===
  bocchi_guitar_waist: {
    // #19 3.90..5.85s: Waist-up solo Bocchi playing black electric guitar against blue sky
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 3.9,
    outSec: 5.85,
    focalX: 0.54,
    focalY: 0.4,
    scale: 1.2,
    retime: VEL_PUNCH,
  },
  bocchi_guitar_mid: {
    // #19 4.55..5.90s: Second energetic angle of solo Bocchi playing guitar under sky
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 4.55,
    outSec: 5.9,
    focalX: 0.54,
    focalY: 0.36,
    scale: 1.24,
    retime: VEL_FLOW,
  },
  bocchi_maid_sparkle_a: {
    // #17 5.20..7.60s: Chest-up solo maid Bocchi with shoulders, bow & golden bokeh (chibis outside 1:1 edge)
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 5.2,
    outSec: 7.6,
    focalX: 0.5,
    focalY: 0.42,
    scale: 1.32,
    retime: VEL_FLOW,
  },
  bocchi_maid_sparkle_b: {
    // #17 8.40..10.80s: Second chest-up solo maid Bocchi pose on golden bokeh
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 8.4,
    outSec: 10.8,
    focalX: 0.5,
    focalY: 0.42,
    scale: 1.32,
    retime: VEL_FLOW,
  },
  bocchi_dark_aura_a: {
    // #20 1.65..4.20s: Waist-up solo maid Bocchi making heart hands with dark dripping aura
    clipId: "clip_013",
    path: "assets/1/Bocchi the Rock! - S1E11 (20).mp4",
    inSec: 1.65,
    outSec: 4.2,
    focalX: 0.5,
    focalY: 0.42,
    scale: 1.2,
    retime: VEL_FLOW,
  },
  bocchi_dark_aura_b: {
    // #20 5.40..8.60s: Waist-up solo maid Bocchi wide-eyed heart pose on dark dripping aura
    clipId: "clip_013",
    path: "assets/1/Bocchi the Rock! - S1E11 (20).mp4",
    inSec: 5.4,
    outSec: 8.6,
    focalX: 0.5,
    focalY: 0.42,
    scale: 1.2,
    retime: VEL_FLOW,
  },
  bocchi_crimson_stare: {
    // #10 12.20..14.10s: Dark crimson-lit solo maid Bocchi chest-up (Ryo cropped out left)
    clipId: "clip_002",
    path: "assets/1/Bocchi the Rock! - S1E11 (10).mp4",
    inSec: 12.2,
    outSec: 14.1,
    focalX: 0.72,
    focalY: 0.44,
    scale: 1.38,
    retime: VEL_FLOW,
  },
  bocchi_crimson_peace: {
    // #10 14.35..16.50s: Dark crimson-lit solo maid Bocchi animated peace-sign chest-up
    clipId: "clip_002",
    path: "assets/1/Bocchi the Rock! - S1E11 (10).mp4",
    inSec: 14.35,
    outSec: 16.5,
    focalX: 0.75,
    focalY: 0.44,
    scale: 1.38,
    retime: VEL_PUNCH,
  },
  bocchi_shadow_maid_bust: {
    // #27 10.45..11.00s: High-contrast shadowed solo maid Bocchi chest-up
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 10.45,
    outSec: 11.0,
    focalX: 0.58,
    focalY: 0.46,
    scale: 1.22,
    retime: { mode: "constant", rate: 0.52, interpolation: "minterpolate" },
  },
  bocchi_pastel_bust: {
    // #27 11.05..11.82s: Colored-pencil chest-up solo Bocchi portrait
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 11.05,
    outSec: 11.82,
    focalX: 0.58,
    focalY: 0.46,
    scale: 1.2,
    retime: { mode: "constant", rate: 0.8, interpolation: "none" },
  },
  bocchi_bw_sketch_bust: {
    // #27 11.88..12.42s: Glowing B&W ink sketch chest-up solo Bocchi
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 11.88,
    outSec: 12.42,
    focalX: 0.6,
    focalY: 0.46,
    scale: 1.2,
    retime: { mode: "constant", rate: 0.65, interpolation: "minterpolate" },
  },
  bocchi_finale_bust: {
    // #35 7.15..8.90s: Warm radiant chest-up smiling solo Bocchi
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 7.15,
    outSec: 8.9,
    focalX: 0.5,
    focalY: 0.46,
    scale: 1.18,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },

  // === SOLO BOCCHI ACTION DETAILS & SELECTIVE TIGHT EYE CONTRAST ===
  bocchi_lespaul_strum: {
    clipId: "clip_024",
    path: "assets/1/Bocchi the Rock! - S1E11 (30).mp4",
    inSec: 4.35,
    outSec: 6.2,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.18,
    retime: VEL_PUNCH,
  },
  bocchi_heart_hands: {
    clipId: "clip_013",
    path: "assets/1/Bocchi the Rock! - S1E11 (20).mp4",
    inSec: 0.05,
    outSec: 1.25,
    focalX: 0.5,
    focalY: 0.5,
    scale: 1.18,
    retime: VEL_FLOW,
  },
  bocchi_kessoku_tshirt: {
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 4.5,
    outSec: 6.4,
    focalX: 0.5,
    focalY: 0.5,
    scale: 1.18,
    retime: VEL_FLOW,
  },
  bocchi_eyes_open_cu: {
    clipId: "clip_003",
    path: "assets/1/Bocchi the Rock! - S1E11 (11).mp4",
    inSec: 10.24,
    outSec: 12.1,
    focalX: 0.42,
    focalY: 0.48,
    scale: 1.32,
    retime: VEL_FLOW,
  },
  bocchi_stage_eyes_cu: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 25.0,
    outSec: 27.4,
    focalX: 0.46,
    focalY: 0.48,
    scale: 1.22,
    retime: VEL_FLOW,
  },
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
    ...(opts.gap ? { gap: opts.gap } : {}),
    retime: { ...src.retime },
    framing: {
      focalX: src.focalX,
      focalY: src.focalY,
      scale: opts.scale ?? src.scale,
      zoom: opts.zoom ?? [1.08, 1.0],
      ...(opts.rotateDeg ? { rotateDeg: opts.rotateDeg } : {}),
    },
    ...(opts.camera ? { camera: opts.camera } : {}),
    transitionIn: opts.transitionIn ?? { type: "hard-cut", durationFrames: 0 },
    ...(opts.gradeOverride ? { gradeOverride: opts.gradeOverride } : {}),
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

// === CLEAN AIRY + GLOSSY ANIME CC ===
const INTRO_CC = {
  sharpen: 0.5,
  unsharpRadius: 1.15,
  contrast: 1.28,
  saturation: 1.38,
  brightness: 0.98,
  shadowCrush: 0.36,
  blackCrushOffset: 0.06,
  glow: 0.46,
  glowRadius: 14,
  glowThreshold: 0.75,
  vignette: 0.36,
  tintColor: "#5a14e8",
  tintOpacity: 0.05,
  highlightTintColor: "#ff66cc",
  highlightTintOpacity: 0.03,
};

const CYCLE_CC = {
  1: {
    sharpen: 0.5,
    unsharpRadius: 1.15,
    contrast: 1.3,
    saturation: 1.4,
    brightness: 0.98,
    shadowCrush: 0.38,
    blackCrushOffset: 0.065,
    glow: 0.46,
    glowRadius: 13,
    glowThreshold: 0.76,
    vignette: 0.34,
    tintColor: "#5d18e8",
    tintOpacity: 0.05,
    highlightTintColor: "#ff5ec7",
    highlightTintOpacity: 0.03,
  },
  2: {
    sharpen: 0.52,
    unsharpRadius: 1.15,
    contrast: 1.34,
    saturation: 1.45,
    brightness: 0.98,
    shadowCrush: 0.42,
    blackCrushOffset: 0.075,
    glow: 0.52,
    glowRadius: 14,
    glowThreshold: 0.75,
    vignette: 0.38,
    tintColor: "#6e1aff",
    tintOpacity: 0.06,
    highlightTintColor: "#ff5ec7",
    highlightTintOpacity: 0.04,
  },
  3: {
    sharpen: 0.56,
    unsharpRadius: 1.2,
    contrast: 1.4,
    saturation: 1.52,
    brightness: 0.97,
    shadowCrush: 0.48,
    blackCrushOffset: 0.085,
    glow: 0.58,
    glowRadius: 15,
    glowThreshold: 0.74,
    vignette: 0.42,
    tintColor: "#5a0ee0",
    tintOpacity: 0.07,
    highlightTintColor: "#ff40b4",
    highlightTintOpacity: 0.05,
  },
  4: {
    sharpen: 0.6,
    unsharpRadius: 1.2,
    contrast: 1.44,
    saturation: 1.58,
    brightness: 0.97,
    shadowCrush: 0.52,
    blackCrushOffset: 0.095,
    glow: 0.64,
    glowRadius: 16,
    glowThreshold: 0.73,
    vignette: 0.46,
    tintColor: "#7500e6",
    tintOpacity: 0.08,
    highlightTintColor: "#ff33ad",
    highlightTintOpacity: 0.05,
  },
};

// === MASTER CONTINUOUS LAYER (references/1.aep L2: S_Flicker across 0.00s..17.63s) ===
addFx(
  "flicker",
  0,
  529,
  { amplitude: 0.055, frequency: 1.0, bias: 0, seed: 1999 },
  "master_flicker",
);

// === INTRO (f=0..57): Wide festival stage banner -> Waist-up solo Bocchi playing guitar against blue sky ===
addShot("stage_banner_wide", 0, 28, {
  tag: "intro1_stage_banner",
  zoom: [1.0, 1.14],
  rotateDeg: [-1.2, 0.8],
  transitionIn: { type: "hard-cut", durationFrames: 0 },
  gradeOverride: { ...INTRO_CC, contrast: 1.38, vignette: 0.48 },
});
addFx("bloom-swell", 0, 9, { mode: "fade-from-black", color: "#000000", peakOpacity: 1 }, "intro_fadein");
addFx("bloom-swell", 18, 29, { mode: "swell", color: "#ffffff", peakOpacity: 0.68, brightnessBoost: 0.5 }, "intro_bloom_swell");

addShot("bocchi_guitar_waist", 28, 57, {
  tag: "intro2_guitar_waist",
  zoom: [1.1, 1.0],
  rotateDeg: [1.5, -1.0],
  camera: { punchOnStart: 0.11 },
  transitionIn: { type: "zoom-in", durationFrames: 5 },
  gradeOverride: INTRO_CC,
});
addFx("bloom-swell", 28, 33, { mode: "peak-decay", color: "#ffffff", peakOpacity: 0.46, brightnessBoost: 0.3 }, "intro2_bloom_settle");

// === 4 ESCALATING CYCLES (f=57..529, 118f each) — 100% SOLO BOCCHI WITH BREATHING-ROOM WIDE <-> MEDIUM <-> CU ===
const CYCLE_BASES = [57, 175, 293, 411];
const SLOTS_LAYOUT = [
  { key: "S01", offset: 0, len: 16, zoom: [1.09, 1.0], rot: [-1.8, 0.8], punch: 0.11, shake: 9 },
  { key: "S02", offset: 16, len: 22, zoom: [1.0, 1.12], rot: [1.2, -1.2], punch: 0.08, shake: 5, dark: true },
  { key: "S03", offset: 38, len: 7, zoom: [1.08, 1.0], rot: [-1.2, 0.6], punch: 0.1, shake: 5, mono: true },
  { key: "S04", offset: 45, len: 15, zoom: [1.09, 1.0], rot: [1.8, -0.9], punch: 0.11, shake: 10 },
  { key: "S05", offset: 60, len: 15, zoom: [1.0, 1.1], rot: [-1.5, 0.8], punch: 0.1, shake: 8 },
  { key: "S06", offset: 75, len: 11, zoom: [1.08, 1.0], rot: [1.4, -0.8], punch: 0.1, shake: 7 },
  { key: "S07", offset: 86, len: 10, zoom: [1.09, 1.0], rot: [-1.6, 0.9], punch: 0.11, shake: 9 },
  { key: "S08", offset: 96, len: 8, zoom: [1.0, 1.1], rot: [1.4, -1.0], punch: 0.1, shake: 9, burst: true },
  { key: "S09", offset: 104, len: 6, zoom: [1.08, 1.0], rot: [-1.4, 0.8], punch: 0.11, shake: 10, burst: true },
  { key: "S10", offset: 110, len: 4, zoom: [1.08, 1.0], rot: [1.4, -0.7], punch: 0.12, shake: 10, burst: true },
  { key: "S11", offset: 114, len: 4, zoom: [1.1, 1.0], rot: [-1.6, 0.7], punch: 0.12, shake: 11, burst: true },
];

// 100% SOLO BOCCHI — Alternating Wide/Atmosphere <-> Waist-Up/Chest-Up Medium <-> Selective Eye CU
const CYCLE_SCENES = [
  // Cycle 1: Maid sparkle waist -> Crimson stare -> B&W bust -> Guitar waist -> Dark aura waist -> Heart hands -> Tight eyes -> Wide sky -> Maid sparkle B -> Les Paul strum -> Guitar mid
  {
    S01: "bocchi_maid_sparkle_a",
    S02: "bocchi_crimson_stare",
    S03: "bocchi_bw_sketch_bust",
    S04: "bocchi_guitar_waist",
    S05: "bocchi_dark_aura_a",
    S06: "bocchi_heart_hands",
    S07: "bocchi_eyes_open_cu",
    S08: "night_sky_wide",
    S09: "bocchi_maid_sparkle_b",
    S10: "bocchi_lespaul_strum",
    S11: "bocchi_guitar_mid",
  },
  // Cycle 2 (Smooth BlurMoCurves Flow): Guitar waist -> Shadow maid bust -> B&W stage eyes -> Room wide -> Pastel bust -> Marshall amp -> Crimson peace -> Dark aura B -> Les Paul strum -> Stage eyes -> Sky smile wide
  {
    S01: "bocchi_guitar_waist",
    S02: "bocchi_shadow_maid_bust",
    S03: "bocchi_stage_eyes_cu",
    S04: "bocchi_room_wide",
    S05: "bocchi_pastel_bust",
    S06: "marshall_amp_wide",
    S07: "bocchi_crimson_peace",
    S08: "bocchi_dark_aura_b",
    S09: "bocchi_lespaul_strum",
    S10: "bocchi_eyes_open_cu",
    S11: "bocchi_sky_wide",
  },
  // Cycle 3 (S_TimeWarpRGB ON + Purple TimeSlice): Guitar mid -> Crimson peace -> B&W bust -> Maid sparkle B -> Dark aura B -> Kessoku T-shirt -> Tight eyes -> Night sky wide -> Guitar waist -> Heart hands -> Maid sparkle A
  {
    S01: "bocchi_guitar_mid",
    S02: "bocchi_crimson_peace",
    S03: "bocchi_bw_sketch_bust",
    S04: "bocchi_maid_sparkle_b",
    S05: "bocchi_dark_aura_b",
    S06: "bocchi_kessoku_tshirt",
    S07: "bocchi_eyes_open_cu",
    S08: "night_sky_wide",
    S09: "bocchi_guitar_waist",
    S10: "bocchi_heart_hands",
    S11: "bocchi_maid_sparkle_a",
  },
  // Cycle 4 (Max S_TimeWarpRGB Climax -> Finale): Guitar waist -> Crimson stare -> B&W stage eyes -> Dark aura A -> Room wide -> Kessoku T-shirt -> Sky smile wide -> Tight eyes -> Les Paul strum -> Maid sparkle B -> Smiling Bocchi bust finale
  {
    S01: "bocchi_guitar_waist",
    S02: "bocchi_crimson_stare",
    S03: "bocchi_stage_eyes_cu",
    S04: "bocchi_dark_aura_a",
    S05: "bocchi_room_wide",
    S06: "bocchi_kessoku_tshirt",
    S07: "bocchi_sky_wide",
    S08: "bocchi_eyes_open_cu",
    S09: "bocchi_lespaul_strum",
    S10: "bocchi_maid_sparkle_b",
    S11: "bocchi_finale_bust",
  },
];

for (let c = 0; c < 4; c++) {
  const cycleNum = c + 1;
  const base = CYCLE_BASES[c];
  const isSliceCycle = cycleNum === 1 || cycleNum === 3;
  const isChromaCycle = cycleNum === 3 || cycleNum === 4;
  const shutterColor = cycleNum === 1 ? "#000000" : "#1C0830";
  const cycleGrade = CYCLE_CC[cycleNum];
  const sceneMap = CYCLE_SCENES[c];

  if (cycleNum === 3) {
    addFx(
      "time-warp-rgb",
      base,
      base + 118,
      { mode: "persistent", redOffset: 1, blueOffset: -1, prismPx: 1.5, prismYPx: 0.4 },
      "c3_timewarp_rgb",
    );
  } else if (cycleNum === 4) {
    addFx(
      "time-warp-rgb",
      base,
      529,
      { mode: "persistent", redOffset: 2, blueOffset: -2, prismPx: 2.2, prismYPx: 0.6 },
      "c4_timewarp_rgb",
    );
  }

  for (let s = 0; s < SLOTS_LAYOUT.length; s++) {
    const slot = SLOTS_LAYOUT[s];
    const clipKey = sceneMap[slot.key];
    const startFrame = base + slot.offset;
    const rawEnd = startFrame + slot.len;
    const endFrame = cycleNum === 4 && s === SLOTS_LAYOUT.length - 1 ? 530 : rawEnd;

    let transitionIn;
    if (slot.len <= 4) {
      transitionIn = { type: s % 2 === 0 ? "whip-left" : "whip-right", durationFrames: 2 };
    } else if (slot.len <= 6) {
      transitionIn = { type: s % 2 === 0 ? "zoom-in" : "whip-right", durationFrames: 3 };
    } else if (s === 0) {
      transitionIn = { type: "whip-left", durationFrames: 5 };
    } else if (slot.key === "S03") {
      transitionIn = { type: "zoom-in", durationFrames: 4 };
    } else if (slot.key === "S07") {
      transitionIn = { type: "zoom-out", durationFrames: 4 };
    } else if (!isSliceCycle) {
      const flowMoves = ["whip-left", "whip-right", "zoom-in", "whip-up"];
      transitionIn = { type: flowMoves[(s + c) % flowMoves.length], durationFrames: 5 };
    } else {
      const crispMoves = ["whip-left", "whip-right", "zoom-in"];
      transitionIn = { type: crispMoves[(s + c) % crispMoves.length], durationFrames: 4 };
    }

    const gradeOverride = slot.mono
      ? {
          ...cycleGrade,
          sharpen: 0.68,
          grayscale: 1,
          contrast: 2.0,
          brightness: clipKey === "bocchi_bw_sketch_bust" ? 0.86 : 1.0,
          saturation: 0,
          shadowCrush: 0.6,
          blackCrushOffset: 0.12,
          glow: 0.5,
          glowThreshold: 0.78,
          glowRadius: 14,
          vignette: 0.62,
          tintOpacity: 0,
          highlightTintOpacity: 0,
        }
      : slot.dark
        ? {
            ...cycleGrade,
            contrast: 1.5,
            saturation: 1.52,
            brightness: 0.9,
            shadowCrush: 0.58,
            blackCrushOffset: 0.11,
            glow: 0.54,
            glowThreshold: 0.74,
            vignette: 0.56,
            tintColor: clipKey.startsWith("bocchi_crimson") ? "#b80036" : "#3a0fd6",
            tintOpacity: 0.1,
            highlightTintOpacity: 0.03,
          }
        : cycleGrade;

    const shakeIntensity = isChromaCycle
      ? Math.round(slot.shake * 1.15)
      : slot.shake;

    addShot(clipKey, startFrame, endFrame, {
      tag: `c${cycleNum}_${slot.key}_${clipKey}`,
      zoom: slot.zoom,
      rotateDeg: slot.rot,
      camera: {
        punchOnStart: slot.punch,
        ...(shakeIntensity > 0
          ? { shake: { intensity: shakeIntensity, decayFrames: Math.min(6, slot.len), axis: "xy" } }
          : {}),
      },
      transitionIn,
      gradeOverride,
      ...(cycleNum === 4 && s === SLOTS_LAYOUT.length - 1 ? { gap: "black" } : {}),
    });
  }

  addFx(
    "bloom-swell",
    base + 37,
    base + 40,
    { mode: "peak-decay", color: "#ffffff", peakOpacity: 0.38, brightnessBoost: 0.3 },
    `c${cycleNum}_s03_peak`,
  );

  if (isSliceCycle) {
    const sliceTintOpacity = cycleNum === 1 ? 0.24 : 0.36;
    addFx("shutter-wipe", base + 14, base + 15, { mode: "full", color: shutterColor }, `c${cycleNum}_sh_s01_a`);
    addFx("shutter-wipe", base + 16, base + 17, { mode: "full", color: shutterColor }, `c${cycleNum}_sh_s01_b`);

    addFx(
      "shutter-wipe",
      base + 44,
      base + 45,
      { mode: "bottom", color: shutterColor, coverage: 0.52 },
      `c${cycleNum}_sh_s04`,
    );
    addFx(
      "time-slice",
      base + 74,
      base + 76,
      { orientation: "vertical", slices: 2, frameOffset: -3, spatialShiftPx: 18, phase: 1, tintColor: shutterColor, tintOpacity: sliceTintOpacity },
      `c${cycleNum}_ts_s06`,
    );
    addFx(
      "time-slice",
      base + 96,
      base + 98,
      { orientation: "horizontal", slices: 4, frameOffset: -3, spatialShiftPx: 16, phase: 0, tintColor: shutterColor, tintOpacity: sliceTintOpacity },
      `c${cycleNum}_ts_s08`,
    );
    addFx(
      "shutter-wipe",
      base + 103,
      base + 104,
      { mode: "top", color: shutterColor, coverage: 0.52 },
      `c${cycleNum}_sh_s09`,
    );
    addFx(
      "time-slice",
      base + 110,
      base + 112,
      { orientation: "horizontal", slices: 2, frameOffset: -2, spatialShiftPx: 18, phase: 1, tintColor: shutterColor, tintOpacity: sliceTintOpacity },
      `c${cycleNum}_ts_s10`,
    );
    addFx(
      "time-slice",
      base + 114,
      base + 116,
      { orientation: "vertical", slices: 4, frameOffset: -2, spatialShiftPx: 18, phase: 1, tintColor: shutterColor, tintOpacity: sliceTintOpacity },
      `c${cycleNum}_ts_s11`,
    );
  }

  if (cycleNum === 2) {
    addFx(
      "time-warp-rgb",
      base + 113,
      base + 118,
      { mode: "persistent", redOffset: 1, blueOffset: -1, prismPx: 1.2, prismYPx: 0.3 },
      "c2_to_c3_timewarp_ramp",
    );
  }
}

addFx("impact-frame", 529, 530, { variant: "bw-high-contrast" }, "finale_hit");

const timeline = {
  meta: {
    slug: "bocchi-ref1",
    title: "Solo Bocchi Breathing-Room Edit (1.aep Parity)",
    style: "velocity-flow",
    aspect: "1:1",
    width: 1080,
    height: 1080,
    fps: FPS,
    durationFrames: TOTAL_FRAMES,
    seed: 1999,
  },
  audio: {
    src: "prepared/bocchi-ref1.mp3",
    volume: 0.94,
    fadeInFrames: 4,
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
  `Wrote ${OUT_EDIT} (${shots.length} 100%-solo-Bocchi breathing-room shots, ${fxTrack.length} FX events, ${TOTAL_FRAMES}f @ ${FPS}fps)`,
);
