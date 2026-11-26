import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { getSafeArea, isPointInSafeArea } from "../../src/engine/safeArea.ts";
import { computeMinSafeScale } from "../../src/engine/timing.ts";
import type {
  BeatsData,
  ClipCatalog,
  EditTimeline,
  StylePackId,
} from "../../src/engine/types.ts";
import { generateEditTimeline } from "../../scripts/gen-edit.mjs";

function makeSyntheticBeats(opts?: {
  slug?: string;
  fps?: 24 | 30 | 60;
  denseKicksInDrop?: boolean;
}): BeatsData {
  const fps = opts?.fps ?? 30;
  const durationSec = 10;
  const totalFrames = durationSec * fps;
  const buildupEndSec = 4;
  const dropStartFrame = buildupEndSec * fps;
  const outroStartFrame = 8 * fps;

  const beats: BeatsData["beats"] = [];
  // Buildup beats every 0.5s
  for (let t = 0.5; t < buildupEndSec; t += 0.5) {
    beats.push({
      frame: Math.round(t * fps),
      timeSec: t,
      strength: 0.65,
      kind: "onset",
    });
  }

  // Drop beat at 4.0s
  beats.push({
    frame: dropStartFrame,
    timeSec: buildupEndSec,
    strength: 1.0,
    kind: "drop",
  });

  // Drop kicks (either normal 0.25s spacing or ultra-dense 0.125s spacing to stress strobe cap)
  const stepSec = opts?.denseKicksInDrop ? 0.125 : 0.25;
  for (let t = buildupEndSec + stepSec; t < 8; t += stepSec) {
    beats.push({
      frame: Math.round(t * fps),
      timeSec: t,
      strength: 0.92,
      kind: "kick",
    });
  }

  // Outro beats
  for (let t = 8.0; t < durationSec; t += 0.5) {
    beats.push({
      frame: Math.round(t * fps),
      timeSec: t,
      strength: 0.55,
      kind: "snare",
    });
  }

  return {
    slug: opts?.slug ?? "demo-edit",
    audioSrc: `prepared/${opts?.slug ?? "demo-edit"}.mp3`,
    fps,
    durationSec,
    totalFrames,
    bpmEstimate: 120,
    energy: new Array(totalFrames).fill(0.5),
    bass: new Array(totalFrames).fill(0.4),
    beats,
    sections: [
      { startFrame: 0, endFrame: dropStartFrame, label: "buildup", avgEnergy: 0.35 },
      { startFrame: dropStartFrame, endFrame: outroStartFrame, label: "drop", avgEnergy: 0.9 },
      { startFrame: outroStartFrame, endFrame: totalFrames, label: "outro", avgEnergy: 0.4 },
    ],
  };
}

function makeSyntheticCatalog(slug = "demo-edit", shortDurationSec?: number): ClipCatalog {
  const durA = shortDurationSec ?? 5.0;
  const durB = shortDurationSec ?? 4.5;
  const durC = shortDurationSec ?? 6.0;
  return {
    slug,
    generatedAt: "2026-11-26T00:00:00.000Z",
    clips: [
      {
        id: "clip_001",
        sourcePath: "assets/raw/calm.mp4",
        inSec: 0,
        outSec: durA,
        durationSec: durA,
        width: 1920,
        height: 1080,
        fps: 24,
        motionScore: 0.18,
        brightness: 0.5,
        focalPoint: { x: 0.5, y: 0.4 },
        thumbnailIndex: 0,
      },
      {
        id: "clip_002",
        sourcePath: "assets/raw/sakuga-a.mp4",
        inSec: 0.2,
        outSec: 0.2 + durB,
        durationSec: durB,
        width: 1920,
        height: 1080,
        fps: 24,
        motionScore: 0.94,
        brightness: 0.62,
        focalPoint: { x: 0.52, y: 0.38 },
        thumbnailIndex: 1,
      },
      {
        id: "clip_003",
        sourcePath: "assets/raw/sakuga-b.mp4",
        inSec: 0,
        outSec: durC,
        durationSec: durC,
        width: 1920,
        height: 1080,
        fps: 30,
        motionScore: 0.82,
        brightness: 0.45,
        focalPoint: { x: 0.48, y: 0.42 },
        thumbnailIndex: 2,
      },
    ],
  };
}

function assertContiguousShots(timeline: EditTimeline): void {
  expect(timeline.shots.length).toBeGreaterThan(0);
  expect(timeline.shots[0].startFrame).toBe(0);
  expect(timeline.shots[0].transitionIn).toEqual({
    type: "hard-cut",
    durationFrames: 0,
  });
  for (let i = 0; i < timeline.shots.length; i++) {
    const shot = timeline.shots[i];
    expect(shot.endFrame).toBeGreaterThan(shot.startFrame);
    if (i > 0) {
      expect(shot.startFrame).toBe(timeline.shots[i - 1].endFrame);
    }
  }
  expect(timeline.shots[timeline.shots.length - 1].endFrame).toBe(
    timeline.meta.durationFrames,
  );
}

describe("generateEditTimeline", () => {
  it("produces contiguous shots covering [0, durationFrames] with zero gaps across all 6 styles", () => {
    const beats = makeSyntheticBeats();
    const catalog = makeSyntheticCatalog();
    const styles: StylePackId[] = [
      "velocity-flow",
      "hard-beat-impact",
      "cinematic-typo",
      "ae-flow-overdrive",
      "soft-glaze-flow",
      "pop-spin-bounce",
    ];

    for (const style of styles) {
      const timeline = generateEditTimeline({
        beats,
        catalog,
        style,
        aspect: "9:16",
        fps: 30,
        seed: 7,
      });

      expect(timeline.meta.style).toBe(style);
      expect(timeline.meta.fps).toBe(30);
      expect(timeline.meta.width).toBe(1080);
      expect(timeline.meta.height).toBe(1920);
      expect(timeline.meta.durationFrames).toBe(beats.totalFrames);
      assertContiguousShots(timeline);

      // Should avoid consecutive identical clipIds when catalog has > 1 clip
      for (let i = 1; i < timeline.shots.length; i++) {
        expect(timeline.shots[i].clipId).not.toBe(timeline.shots[i - 1].clipId);
      }
    }
  });

  it("is deterministic: identical seed produces deeply equal EditTimeline", () => {
    const beats = makeSyntheticBeats();
    const catalog = makeSyntheticCatalog();

    const first = generateEditTimeline({
      beats,
      catalog,
      style: "velocity-flow",
      aspect: "9:16",
      fps: 30,
      title: "Determinism Check",
      seed: 42,
    });
    const second = generateEditTimeline({
      beats,
      catalog,
      style: "velocity-flow",
      aspect: "9:16",
      fps: 30,
      title: "Determinism Check",
      seed: 42,
    });

    expect(first).toEqual(second);
  });

  it("hard-beat-impact: drop shots are shorter than buildup shots, include shake & impact-frame, enforce safe scale >= 1.15, and cap strobes <= 2/sec", () => {
    const beats = makeSyntheticBeats({ fps: 30, denseKicksInDrop: true });
    const catalog = makeSyntheticCatalog();

    const timeline = generateEditTimeline({
      beats,
      catalog,
      style: "hard-beat-impact",
      aspect: "9:16",
      fps: 30,
      seed: 11,
    });

    assertContiguousShots(timeline);

    const dropStart = 4 * 30;
    const dropEnd = 8 * 30;
    const buildupShots = timeline.shots.filter((s) => s.endFrame <= dropStart);
    const dropShots = timeline.shots.filter(
      (s) => s.startFrame >= dropStart && s.endFrame <= dropEnd,
    );

    expect(buildupShots.length).toBeGreaterThan(0);
    expect(dropShots.length).toBeGreaterThan(0);

    const avgBuildup =
      buildupShots.reduce((acc, s) => acc + (s.endFrame - s.startFrame), 0) /
      buildupShots.length;
    const avgDrop =
      dropShots.reduce((acc, s) => acc + (s.endFrame - s.startFrame), 0) /
      dropShots.length;
    expect(avgDrop).toBeLessThan(avgBuildup);

    // At least one drop shot has camera.shake
    expect(dropShots.some((s) => Boolean(s.camera?.shake))).toBe(true);

    // Must emit impact-frame and rgb-split on drop kicks
    const impactEvents = timeline.fxTrack.filter((fx) => fx.type === "impact-frame");
    const rgbEvents = timeline.fxTrack.filter((fx) => fx.type === "rgb-split");
    expect(impactEvents.length).toBeGreaterThan(0);
    expect(rgbEvents.length).toBeGreaterThan(0);

    // Safe scale >= 1.15 on every shot with shake, rotateDeg, or whip-*
    for (const shot of timeline.shots) {
      const hasShake = Boolean(shot.camera?.shake && shot.camera.shake.intensity > 0);
      const maxRot = shot.framing.rotateDeg
        ? Math.max(
            Math.abs(shot.framing.rotateDeg[0]),
            Math.abs(shot.framing.rotateDeg[1]),
          )
        : 0;
      const hasWhip = shot.transitionIn.type.startsWith("whip-");
      if (hasShake || maxRot > 0 || hasWhip) {
        const minSafe = computeMinSafeScale(
          shot.camera?.shake?.intensity ?? 0,
          timeline.meta.width,
          maxRot,
          hasWhip,
        );
        expect(shot.framing.scale).toBeGreaterThanOrEqual(1.15);
        expect(shot.framing.scale).toBeGreaterThanOrEqual(minSafe);
      }
    }

    // Strobe cap: <= 2 flash/impact-frame events in any 1-second (fps-frame) rolling window
    const strobes = timeline.fxTrack
      .filter((fx) => fx.type === "flash" || fx.type === "impact-frame")
      .sort((a, b) => a.startFrame - b.startFrame);

    for (let winStart = 0; winStart < timeline.meta.durationFrames; winStart++) {
      const winEnd = winStart + timeline.meta.fps;
      const count = strobes.filter(
        (fx) => fx.startFrame >= winStart && fx.startFrame < winEnd,
      ).length;
      expect(count).toBeLessThanOrEqual(2);
    }
  });

  it("hard-beat-impact and velocity-flow emit drop flash at section drop start even when multiple strobes occur later", () => {
    const beats = makeSyntheticBeats({ fps: 30, denseKicksInDrop: true });
    const catalog = makeSyntheticCatalog();

    for (const style of ["hard-beat-impact", "velocity-flow"] as const) {
      const timeline = generateEditTimeline({
        beats,
        catalog,
        style,
        aspect: "9:16",
        fps: 30,
        seed: 11,
      });

      const dropStart = 4 * 30;
      const dropFlash = timeline.fxTrack.find(
        (fx) => fx.type === "flash" && fx.startFrame === dropStart,
      );
      expect(dropFlash).toBeDefined();

      if (style === "hard-beat-impact") {
        const laterImpacts = timeline.fxTrack.filter(
          (fx) => fx.type === "impact-frame" && fx.startFrame > dropStart,
        );
        expect(laterImpacts.length).toBeGreaterThanOrEqual(2);
      }

      const strobes = timeline.fxTrack
        .filter((fx) => fx.type === "flash" || fx.type === "impact-frame")
        .sort((a, b) => a.startFrame - b.startFrame);

      for (let winStart = 0; winStart < timeline.meta.durationFrames; winStart++) {
        const winEnd = winStart + timeline.meta.fps;
        const count = strobes.filter(
          (fx) => fx.startFrame >= winStart && fx.startFrame < winEnd,
        ).length;
        expect(count).toBeLessThanOrEqual(2);
      }
    }
  });

  it("cinematic-typo: emits letterbox FX and starter title/quote items strictly inside getSafeArea('9:16') without same-role overlap", () => {
    const beats = makeSyntheticBeats({ fps: 24 });
    const catalog = makeSyntheticCatalog();

    const timeline = generateEditTimeline({
      beats,
      catalog,
      style: "cinematic-typo",
      aspect: "9:16",
      fps: 24,
      title: "Midnight Drift",
      seed: 3,
    });

    const letterbox = timeline.fxTrack.find((fx) => fx.type === "letterbox");
    expect(letterbox).toBeDefined();
    expect(letterbox?.startFrame).toBe(0);
    expect(letterbox?.endFrame).toBe(timeline.meta.durationFrames);

    const titles = timeline.textTrack.filter((t) => t.role === "title");
    const quotes = timeline.textTrack.filter((t) => t.role === "quote");
    expect(titles.length).toBeGreaterThanOrEqual(1);
    expect(quotes.length).toBeGreaterThanOrEqual(1);

    const safe = getSafeArea("9:16");
    for (const item of timeline.textTrack) {
      expect(isPointInSafeArea(item.x, item.y, "9:16")).toBe(true);
      expect(item.x).toBeGreaterThanOrEqual(safe.left);
      expect(item.x).toBeLessThanOrEqual(safe.right);
      expect(item.y).toBeGreaterThanOrEqual(safe.top);
      expect(item.y).toBeLessThanOrEqual(safe.bottom);
      expect(item.startFrame).toBeGreaterThanOrEqual(0);
      expect(item.endFrame).toBeGreaterThan(item.startFrame);
      expect(item.endFrame).toBeLessThanOrEqual(timeline.meta.durationFrames);
    }

    // No overlap between active items sharing the same role
    for (let i = 0; i < timeline.textTrack.length; i++) {
      for (let j = i + 1; j < timeline.textTrack.length; j++) {
        const a = timeline.textTrack[i];
        const b = timeline.textTrack[j];
        if (a.role === b.role) {
          const overlaps = a.startFrame < b.endFrame && b.startFrame < a.endFrame;
          expect(overlaps).toBe(false);
        }
      }
    }
  });

  it("FPS scaling: generating at fps=60 doubles transition durationFrames and shake decayFrames relative to fps=30", () => {
    const beats = makeSyntheticBeats({ fps: 30 });
    const catalog = makeSyntheticCatalog();

    const t30 = generateEditTimeline({
      beats,
      catalog,
      style: "hard-beat-impact",
      aspect: "9:16",
      fps: 30,
      seed: 9,
    });
    const t60 = generateEditTimeline({
      beats,
      catalog,
      style: "hard-beat-impact",
      aspect: "9:16",
      fps: 60,
      seed: 9,
    });

    expect(t30.meta.durationFrames).toBe(300);
    expect(t60.meta.durationFrames).toBe(600);
    expect(t60.shots.length).toBe(t30.shots.length);

    let sawNonZeroTransition = false;
    let sawShakeDecay = false;
    for (let i = 0; i < t30.shots.length; i++) {
      const s30 = t30.shots[i];
      const s60 = t60.shots[i];
      expect(s60.transitionIn.type).toBe(s30.transitionIn.type);
      expect(s60.transitionIn.durationFrames).toBe(
        s30.transitionIn.durationFrames * 2,
      );
      if (s30.transitionIn.durationFrames > 0) {
        sawNonZeroTransition = true;
      }
      if (s30.camera?.shake) {
        expect(s60.camera?.shake?.decayFrames).toBe(
          s30.camera.shake.decayFrames * 2,
        );
        sawShakeDecay = true;
      }
    }
    expect(sawNonZeroTransition).toBe(true);
    expect(sawShakeDecay).toBe(true);
  });

  it("clamps source [inSec, outSec] inside clip bounds and adjusts retime when clips are short", () => {
    const beats = makeSyntheticBeats({ fps: 30 });
    const shortCatalog = makeSyntheticCatalog("demo-edit", 0.45);

    const timeline = generateEditTimeline({
      beats,
      catalog: shortCatalog,
      style: "velocity-flow",
      aspect: "9:16",
      fps: 30,
      seed: 5,
    });

    const clipById = new Map(shortCatalog.clips.map((c) => [c.id, c]));
    for (const shot of timeline.shots) {
      const clip = clipById.get(shot.clipId)!;
      expect(shot.source.inSec).toBeGreaterThanOrEqual(clip.inSec);
      expect(shot.source.outSec).toBeLessThanOrEqual(clip.outSec);
      expect(shot.source.outSec).toBeGreaterThan(shot.source.inSec);
    }
  });

  it("ae-flow-overdrive emits AE FX stack (flicker, bloom-swell, time-slice, time-warp-rgb), breathing-room scale, and omits auto text unless titled", () => {
    const beats = makeSyntheticBeats({ fps: 30, denseKicksInDrop: true });
    const catalog = makeSyntheticCatalog();

    const pureVisual = generateEditTimeline({
      beats,
      catalog,
      style: "ae-flow-overdrive",
      aspect: "1:1",
      fps: 30,
      seed: 19,
    });

    assertContiguousShots(pureVisual);
    expect(pureVisual.textTrack).toEqual([]);
    expect(pureVisual.fxTrack.some((fx) => fx.type === "flicker")).toBe(true);
    expect(pureVisual.fxTrack.some((fx) => fx.type === "bloom-swell")).toBe(true);
    expect(pureVisual.fxTrack.some((fx) => fx.type === "time-warp-rgb")).toBe(true);
    expect(pureVisual.fxTrack.some((fx) => fx.type === "time-slice")).toBe(true);

    // Breathing-room overscan: safe >= 1.15 and never over-zoomed into mugshot (> 1.32)
    for (const shot of pureVisual.shots) {
      expect(shot.framing.scale).toBeGreaterThanOrEqual(1.15);
      expect(shot.framing.scale).toBeLessThanOrEqual(1.32);
      expect(shot.framing.zoom).toBeDefined();
      expect(shot.framing.rotateDeg).toBeDefined();
    }

    // Passing explicit title adds title overlay unless noText=true overrides it
    const titled = generateEditTimeline({
      beats,
      catalog,
      style: "ae-flow-overdrive",
      aspect: "1:1",
      fps: 30,
      title: "BOCCHI",
      seed: 19,
    });
    expect(titled.textTrack.length).toBeGreaterThan(0);

    const muted = generateEditTimeline({
      beats,
      catalog,
      style: "velocity-flow",
      aspect: "9:16",
      fps: 30,
      title: "Ignored Title",
      noText: true,
      seed: 19,
    });
    expect(muted.textTrack).toEqual([]);
  });

  it("avoids consecutive tight closeups and spreads clip usage when shotSize and mood tags are present", () => {
    const beats = makeSyntheticBeats({ fps: 30 });
    const taggedCatalog: ClipCatalog = {
      slug: "tagged-pack",
      generatedAt: "2026-11-26T00:00:00.000Z",
      clips: [
        {
          id: "wide_bright",
          sourcePath: "assets/raw/wide.mp4",
          inSec: 0,
          outSec: 5,
          durationSec: 5,
          width: 1920,
          height: 1080,
          fps: 24,
          motionScore: 0.72,
          brightness: 0.7,
          shotSize: "wide",
          mood: "bright",
          focalPoint: { x: 0.5, y: 0.42 },
          thumbnailIndex: 0,
        },
        {
          id: "med_dark",
          sourcePath: "assets/raw/med-dark.mp4",
          inSec: 0,
          outSec: 5,
          durationSec: 5,
          width: 1920,
          height: 1080,
          fps: 24,
          motionScore: 0.76,
          brightness: 0.28,
          shotSize: "medium",
          mood: "dark",
          focalPoint: { x: 0.5, y: 0.38 },
          thumbnailIndex: 1,
        },
        {
          id: "cu_bright_a",
          sourcePath: "assets/raw/cu-a.mp4",
          inSec: 0,
          outSec: 5,
          durationSec: 5,
          width: 1920,
          height: 1080,
          fps: 24,
          motionScore: 0.95,
          brightness: 0.65,
          shotSize: "closeup",
          mood: "bright",
          focalPoint: { x: 0.5, y: 0.36 },
          thumbnailIndex: 2,
        },
        {
          id: "cu_dark_b",
          sourcePath: "assets/raw/cu-b.mp4",
          inSec: 0,
          outSec: 5,
          durationSec: 5,
          width: 1920,
          height: 1080,
          fps: 24,
          motionScore: 0.96,
          brightness: 0.22,
          shotSize: "closeup",
          mood: "dark",
          focalPoint: { x: 0.5, y: 0.36 },
          thumbnailIndex: 3,
        },
      ],
    };

    const timeline = generateEditTimeline({
      beats,
      catalog: taggedCatalog,
      style: "ae-flow-overdrive",
      aspect: "1:1",
      fps: 30,
      seed: 5,
    });

    const byId = new Map(taggedCatalog.clips.map((c) => [c.id, c]));
    for (let i = 1; i < timeline.shots.length; i++) {
      const prevSize = byId.get(timeline.shots[i - 1].clipId)?.shotSize;
      const currSize = byId.get(timeline.shots[i].clipId)?.shotSize;
      expect(prevSize === "closeup" && currSize === "closeup").toBe(false);
    }

    const usedIds = new Set(timeline.shots.map((s) => s.clipId));
    expect(usedIds.size).toBe(taggedCatalog.clips.length);
  });

  it("soft-glaze-flow emits split-curtain and desat-pulse with zero auto-text, and pop-spin-bounce supports 4:5 (1080x1350)", () => {
    const beats = makeSyntheticBeats({ fps: 30, denseKicksInDrop: true });
    const catalog = makeSyntheticCatalog();

    const glaze = generateEditTimeline({
      beats,
      catalog,
      style: "soft-glaze-flow",
      aspect: "1:1",
      fps: 60,
      seed: 3,
    });
    assertContiguousShots(glaze);
    expect(glaze.textTrack).toEqual([]);
    expect(glaze.fxTrack.some((fx) => fx.type === "desat-pulse")).toBe(true);
    expect(glaze.fxTrack.some((fx) => fx.type === "split-curtain")).toBe(true);
    expect(glaze.fxTrack.some((fx) => fx.type === "flash")).toBe(false);

    const pop = generateEditTimeline({
      beats,
      catalog,
      style: "pop-spin-bounce",
      aspect: "4:5",
      fps: 30,
      seed: 14,
    });
    assertContiguousShots(pop);
    expect(pop.meta.width).toBe(1080);
    expect(pop.meta.height).toBe(1350);
    expect(pop.shots.some((s) => s.framing.rotateDeg !== undefined)).toBe(true);
  });
});

describe("CLI smoke tests", () => {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "anime-edit-gen-edit-"));

  afterAll(() => {
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it("gen-edit CLI writes edits/<slug>/edit.json in a temp repoRoot", () => {
    const slug = "cli-smoke";
    const editDir = path.join(tempRoot, "edits", slug);
    mkdirSync(editDir, { recursive: true });

    const beats = makeSyntheticBeats({ slug, fps: 30 });
    const catalog = makeSyntheticCatalog(slug);
    writeFileSync(
      path.join(editDir, "beats.json"),
      JSON.stringify(beats, null, 2),
      "utf8",
    );
    writeFileSync(
      path.join(editDir, "clips.catalog.json"),
      JSON.stringify(catalog, null, 2),
      "utf8",
    );

    const cliPath = path.resolve(import.meta.dirname, "../../scripts/gen-edit.mjs");
    execFileSync(
      process.execPath,
      [
        cliPath,
        "--slug",
        slug,
        "--style",
        "velocity-flow",
        "--aspect",
        "16:9",
        "--fps",
        "60",
        "--title",
        "CLI Smoke",
        "--seed",
        "12",
        "--repo-root",
        tempRoot,
      ],
      { encoding: "utf8" },
    );

    const outPath = path.join(editDir, "edit.json");
    expect(existsSync(outPath)).toBe(true);
    const written = JSON.parse(readFileSync(outPath, "utf8")) as EditTimeline;
    expect(written.meta.slug).toBe(slug);
    expect(written.meta.style).toBe("velocity-flow");
    expect(written.meta.aspect).toBe("16:9");
    expect(written.meta.width).toBe(1920);
    expect(written.meta.height).toBe(1080);
    expect(written.meta.fps).toBe(60);
    expect(written.meta.title).toBe("CLI Smoke");
    expect(written.meta.seed).toBe(12);
    assertContiguousShots(written);
  });

  it("prints CLI help cleanly for gen-edit and align-lyrics", () => {
    for (const [scriptRel, expectedFlag] of [
      ["../../scripts/gen-edit.mjs", "--style"],
      ["../../scripts/align-lyrics.mjs", "--dry-run"],
    ]) {
      const cliPath = path.resolve(import.meta.dirname, scriptRel);
      const out = execFileSync(process.execPath, [cliPath, "--help"], {
        encoding: "utf8",
      });
      expect(out).toContain(expectedFlag);
    }
  });

  it("align-lyrics --dry-run defaults output to edits/<slug>/align.json and review.md without API key", () => {
    const slug = "align-dry";
    const audioPath = path.join(tempRoot, "audio-dummy.wav");
    // Write a minimal valid 0.5s 8kHz mono 8-bit PCM WAV header + silence
    const sampleRate = 8000;
    const dataSize = 4000;
    const wav = Buffer.alloc(44 + dataSize);
    wav.write("RIFF", 0, "ascii");
    wav.writeUInt32LE(36 + dataSize, 4);
    wav.write("WAVE", 8, "ascii");
    wav.write("fmt ", 12, "ascii");
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(sampleRate, 24);
    wav.writeUInt32LE(sampleRate, 28);
    wav.writeUInt16LE(1, 32);
    wav.writeUInt16LE(8, 34);
    wav.write("data", 36, "ascii");
    wav.writeUInt32LE(dataSize, 40);
    wav.fill(128, 44);
    writeFileSync(audioPath, wav);

    const cliPath = path.resolve(
      import.meta.dirname,
      "../../scripts/align-lyrics.mjs",
    );
    const out = execFileSync(
      process.execPath,
      [
        cliPath,
        "--audio",
        audioPath,
        "--slug",
        slug,
        "--text",
        "hello world",
        "--dry-run",
      ],
      {
        cwd: tempRoot,
        encoding: "utf8",
      },
    );

    const parsed = JSON.parse(out) as {
      dryRun: boolean;
      out: string;
      reviewFile: string;
      mode: string;
      durationSec: number | null;
      estimatedCredits: number | null;
    };
    expect(parsed.dryRun).toBe(true);
    expect(parsed.mode).toBe("align");
    expect(parsed.out).toBe(`edits/${slug}/align.json`);
    expect(parsed.reviewFile).toBe(`edits/${slug}/review.md`);
    expect(parsed.durationSec).toBeCloseTo(0.5, 1);
    expect(parsed.estimatedCredits).toBeGreaterThanOrEqual(1);
  });

  it("align-lyrics --export-review and --apply-review sync edits/<slug>/align.json and review.md", () => {
    const slug = "align-review";
    const editDir = path.join(tempRoot, "edits", slug);
    mkdirSync(editDir, { recursive: true });
    const alignPath = path.join(editDir, "align.json");
    const reviewPath = path.join(editDir, "review.md");

    writeFileSync(
      alignPath,
      JSON.stringify(
        {
          audio: "prepared/test.mp3",
          slug,
          mode: "align",
          fps: 30,
          reviewed: false,
          flaggedCount: 0,
          words: [
            {
              text: "shadow",
              startSec: 0,
              endSec: 0.5,
              startMs: 0,
              endMs: 500,
              startFrame: 0,
              endFrame: 15,
              flags: [],
            },
          ],
        },
        null,
        2,
      ),
      "utf8",
    );

    const cliPath = path.resolve(
      import.meta.dirname,
      "../../scripts/align-lyrics.mjs",
    );
    execFileSync(process.execPath, [cliPath, "--export-review", alignPath], {
      cwd: tempRoot,
      encoding: "utf8",
    });
    expect(existsSync(reviewPath)).toBe(true);

    const updatedMd = readFileSync(reviewPath, "utf8").replace(
      "| 1 | shadow | 0 | 15 |",
      "| 1 | shadow | 3 | 18 |",
    );
    writeFileSync(reviewPath, updatedMd, "utf8");

    execFileSync(process.execPath, [cliPath, "--apply-review", reviewPath], {
      cwd: tempRoot,
      encoding: "utf8",
    });

    const synced = JSON.parse(readFileSync(alignPath, "utf8")) as {
      reviewed: boolean;
      words: Array<{ startFrame: number; endFrame: number }>;
    };
    expect(synced.reviewed).toBe(true);
    expect(synced.words[0].startFrame).toBe(3);
    expect(synced.words[0].endFrame).toBe(18);
  });

  it("coordinates shot transitionIn flash with fxTrack strobes and uses canonical FX param keys", () => {
    const beats = makeSyntheticBeats({ fps: 30, denseKicksInDrop: true });
    const catalog = makeSyntheticCatalog();

    for (let seed = 1; seed <= 12; seed++) {
      const edit = generateEditTimeline({
        beats,
        catalog,
        style: "hard-beat-impact",
        aspect: "9:16",
        fps: 30,
        seed,
      });
      const allStrobes = [
        ...edit.fxTrack
          .filter((f) => f.type === "flash" || f.type === "impact-frame")
          .map((f) => f.startFrame),
        ...edit.shots
          .filter((s) => s.transitionIn.type === "flash")
          .map((s) => s.startFrame),
      ].sort((a, b) => a - b);

      for (let i = 0; i <= allStrobes.length - 3; i++) {
        expect(allStrobes[i + 2] - allStrobes[i]).toBeGreaterThanOrEqual(30);
      }
    }

    const cine = generateEditTimeline({
      beats,
      catalog,
      style: "cinematic-typo",
      aspect: "9:16",
      fps: 30,
      seed: 1,
    });
    const letterbox = cine.fxTrack.find((f) => f.type === "letterbox");
    expect(letterbox?.params.barRatio).toBeGreaterThan(0);

    const vel = generateEditTimeline({
      beats,
      catalog,
      style: "velocity-flow",
      aspect: "9:16",
      fps: 30,
      seed: 1,
    });
    const pulse = vel.fxTrack.find((f) => f.type === "vignette-pulse");
    expect(pulse?.params.intensity).toBeGreaterThan(0);
  });
});
