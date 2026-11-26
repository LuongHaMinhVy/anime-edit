import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_EDIT = path.join(__dirname, "edit.json");

const FPS = 30;
const TOTAL_FRAMES = 590;

// 11 visually verified 100% cohesive SOLO BOCCHI (pink hair) shots — Festival Stage + Guitar + Maid aesthetic
// Every focalX + scale is tuned to exclude side characters / floating chibis cleanly in 1:1 (1080x1080)
const SLOT_CLIPS = {
  intro1: {
    clipId: "clip_022",
    path: "assets/1/Bocchi the Rock! - S1E11 (29).mp4",
    inSec: 4.2,
    outSec: 5.8,
    focalX: 0.5,
    focalY: 0.45,
    scale: 1.2,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  intro2: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 3.2,
    outSec: 5.05,
    focalX: 0.5,
    focalY: 0.24,
    scale: 1.24,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  A: {
    clipId: "clip_027",
    path: "assets/1/Bocchi the Rock! - S1E11 (33).mp4",
    inSec: 25.4,
    outSec: 27.0,
    focalX: 0.44,
    focalY: 0.45,
    scale: 1.24,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  B: {
    clipId: "clip_002",
    path: "assets/1/Bocchi the Rock! - S1E11 (10).mp4",
    inSec: 14.5,
    outSec: 15.9,
    focalX: 0.8,
    focalY: 0.42,
    scale: 1.58,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  C: {
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 11.88,
    outSec: 12.3,
    focalX: 0.58,
    focalY: 0.44,
    scale: 1.3,
    retime: { mode: "constant", rate: 0.55, interpolation: "minterpolate" },
  },
  D: {
    clipId: "clip_011",
    path: "assets/1/Bocchi the Rock! - S1E11 (19).mp4",
    inSec: 3.9,
    outSec: 5.5,
    focalX: 0.5,
    focalY: 0.36,
    scale: 1.26,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  E: {
    clipId: "clip_003",
    path: "assets/1/Bocchi the Rock! - S1E11 (11).mp4",
    inSec: 11.15,
    outSec: 12.6,
    focalX: 0.43,
    focalY: 0.46,
    scale: 1.42,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  F: {
    clipId: "clip_020",
    path: "assets/1/Bocchi the Rock! - S1E11 (27).mp4",
    inSec: 10.4,
    outSec: 11.65,
    focalX: 0.6,
    focalY: 0.44,
    scale: 1.3,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  G: {
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 4.2,
    outSec: 5.5,
    focalX: 0.5,
    focalY: 0.26,
    scale: 1.46,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  H: {
    clipId: "clip_009",
    path: "assets/1/Bocchi the Rock! - S1E11 (17).mp4",
    inSec: 6.4,
    outSec: 8.0,
    focalX: 0.5,
    focalY: 0.34,
    scale: 1.48,
    retime: { mode: "constant", rate: 1.0, interpolation: "none" },
  },
  I: {
    clipId: "clip_029",
    path: "assets/1/Bocchi the Rock! - S1E11 (35).mp4",
    inSec: 7.3,
    outSec: 8.65,
    focalX: 0.54,
    focalY: 0.44,
    scale: 1.24,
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
      zoom: opts.zoom ?? [1.0, 1.05],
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

// === INTRO (f=0..60) ===
addShot("intro1", 0, 30, {
  tag: "intro1",
  zoom: [1.0, 1.08],
  transitionIn: { type: "hard-cut", durationFrames: 0 },
});
addFx("bloom-swell", 0, 10, { mode: "fade-from-black", color: "#000000", peakOpacity: 1 }, "intro_fadein");
addFx("bloom-swell", 14, 31, { mode: "swell", color: "#ffffff", peakOpacity: 0.85, brightnessBoost: 0.7 }, "intro_bloom_swell");

addShot("intro2", 30, 60, {
  tag: "intro2",
  zoom: [1.02, 1.08],
  camera: { punchOnStart: 0.08 },
  transitionIn: { type: "crossfade", durationFrames: 4 },
});
addFx("bloom-swell", 30, 36, { mode: "peak-decay", color: "#ffffff", peakOpacity: 0.65, brightnessBoost: 0.45 }, "intro2_bloom_settle");

// === 4 ESCALATING CYCLES (f=60..530) ===
const CYCLE_BASES = [60, 178, 296, 414];
const SLOTS_LAYOUT = [
  { key: "A", offset: 0, len: 13, zoom: [1.0, 1.06], punch: 0.09, shake: 8 },
  { key: "B", offset: 13, len: 21, zoom: [1.0, 1.08], punch: 0.04, shake: 0 },
  { key: "C", offset: 34, len: 9, zoom: [1.04, 1.0], punch: 0.06, shake: 0, mono: true },
  { key: "D", offset: 43, len: 15, zoom: [1.0, 1.07], punch: 0.09, shake: 10 },
  { key: "E", offset: 58, len: 15, zoom: [1.0, 1.05], punch: 0.07, shake: 6 },
  { key: "F", offset: 73, len: 11, zoom: [1.0, 1.06], punch: 0.06, shake: 0 },
  { key: "G", offset: 84, len: 9, zoom: [1.02, 1.09], punch: 0.08, shake: 8 },
  { key: "H", offset: 93, len: 13, zoom: [1.0, 1.06], punch: 0.06, shake: 0 },
  { key: "I", offset: 106, len: 12, zoom: [1.0, 1.07], punch: 0.09, shake: 9 },
];

for (let c = 0; c < 4; c++) {
  const cycleNum = c + 1;
  const base = CYCLE_BASES[c];
  const isShutterCycle = cycleNum === 1 || cycleNum === 3;
  const isChromaCycle = cycleNum === 3 || cycleNum === 4;
  const shutterColor = cycleNum === 1 ? "#000000" : "#1C0830";

  const cycleGrade =
    cycleNum === 3
      ? { contrast: 1.18, saturation: 1.32, brightness: 1.05 }
      : cycleNum === 4
        ? { contrast: 1.24, saturation: 1.4, brightness: 1.06 }
        : { contrast: 1.1, saturation: 1.18, brightness: 1.03 };

  if (cycleNum === 3) {
    addFx(
      "rgb-split",
      base,
      base + 118,
      { mode: "persistent", offsetPx: 7.5, offsetYPx: 1.5, fullFrame: true },
      "c3_chroma",
    );
  } else if (cycleNum === 4) {
    addFx(
      "rgb-split",
      base,
      530,
      { mode: "persistent", offsetPx: 11.5, offsetYPx: 2.5, fullFrame: true },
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
          contrast: 1.55,
          brightness: 1.18,
          saturation: 0,
        }
      : cycleGrade;

    const shakeIntensity = isChromaCycle
      ? Math.round(slot.shake * 1.25)
      : slot.shake;

    addShot(slot.key, startFrame, endFrame, {
      tag: `c${cycleNum}_${slot.key}`,
      zoom: slot.zoom,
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
    { mode: "bell", color: "#ffffff", peakOpacity: 0.72, brightnessBoost: 0.6 },
    `c${cycleNum}_bc_bloom`,
  );
  addFx(
    "bloom-swell",
    base + 83,
    base + 87,
    { mode: "bell", color: "#ff88cc", peakOpacity: 0.58, brightnessBoost: 0.45 },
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
      { mode: "persistent", offsetPx: 8, offsetYPx: 1, fullFrame: true },
      "c2_to_c3_chroma_ramp",
    );
  }
}

addFx("impact-frame", 529, 530, { variant: "bw-high-contrast" }, "finale_hit");

const timeline = {
  meta: {
    slug: "bocchi-ref1",
    title: "Bocchi Solo Ref 1",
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
  `Wrote ${OUT_EDIT} (${shots.length} cohesive solo-Bocchi shots, ${fxTrack.length} FX events, ${TOTAL_FRAMES}f @ ${FPS}fps, 1080x1080)`,
);
