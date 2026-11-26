import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_EDIT = path.join(__dirname, "edit.json");

const FPS = 30;
const TOTAL_FRAMES = 590;

// 11 curated 100% cohesive SOLO BOCCHI shots with mood-matched framing (no goofy/depressed frames)
const SLOT_CLIPS = {
  intro1: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 11.3,
    outSec: 12.85,
    focalX: 0.52,
    focalY: 0.48,
    scale: 1.24,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  intro2: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 3.2,
    outSec: 5.05,
    focalX: 0.5,
    focalY: 0.24,
    scale: 1.26,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  A: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 25.4,
    outSec: 27.0,
    focalX: 0.44,
    focalY: 0.45,
    scale: 1.26,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  B: {
    // Serious crimson-lit shadow maid Bocchi (before the 14.5s panic face!)
    clipId: "clip_002",
    path: "assets/1/Bocchi the Rock! - S1E11 (10).mp4",
    inSec: 13.45,
    outSec: 14.32,
    focalX: 0.8,
    focalY: 0.42,
    scale: 1.62,
    retime: { mode: "constant", rate: 0.65, interpolation: "minterpolate" },
  },
  C: {
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 11.88,
    outSec: 12.3,
    focalX: 0.58,
    focalY: 0.44,
    scale: 1.32,
    retime: { mode: "constant", rate: 0.55, interpolation: "minterpolate" },
  },
  D: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 3.9,
    outSec: 5.5,
    focalX: 0.5,
    focalY: 0.32,
    scale: 1.28,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  E: {
    clipId: "clip_003",
    path: "assets/1/Bocchi the Rock! - S1E11 (11).mp4",
    inSec: 11.15,
    outSec: 12.6,
    focalX: 0.43,
    focalY: 0.46,
    scale: 1.44,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  F: {
    // Clean solo smiling maid Bocchi (replaces depressed black-eye-shadow 10.4s frame!)
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 7.4,
    outSec: 8.75,
    focalX: 0.78,
    focalY: 0.45,
    scale: 1.62,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  G: {
    // Eyes-open bright maid Bocchi on golden-pink sparkles (side chibis cropped out)
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 5.4,
    outSec: 6.7,
    focalX: 0.5,
    focalY: 0.3,
    scale: 1.5,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  H: {
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 8.0,
    outSec: 9.6,
    focalX: 0.5,
    focalY: 0.35,
    scale: 1.52,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  I: {
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 7.3,
    outSec: 8.65,
    focalX: 0.54,
    focalY: 0.44,
    scale: 1.28,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
};

const shots = [];
const fxTrack = [];
let shotIdx = 1;
let fxIdx = 1;

const nextShotId = (tag) => `shot_${String(shotIdx++).padStart(3, "0")}_${tag}`;
const nextFxId = (tag) => `fx_${String(fxIdx++).padStart(3, "0")}_${tag}`;

function addShot(slotKey, startFrame, endFrame, opts = {}) {
  const src = SLOT_CLIPS[slotKey];
  shots.push({
    id: nextShotId(opts.tag ?? slotKey),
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
  glow: 0.55,
  glowRadius: 15,
  vignette: 0.48,
  tintColor: "#7a1fff",
  tintOpacity: 0.22,
  highlightTintColor: "#ff66cc",
  highlightTintOpacity: 0.16,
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
    highlightTintColor: "#ff74d4",
    highlightTintOpacity: 0.15,
  },
  2: {
    contrast: 1.32,
    saturation: 1.48,
    brightness: 0.98,
    shadowCrush: 0.4,
    glow: 0.65,
    glowRadius: 16,
    vignette: 0.44,
    tintColor: "#9226ff",
    tintOpacity: 0.22,
    highlightTintColor: "#ff6ec7",
    highlightTintOpacity: 0.2,
  },
  3: {
    contrast: 1.38,
    saturation: 1.58,
    brightness: 0.99,
    shadowCrush: 0.44,
    glow: 0.72,
    glowRadius: 18,
    vignette: 0.48,
    tintColor: "#6d14ff",
    tintOpacity: 0.26,
    highlightTintColor: "#ff4db8",
    highlightTintOpacity: 0.22,
  },
  4: {
    contrast: 1.44,
    saturation: 1.65,
    brightness: 1.0,
    shadowCrush: 0.48,
    glow: 0.82,
    glowRadius: 20,
    vignette: 0.52,
    tintColor: "#8b00ff",
    tintOpacity: 0.28,
    highlightTintColor: "#ff38b8",
    highlightTintOpacity: 0.26,
  },
};

// === INTRO (f=0..60) ===
addShot("intro1", 0, 30, {
  tag: "intro1",
  zoom: [1.0, 1.14],
  rotateDeg: [-1.2, 0.8],
  transitionIn: { type: "hard-cut", durationFrames: 0 },
  gradeOverride: { ...INTRO_CC, contrast: 1.36, vignette: 0.55 },
});
addFx("bloom-swell", 0, 10, { mode: "fade-from-black", color: "#000000", peakOpacity: 1 }, "intro_fadein");
addFx("bloom-swell", 15, 31, { mode: "swell", color: "#ffd6f5", peakOpacity: 0.86, brightnessBoost: 0.75 }, "intro_bloom_swell");

addShot("intro2", 30, 60, {
  tag: "intro2",
  zoom: [1.14, 1.0],
  rotateDeg: [1.4, -1.0],
  camera: { punchOnStart: 0.11 },
  transitionIn: { type: "crossfade", durationFrames: 4 },
  gradeOverride: INTRO_CC,
});
addFx("bloom-swell", 30, 36, { mode: "peak-decay", color: "#ffe0f7", peakOpacity: 0.68, brightnessBoost: 0.45 }, "intro2_bloom_settle");

// === 4 ESCALATING CYCLES (f=60..530) ===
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

for (let c = 0; c < 4; c++) {
  const cycleNum = c + 1;
  const base = CYCLE_BASES[c];
  const isShutterCycle = cycleNum === 1 || cycleNum === 3;
  const isChromaCycle = cycleNum === 3 || cycleNum === 4;
  const shutterColor = cycleNum === 1 ? "#000000" : "#1C0830";
  const cycleGrade = CYCLE_CC[cycleNum];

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
            contrast: 1.48,
            saturation: 1.5,
            brightness: 0.9,
            shadowCrush: 0.55,
            glow: 0.7,
            vignette: 0.62,
            tintColor: "#c40044",
            tintOpacity: 0.25,
          }
        : cycleGrade;

    const shakeIntensity = isChromaCycle
      ? Math.round(slot.shake * 1.25)
      : slot.shake;

    addShot(slot.key, startFrame, endFrame, {
      tag: `c${cycleNum}_${slot.key}`,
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
    title: "Bocchi Solo Ref 1 CC",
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
  `Wrote ${OUT_EDIT} (${shots.length} CC+DeepGlow solo-Bocchi shots, ${fxTrack.length} FX events, ${TOTAL_FRAMES}f @ ${FPS}fps)`,
);
