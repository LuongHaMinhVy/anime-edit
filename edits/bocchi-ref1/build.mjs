import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_EDIT = path.join(__dirname, "edit.json");

const FPS = 30;
const TOTAL_FRAMES = 590;

// 24 distinct dynamic solo-Bocchi + rock/stage/maid-action clips across 12 source files
// Zero duplicate static talking headshots; rich shot-size contrast (hands -> eyes -> medium -> wide stage/sky)
const CLIP_BANK = {
  // === STAGE / ROCK / INSTRUMENTS ===
  stage_doors: {
    clipId: "clip_021",
    path: "assets/1/Bocchi the Rock! - S1E11 (28).mp4",
    inSec: 1.45,
    outSec: 2.85,
    focalX: 0.5,
    focalY: 0.52,
    scale: 1.26,
    retime: { mode: "constant", rate: 0.8, interpolation: "none" },
  },
  stage_wide: {
    clipId: "clip_021",
    path: "assets/1/Bocchi the Rock! - S1E11 (28).mp4",
    inSec: 3.6,
    outSec: 5.4,
    focalX: 0.5,
    focalY: 0.36,
    scale: 1.38,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  stage_banner: {
    clipId: "clip_022",
    path: "assets/1/Bocchi the Rock! - S1E11 (29).mp4",
    inSec: 0.2,
    outSec: 1.9,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.18,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  guitar_boot_sweep: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 0.4,
    outSec: 1.8,
    focalX: 0.5,
    focalY: 0.5,
    scale: 1.18,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  guitar_tilt_up: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 1.35,
    outSec: 3.35,
    focalX: 0.52,
    focalY: 0.46,
    scale: 1.2,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  guitar_shred_a: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 2.8,
    outSec: 4.5,
    focalX: 0.55,
    focalY: 0.36,
    scale: 1.32,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  guitar_shred_b: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 4.1,
    outSec: 5.7,
    focalX: 0.56,
    focalY: 0.34,
    scale: 1.36,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  guitar_sky_burst: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 5.45,
    outSec: 6.3,
    focalX: 0.54,
    focalY: 0.58,
    scale: 1.24,
    retime: { mode: "constant", rate: 0.85, interpolation: "none" },
  },
  lespaul_swing: {
    clipId: "clip_024",
    path: "assets/1/Bocchi the Rock! - S1E11 (30).mp4",
    inSec: 2.55,
    outSec: 3.95,
    focalX: 0.5,
    focalY: 0.46,
    scale: 1.18,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  lespaul_strum_a: {
    clipId: "clip_024",
    path: "assets/1/Bocchi the Rock! - S1E11 (30).mp4",
    inSec: 4.25,
    outSec: 5.95,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.2,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  lespaul_strum_b: {
    clipId: "clip_024",
    path: "assets/1/Bocchi the Rock! - S1E11 (30).mp4",
    inSec: 4.85,
    outSec: 6.35,
    focalX: 0.48,
    focalY: 0.5,
    scale: 1.24,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  drumsticks_hit_a: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 6.95,
    outSec: 8.6,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.18,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  drumsticks_hit_b: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 8.2,
    outSec: 9.75,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.2,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  marshall_amp: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 10.35,
    outSec: 12.85,
    focalX: 0.54,
    focalY: 0.5,
    scale: 1.2,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  stage_eyes_blink: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 26.25,
    outSec: 27.5,
    focalX: 0.44,
    focalY: 0.48,
    scale: 1.26,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  stage_eyes_glow: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 24.85,
    outSec: 26.2,
    focalX: 0.44,
    focalY: 0.48,
    scale: 1.28,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  night_sky: {
    clipId: "clip_028",
    path: "assets/1/Bocchi the Rock! - S1E11 (34).mp4",
    inSec: 0.35,
    outSec: 2.55,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.18,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  kessoku_tshirt: {
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 4.45,
    outSec: 6.5,
    focalX: 0.5,
    focalY: 0.5,
    scale: 1.2,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  finale_smile: {
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 7.35,
    outSec: 8.85,
    focalX: 0.52,
    focalY: 0.46,
    scale: 1.28,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },

  // === MAID ACTION / HANDS / DARK AURA / MONO ===
  maid_tilt_lower: {
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 0.6,
    outSec: 2.4,
    focalX: 0.5,
    focalY: 0.48,
    scale: 1.52,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  maid_tilt_mid: {
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 1.8,
    outSec: 3.6,
    focalX: 0.5,
    focalY: 0.44,
    scale: 1.52,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  maid_tilt_face: {
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 3.85,
    outSec: 5.45,
    focalX: 0.5,
    focalY: 0.4,
    scale: 1.52,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  heart_hands_cu: {
    clipId: "clip_013",
    path: "assets/1/Bocchi the Rock! - S1E11 (20).mp4",
    inSec: 0.05,
    outSec: 1.15,
    focalX: 0.5,
    focalY: 0.5,
    scale: 1.22,
    retime: { mode: "constant", rate: 0.85, interpolation: "none" },
  },
  dark_aura_heart_a: {
    clipId: "clip_013",
    path: "assets/1/Bocchi the Rock! - S1E11 (20).mp4",
    inSec: 1.65,
    outSec: 3.45,
    focalX: 0.5,
    focalY: 0.42,
    scale: 1.4,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  dark_aura_heart_b: {
    clipId: "clip_013",
    path: "assets/1/Bocchi the Rock! - S1E11 (20).mp4",
    inSec: 5.5,
    outSec: 7.45,
    focalX: 0.5,
    focalY: 0.42,
    scale: 1.44,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  crimson_maid: {
    clipId: "clip_002",
    path: "assets/1/Bocchi the Rock! - S1E11 (10).mp4",
    inSec: 12.6,
    outSec: 14.2,
    focalX: 0.72,
    focalY: 0.46,
    scale: 1.52,
    retime: { mode: "constant", rate: 0.7, interpolation: "minterpolate" },
  },
  eyes_snap_open: {
    clipId: "clip_003",
    path: "assets/1/Bocchi the Rock! - S1E11 (11).mp4",
    inSec: 9.95,
    outSec: 11.2,
    focalX: 0.44,
    focalY: 0.5,
    scale: 1.36,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  bw_sketch_glow: {
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 11.88,
    outSec: 12.3,
    focalX: 0.64,
    focalY: 0.46,
    scale: 1.34,
    retime: { mode: "constant", rate: 0.55, interpolation: "minterpolate" },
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
      zoom: opts.zoom ?? [1.12, 1.0],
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

// === ANIME CC PRESETS (Glossy crushed shadows + optical Deep Glow + neon pink/violet split-tone) ===
const INTRO_CC = {
  contrast: 1.28,
  saturation: 1.38,
  brightness: 0.96,
  shadowCrush: 0.38,
  glow: 0.56,
  glowRadius: 15,
  vignette: 0.46,
  tintColor: "#7a1fff",
  tintOpacity: 0.2,
  highlightTintColor: "#ff66cc",
  highlightTintOpacity: 0.14,
};

const CYCLE_CC = {
  1: {
    contrast: 1.28,
    saturation: 1.42,
    brightness: 0.97,
    shadowCrush: 0.36,
    glow: 0.55,
    glowRadius: 14,
    vignette: 0.42,
    tintColor: "#7d22ff",
    tintOpacity: 0.18,
    highlightTintColor: "#ff66cc",
    highlightTintOpacity: 0.06,
  },
  2: {
    contrast: 1.34,
    saturation: 1.48,
    brightness: 0.96,
    shadowCrush: 0.44,
    glow: 0.62,
    glowRadius: 15,
    vignette: 0.46,
    tintColor: "#9226ff",
    tintOpacity: 0.16,
    highlightTintColor: "#ff6ec7",
    highlightTintOpacity: 0.07,
  },
  3: {
    contrast: 1.42,
    saturation: 1.58,
    brightness: 0.96,
    shadowCrush: 0.5,
    glow: 0.68,
    glowRadius: 16,
    vignette: 0.5,
    tintColor: "#6d14ff",
    tintOpacity: 0.18,
    highlightTintColor: "#ff4db8",
    highlightTintOpacity: 0.08,
  },
  4: {
    contrast: 1.48,
    saturation: 1.65,
    brightness: 0.97,
    shadowCrush: 0.54,
    glow: 0.74,
    glowRadius: 18,
    vignette: 0.54,
    tintColor: "#8b00ff",
    tintOpacity: 0.2,
    highlightTintColor: "#ff38b8",
    highlightTintOpacity: 0.08,
  },
};

// === INTRO (f=0..60): Opening auditorium stage doors -> Bocchi guitar sweep ===
addShot("stage_doors", 0, 30, {
  tag: "intro1_doors",
  zoom: [1.0, 1.15],
  rotateDeg: [-1.0, 0.6],
  transitionIn: { type: "hard-cut", durationFrames: 0 },
  gradeOverride: { ...INTRO_CC, contrast: 1.36, vignette: 0.55 },
});
addFx("bloom-swell", 0, 10, { mode: "fade-from-black", color: "#000000", peakOpacity: 1 }, "intro_fadein");
addFx("bloom-swell", 15, 31, { mode: "swell", color: "#ffd6f5", peakOpacity: 0.86, brightnessBoost: 0.75 }, "intro_bloom_swell");

addShot("guitar_tilt_up", 30, 60, {
  tag: "intro2_guitar",
  zoom: [1.14, 1.0],
  rotateDeg: [1.4, -1.0],
  camera: { punchOnStart: 0.11 },
  transitionIn: { type: "crossfade", durationFrames: 4 },
  gradeOverride: INTRO_CC,
});
addFx("bloom-swell", 30, 36, { mode: "peak-decay", color: "#ffe0f7", peakOpacity: 0.68, brightnessBoost: 0.45 }, "intro2_bloom_settle");

// === 4 ESCALATING CYCLES (f=60..530) — DISTINCT PROGRESSION EACH CYCLE ===
const CYCLE_BASES = [60, 178, 296, 414];
const SLOTS_LAYOUT = [
  { key: "A", offset: 0, len: 13, zoom: [1.14, 1.0], rot: [-1.6, 0.6], punch: 0.11, shake: 9 },
  { key: "B", offset: 13, len: 21, zoom: [1.0, 1.12], rot: [0.8, -0.8], punch: 0.05, shake: 0, dark: true },
  { key: "C", offset: 34, len: 9, zoom: [1.12, 1.0], rot: [-1.0, 0.4], punch: 0.08, shake: 0, mono: true },
  { key: "D", offset: 43, len: 15, zoom: [1.15, 1.0], rot: [1.8, -0.8], punch: 0.11, shake: 11 },
  { key: "E", offset: 58, len: 15, zoom: [1.12, 1.0], rot: [-1.4, 0.6], punch: 0.09, shake: 7 },
  { key: "F", offset: 73, len: 11, zoom: [1.13, 1.0], rot: [1.2, -0.6], punch: 0.08, shake: 0 },
  { key: "G", offset: 84, len: 9, zoom: [1.14, 1.02], rot: [-1.5, 0.8], punch: 0.1, shake: 9 },
  { key: "H", offset: 93, len: 13, zoom: [1.02, 1.13], rot: [1.0, -1.0], punch: 0.08, shake: 0 },
  { key: "I", offset: 106, len: 12, zoom: [1.14, 1.0], rot: [-1.6, 0.8], punch: 0.11, shake: 10 },
];

// Each cycle progresses through fresh scenes instead of repeating 9 static faces
const CYCLE_SCENES = [
  // Cycle 1: Maid transformation, hands, dark aura & eye reveal (crisp + black shutters)
  {
    A: "maid_tilt_lower",
    B: "crimson_maid",
    C: "bw_sketch_glow",
    D: "heart_hands_cu",
    E: "dark_aura_heart_a",
    F: "maid_tilt_face",
    G: "eyes_snap_open",
    H: "dark_aura_heart_b",
    I: "guitar_shred_a",
  },
  // Cycle 2: Rock rehearsal, Les Paul guitar, drumsticks, Marshall amp & wide stage (smooth whip-blurs)
  {
    A: "lespaul_swing",
    B: "marshall_amp",
    C: "drumsticks_hit_a",
    D: "lespaul_strum_a",
    E: "guitar_tilt_up",
    F: "stage_banner",
    G: "stage_eyes_blink",
    H: "stage_wide",
    I: "guitar_shred_b",
  },
  // Cycle 3: High-contrast neon overdrive, fast sweeps, drumsticks, dark aura & starry sky (RGB split + purple shutters)
  {
    A: "guitar_boot_sweep",
    B: "crimson_maid",
    C: "bw_sketch_glow",
    D: "drumsticks_hit_b",
    E: "lespaul_strum_b",
    F: "heart_hands_cu",
    G: "dark_aura_heart_b",
    H: "night_sky",
    I: "guitar_shred_a",
  },
  // Cycle 4: Climax — rock guitar, Kessoku Band T-shirt, sky burst, stage eyes & triumphant smile (max RGB + smooth whips)
  {
    A: "guitar_shred_b",
    B: "kessoku_tshirt",
    C: "stage_eyes_blink",
    D: "lespaul_swing",
    E: "maid_tilt_mid",
    F: "dark_aura_heart_a",
    G: "guitar_sky_burst",
    H: "stage_eyes_glow",
    I: "finale_smile",
  },
];

for (let c = 0; c < 4; c++) {
  const cycleNum = c + 1;
  const base = CYCLE_BASES[c];
  const isShutterCycle = cycleNum === 1 || cycleNum === 3;
  const isChromaCycle = cycleNum === 3 || cycleNum === 4;
  const shutterColor = cycleNum === 1 ? "#000000" : "#1C0830";
  const cycleGrade = CYCLE_CC[cycleNum];
  const sceneMap = CYCLE_SCENES[c];

  if (cycleNum === 3) {
    addFx(
      "rgb-split",
      base,
      base + 118,
      { mode: "persistent", offsetPx: 8.5, offsetYPx: 1.8, fullFrame: true },
      "c3_chroma",
    );
  } else if (cycleNum === 4) {
    addFx(
      "rgb-split",
      base,
      530,
      { mode: "persistent", offsetPx: 12.5, offsetYPx: 2.8, fullFrame: true },
      "c4_chroma",
    );
  }

  for (let s = 0; s < SLOTS_LAYOUT.length; s++) {
    const slot = SLOTS_LAYOUT[s];
    const clipKey = sceneMap[slot.key];
    const startFrame = base + slot.offset;
    const rawEnd = startFrame + slot.len;
    const endFrame = cycleNum === 4 && s === SLOTS_LAYOUT.length - 1 ? 530 : rawEnd;

    let transitionIn;
    if (s === 0) {
      transitionIn = { type: "whip-left", durationFrames: 4 };
    } else if (slot.key === "C") {
      transitionIn = { type: "crossfade", durationFrames: 4 };
    } else if (slot.key === "G") {
      transitionIn = { type: "crossfade", durationFrames: 3 };
    } else if (!isShutterCycle) {
      const whips = ["whip-left", "whip-right", "whip-up"];
      transitionIn = { type: whips[(s + c) % whips.length], durationFrames: 4 };
    } else {
      transitionIn =
        slot.key === "B" || slot.key === "D" || slot.key === "E"
          ? { type: s % 2 === 0 ? "whip-left" : "whip-right", durationFrames: 3 }
          : { type: "zoom-in", durationFrames: 3 };
    }

    const gradeOverride = slot.mono
      ? {
          ...cycleGrade,
          grayscale: 1,
          contrast: 1.85,
          brightness: 1.06,
          saturation: 0,
          shadowCrush: 0.45,
          glow: 0.9,
          glowRadius: 18,
          vignette: 0.65,
          tintOpacity: 0,
          highlightTintOpacity: 0,
        }
      : slot.dark
        ? {
            ...cycleGrade,
            contrast: 1.44,
            saturation: 1.48,
            brightness: 0.92,
            shadowCrush: 0.52,
            glow: 0.68,
            vignette: 0.58,
            tintColor: clipKey === "crimson_maid" ? "#c40044" : "#5e17eb",
            tintOpacity: 0.22,
          }
        : cycleGrade;

    const shakeIntensity = isChromaCycle
      ? Math.round(slot.shake * 1.25)
      : slot.shake;

    addShot(clipKey, startFrame, endFrame, {
      tag: `c${cycleNum}_${slot.key}_${clipKey}`,
      zoom: slot.zoom,
      rotateDeg: slot.rot,
      camera: {
        punchOnStart: slot.punch,
        ...(shakeIntensity > 0
          ? { shake: { intensity: shakeIntensity, decayFrames: 6, axis: "xy" } }
          : {}),
      },
      transitionIn,
      gradeOverride,
      ...(cycleNum === 4 && s === SLOTS_LAYOUT.length - 1 ? { gap: "black" } : {}),
    });
  }

  addFx(
    "bloom-swell",
    base + 32,
    base + 38,
    { mode: "bell", color: "#ffffff", peakOpacity: 0.78, brightnessBoost: 0.65 },
    `c${cycleNum}_bc_bloom`,
  );
  addFx(
    "bloom-swell",
    base + 83,
    base + 87,
    { mode: "bell", color: "#ff77cc", peakOpacity: 0.62, brightnessBoost: 0.5 },
    `c${cycleNum}_fg_bloom`,
  );

  if (isShutterCycle) {
    addFx("shutter-wipe", base + 12, base + 13, { mode: "full", color: shutterColor }, `c${cycleNum}_sh_ab1`);
    addFx("shutter-wipe", base + 14, base + 15, { mode: "full", color: shutterColor }, `c${cycleNum}_sh_ab2`);
    addFx("shutter-wipe", base + 42, base + 43, { mode: "bottom", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_cd1`);
    addFx("shutter-wipe", base + 43, base + 44, { mode: "top", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_cd2`);
    addFx("shutter-wipe", base + 72, base + 73, { mode: "left", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_ef1`);
    addFx("shutter-wipe", base + 73, base + 74, { mode: "right", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_ef2`);
    addFx("shutter-wipe", base + 100, base + 101, { mode: "bottom", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_h1`);
    addFx("shutter-wipe", base + 101, base + 102, { mode: "top", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_h2`);
    addFx("shutter-wipe", base + 105, base + 106, { mode: "left", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_hi1`);
    addFx("shutter-wipe", base + 106, base + 107, { mode: "right", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_hi2`);
    addFx("shutter-wipe", base + 111, base + 112, { mode: "top", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_i1`);
    addFx("shutter-wipe", base + 112, base + 113, { mode: "bottom", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_i2`);
    addFx("shutter-wipe", base + 115, base + 117, { mode: "right", color: shutterColor, coverage: 0.54 }, `c${cycleNum}_sh_i3`);
  }

  if (cycleNum === 2) {
    addFx(
      "rgb-split",
      base + 112,
      base + 118,
      { mode: "persistent", offsetPx: 8.5, offsetYPx: 1.5, fullFrame: true },
      "c2_to_c3_chroma_ramp",
    );
  }
}

addFx("impact-frame", 529, 530, { variant: "bw-high-contrast" }, "finale_hit");

const timeline = {
  meta: {
    slug: "bocchi-ref1",
    title: "Bocchi Dynamic 4-Act Edit",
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
  `Wrote ${OUT_EDIT} (${shots.length} dynamic 4-act Bocchi shots, ${fxTrack.length} FX events, ${TOTAL_FRAMES}f @ ${FPS}fps)`,
);
