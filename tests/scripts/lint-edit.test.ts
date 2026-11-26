import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { generateEditTimeline } from "../../scripts/gen-edit.mjs";
import { lintEditTimeline } from "../../scripts/lint-edit.mjs";
import { computeMinSafeScale } from "../../src/engine/timing.ts";
import type {
  BeatsData,
  ClipCatalog,
  EditTimeline,
  StylePackId,
} from "../../src/engine/types.ts";

const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeTempDir(prefix = "lint-edit-test-"): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeSyntheticBeats(fps: 24 | 30 | 60 = 30): BeatsData {
  const durationSec = 6;
  const totalFrames = durationSec * fps;
  const dropStartFrame = 2 * fps;
  const outroStartFrame = 4 * fps;

  const beats: BeatsData["beats"] = [];
  for (let t = 0.5; t < 2; t += 0.5) {
    beats.push({
      frame: Math.round(t * fps),
      timeSec: t,
      strength: 0.65,
      kind: "onset",
    });
  }
  beats.push({
    frame: dropStartFrame,
    timeSec: 2,
    strength: 1.0,
    kind: "drop",
  });
  for (let t = 2.25; t < 4; t += 0.25) {
    beats.push({
      frame: Math.round(t * fps),
      timeSec: t,
      strength: 0.9,
      kind: "kick",
    });
  }
  for (let t = 4.0; t < durationSec; t += 0.5) {
    beats.push({
      frame: Math.round(t * fps),
      timeSec: t,
      strength: 0.55,
      kind: "snare",
    });
  }

  return {
    slug: "lint-demo",
    audioSrc: "prepared/lint-demo.mp3",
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

function makeSyntheticCatalog(): ClipCatalog {
  return {
    slug: "lint-demo",
    generatedAt: "2026-11-26T00:00:00.000Z",
    clips: [
      {
        id: "clip_001",
        sourcePath: "assets/raw/a.mp4",
        inSec: 0,
        outSec: 5,
        durationSec: 5,
        width: 1920,
        height: 1080,
        fps: 24,
        motionScore: 0.25,
        brightness: 0.5,
        focalPoint: { x: 0.5, y: 0.4 },
        thumbnailIndex: 0,
      },
      {
        id: "clip_002",
        sourcePath: "assets/raw/b.mp4",
        inSec: 0,
        outSec: 5,
        durationSec: 5,
        width: 1920,
        height: 1080,
        fps: 24,
        motionScore: 0.9,
        brightness: 0.55,
        focalPoint: { x: 0.5, y: 0.4 },
        thumbnailIndex: 1,
      },
    ],
  };
}

function makeMinimalValidTimeline(opts?: {
  fps?: 24 | 30 | 60;
  style?: StylePackId;
  aspect?: "9:16" | "16:9" | "4:3" | "1:1";
}): EditTimeline {
  const fps = opts?.fps ?? 30;
  const style = opts?.style ?? "hard-beat-impact";
  const aspect = opts?.aspect ?? "9:16";
  const dims =
    aspect === "16:9"
      ? { width: 1920, height: 1080 }
      : aspect === "4:3"
        ? { width: 1440, height: 1080 }
        : aspect === "1:1"
          ? { width: 1080, height: 1080 }
          : { width: 1080, height: 1920 };

  const durationFrames = 2 * fps;
  const half = fps;

  return {
    meta: {
      slug: "minimal-edit",
      title: "Minimal Edit",
      style,
      aspect,
      width: dims.width,
      height: dims.height,
      fps,
      durationFrames,
      seed: 1,
    },
    audio: {
      src: "prepared/minimal-edit.mp3",
      volume: 0.9,
      fadeInFrames: 0,
      fadeOutFrames: 0,
      sfx: [],
    },
    shots: [
      {
        id: "shot_001",
        clipId: "clip_001",
        startFrame: 0,
        endFrame: half,
        source: { path: "assets/raw/a.mp4", inSec: 0, outSec: 2 },
        preparedSrc: "prepared/shot_001.mp4",
        preparedFrames: half + 4,
        retime: { mode: "constant", rate: 1, interpolation: "none" },
        framing: { focalX: 0.5, focalY: 0.5, scale: 1.0 },
        transitionIn: { type: "hard-cut", durationFrames: 0 },
      },
      {
        id: "shot_002",
        clipId: "clip_002",
        startFrame: half,
        endFrame: durationFrames,
        source: { path: "assets/raw/b.mp4", inSec: 0, outSec: 2 },
        preparedSrc: "prepared/shot_002.mp4",
        preparedFrames: half,
        retime: { mode: "constant", rate: 1, interpolation: "none" },
        framing: { focalX: 0.5, focalY: 0.5, scale: 1.0 },
        transitionIn: { type: "hard-cut", durationFrames: 0 },
      },
    ],
    fxTrack: [],
    textTrack: [],
  };
}

function attachMockPreparedClips(timeline: EditTimeline): EditTimeline {
  const shots = timeline.shots.map((shot, idx) => {
    const next = idx + 1 < timeline.shots.length ? timeline.shots[idx + 1] : null;
    const overlap =
      next && next.startFrame === shot.endFrame && next.transitionIn.type !== "hard-cut"
        ? next.transitionIn.durationFrames
        : 0;
    return {
      ...shot,
      preparedSrc: `prepared/${shot.id}.mp4`,
      preparedFrames: shot.endFrame - shot.startFrame + overlap,
    };
  });
  return { ...timeline, shots };
}

describe("lintEditTimeline", () => {
  it("passes with 0 errors for valid timelines from generateEditTimeline across all 3 styles", () => {
    const beats = makeSyntheticBeats(30);
    const catalog = makeSyntheticCatalog();
    const styles: StylePackId[] = [
      "velocity-flow",
      "hard-beat-impact",
      "cinematic-typo",
    ];

    for (const style of styles) {
      const timeline = attachMockPreparedClips(
        generateEditTimeline({
          beats,
          catalog,
          style,
          aspect: "9:16",
          fps: 30,
          seed: 7,
        }),
      );
      const result = lintEditTimeline(timeline, { skipFileChecks: true });
      expect(result.errors).toEqual([]);
    }
  });

  it("emits TIMELINE_GAP on gap between shots unless gap is black, and TIMELINE_OVERLAP_INVALID on overlapping shots", () => {
    const withGap = makeMinimalValidTimeline();
    withGap.shots[0].endFrame = 30;
    withGap.shots[1].startFrame = 35;

    const gapResult = lintEditTimeline(withGap, { skipFileChecks: true });
    expect(gapResult.errors.some((e) => e.code === "TIMELINE_GAP")).toBe(true);

    const deliberateGap = makeMinimalValidTimeline();
    deliberateGap.shots[0].endFrame = 30;
    deliberateGap.shots[1].startFrame = 35;
    (deliberateGap.shots[1] as unknown as { gap?: string }).gap = "black";
    const deliberateResult = lintEditTimeline(deliberateGap, { skipFileChecks: true });
    expect(deliberateResult.errors.some((e) => e.code === "TIMELINE_GAP")).toBe(false);

    const withOverlap = makeMinimalValidTimeline();
    withOverlap.shots[0].endFrame = 35;
    withOverlap.shots[1].startFrame = 30;
    const overlapResult = lintEditTimeline(withOverlap, { skipFileChecks: true });
    expect(overlapResult.errors.some((e) => e.code === "TIMELINE_OVERLAP_INVALID")).toBe(true);
  });

  it("emits CLIP_TOO_SHORT when preparedFrames is below shotFrames + outgoingOverlap unless holdLastFrame is true", () => {
    const timeline = makeMinimalValidTimeline();
    timeline.shots[1].transitionIn = { type: "zoom-in", durationFrames: 6 };
    // Shot 0 needs (30 - 0) + 6 = 36 frames
    timeline.shots[0].preparedFrames = 34;

    const shortResult = lintEditTimeline(timeline, { skipFileChecks: true });
    expect(shortResult.errors.some((e) => e.code === "CLIP_TOO_SHORT")).toBe(true);

    timeline.shots[0].holdLastFrame = true;
    const heldResult = lintEditTimeline(timeline, { skipFileChecks: true });
    expect(heldResult.errors.some((e) => e.code === "CLIP_TOO_SHORT")).toBe(false);
  });

  it("emits INSUFFICIENT_OVERSCAN_SCALE for camera shake, incoming whip, outgoing whip, or rotation when scale < minSafeScale", () => {
    // Incoming whip-left with scale 1.05
    const incomingWhip = makeMinimalValidTimeline();
    incomingWhip.shots[1].transitionIn = { type: "whip-left", durationFrames: 6 };
    incomingWhip.shots[1].framing.scale = 1.05;
    // Also give shot 0 safe scale so we isolate shot 1
    incomingWhip.shots[0].framing.scale = 1.25;
    const incomingRes = lintEditTimeline(incomingWhip, { skipFileChecks: true });
    expect(
      incomingRes.errors.some(
        (e) => e.code === "INSUFFICIENT_OVERSCAN_SCALE" && e.targetId === "shot_002",
      ),
    ).toBe(true);

    // Outgoing whip-left on shot 0 (shot 1 transitions in with whip-left)
    const outgoingWhip = makeMinimalValidTimeline();
    outgoingWhip.shots[1].transitionIn = { type: "whip-left", durationFrames: 6 };
    outgoingWhip.shots[0].framing.scale = 1.05;
    outgoingWhip.shots[1].framing.scale = 1.25;
    const outgoingRes = lintEditTimeline(outgoingWhip, { skipFileChecks: true });
    expect(
      outgoingRes.errors.some(
        (e) => e.code === "INSUFFICIENT_OVERSCAN_SCALE" && e.targetId === "shot_001",
      ),
    ).toBe(true);

    // Camera shake with scale 1.05
    const shakeTimeline = makeMinimalValidTimeline();
    shakeTimeline.shots[0].camera = {
      shake: { intensity: 18, decayFrames: 10, axis: "xy" },
    };
    shakeTimeline.shots[0].framing.scale = 1.05;
    const shakeRes = lintEditTimeline(shakeTimeline, { skipFileChecks: true });
    expect(
      shakeRes.errors.some(
        (e) => e.code === "INSUFFICIENT_OVERSCAN_SCALE" && e.targetId === "shot_001",
      ),
    ).toBe(true);

    // Rotation with scale 1.05
    const rotateTimeline = makeMinimalValidTimeline();
    rotateTimeline.shots[0].framing.rotateDeg = [-6, 6];
    rotateTimeline.shots[0].framing.scale = 1.05;
    const rotateRes = lintEditTimeline(rotateTimeline, { skipFileChecks: true });
    expect(
      rotateRes.errors.some(
        (e) => e.code === "INSUFFICIENT_OVERSCAN_SCALE" && e.targetId === "shot_001",
      ),
    ).toBe(true);

    // Passes when scale meets computeMinSafeScale
    shakeTimeline.shots[0].framing.scale = computeMinSafeScale(18, 1080, 0, false);
    const safeRes = lintEditTimeline(shakeTimeline, { skipFileChecks: true });
    expect(safeRes.errors.some((e) => e.code === "INSUFFICIENT_OVERSCAN_SCALE")).toBe(false);
  });

  it("emits STROBE_RATE_EXCEEDED when > 3 flash/impact-frame events occur within 1 second (fps frames) and passes at <= 3", () => {
    const fourEvents = makeMinimalValidTimeline({ fps: 30 });
    fourEvents.fxTrack = [
      { id: "fx_1", startFrame: 5, endFrame: 7, type: "impact-frame", params: {} },
      { id: "fx_2", startFrame: 12, endFrame: 14, type: "flash", params: {} },
      { id: "fx_3", startFrame: 20, endFrame: 22, type: "impact-frame", params: {} },
    ];
    fourEvents.shots[1].transitionIn = { type: "flash", durationFrames: 3 }; // starts at frame 30 -> inside [5, 35)
    fourEvents.shots[0].preparedFrames = 40;

    const failRes = lintEditTimeline(fourEvents, { skipFileChecks: true });
    expect(failRes.errors.some((e) => e.code === "STROBE_RATE_EXCEEDED")).toBe(true);

    const threeEvents = makeMinimalValidTimeline({ fps: 30 });
    threeEvents.fxTrack = [
      { id: "fx_1", startFrame: 5, endFrame: 7, type: "impact-frame", params: {} },
      { id: "fx_2", startFrame: 12, endFrame: 14, type: "flash", params: {} },
      { id: "fx_3", startFrame: 20, endFrame: 22, type: "impact-frame", params: {} },
    ];
    const passRes = lintEditTimeline(threeEvents, { skipFileChecks: true });
    expect(passRes.errors.some((e) => e.code === "STROBE_RATE_EXCEEDED")).toBe(false);
  });

  it("emits TEXT_OUTSIDE_SAFE_AREA for { x: 0.92, y: 0.5 } on 9:16 and passes on 16:9", () => {
    const vertical = makeMinimalValidTimeline({ aspect: "9:16" });
    vertical.textTrack = [
      {
        id: "txt_001",
        startFrame: 0,
        endFrame: 20,
        text: "OUTSIDE",
        role: "title",
        x: 0.92,
        y: 0.5,
        fontSize: 48,
        entrance: "type-snap",
        exit: "cut",
      },
    ];
    const vertRes = lintEditTimeline(vertical, { skipFileChecks: true });
    expect(vertRes.errors.some((e) => e.code === "TEXT_OUTSIDE_SAFE_AREA")).toBe(true);

    const landscape = makeMinimalValidTimeline({ aspect: "16:9" });
    landscape.textTrack = [...vertical.textTrack];
    const landRes = lintEditTimeline(landscape, { skipFileChecks: true });
    expect(landRes.errors.some((e) => e.code === "TEXT_OUTSIDE_SAFE_AREA")).toBe(false);
  });

  it("emits TEXT_OVERLAP for two overlapping quote items near { x: 0.5, y: 0.5 }", () => {
    const timeline = makeMinimalValidTimeline();
    timeline.textTrack = [
      {
        id: "txt_001",
        startFrame: 0,
        endFrame: 30,
        text: "FIRST",
        role: "quote",
        x: 0.5,
        y: 0.5,
        fontSize: 40,
        entrance: "blur-slide",
        exit: "blur-out",
      },
      {
        id: "txt_002",
        startFrame: 15,
        endFrame: 45,
        text: "SECOND",
        role: "quote",
        x: 0.55,
        y: 0.52,
        fontSize: 40,
        entrance: "blur-slide",
        exit: "blur-out",
      },
    ];
    const res = lintEditTimeline(timeline, { skipFileChecks: true });
    expect(res.errors.some((e) => e.code === "TEXT_OVERLAP")).toBe(true);

    timeline.textTrack[1].role = "title";
    const diffRoleRes = lintEditTimeline(timeline, { skipFileChecks: true });
    expect(diffRoleRes.errors.some((e) => e.code === "TEXT_OVERLAP")).toBe(false);
  });

  it("emits OFF_BEAT_CUT warning in hard-beat-impact when cut is 4 frames off beat, and omits it in cinematic-typo", () => {
    const beats = makeSyntheticBeats(30);
    // Closest beat around frame 30 is frame 30 (t=1.0). Cut at 34 is 4 frames off (tolerance=2 at 30fps).
    const hardBeat = makeMinimalValidTimeline({ style: "hard-beat-impact", fps: 30 });
    hardBeat.shots[0].endFrame = 34;
    hardBeat.shots[1].startFrame = 34;
    hardBeat.shots[0].preparedFrames = 34;

    const hardRes = lintEditTimeline(hardBeat, { beats, skipFileChecks: true });
    expect(hardRes.warnings.some((w) => w.code === "OFF_BEAT_CUT")).toBe(true);

    const cinematic = makeMinimalValidTimeline({ style: "cinematic-typo", fps: 30 });
    cinematic.shots[0].endFrame = 34;
    cinematic.shots[1].startFrame = 34;
    cinematic.shots[0].preparedFrames = 34;

    const cinRes = lintEditTimeline(cinematic, { beats, skipFileChecks: true });
    expect(cinRes.warnings.some((w) => w.code === "OFF_BEAT_CUT")).toBe(false);

    // Scaling 30fps beats into a 60fps timeline: tolerance is 4 frames at 60fps
    const at60 = makeMinimalValidTimeline({ style: "hard-beat-impact", fps: 60 });
    at60.shots[0].endFrame = 64;
    at60.shots[1].startFrame = 64;
    at60.shots[0].preparedFrames = 64;
    const within60 = lintEditTimeline(at60, { beats, skipFileChecks: true });
    expect(within60.warnings.some((w) => w.code === "OFF_BEAT_CUT")).toBe(false);

    at60.shots[0].endFrame = 65;
    at60.shots[1].startFrame = 65;
    at60.shots[0].preparedFrames = 65;
    const outside60 = lintEditTimeline(at60, { beats, skipFileChecks: true });
    expect(outside60.warnings.some((w) => w.code === "OFF_BEAT_CUT")).toBe(true);
  });

  it("emits TEXT_TOO_BRIEF for quote lasting 6 frames @ 30fps but not for punch lasting 6 frames", () => {
    const quoteTimeline = makeMinimalValidTimeline({ fps: 30 });
    quoteTimeline.textTrack = [
      {
        id: "txt_001",
        startFrame: 10,
        endFrame: 16,
        text: "BRIEF QUOTE",
        role: "quote",
        x: 0.5,
        y: 0.5,
        fontSize: 36,
        entrance: "blur-slide",
        exit: "blur-out",
      },
    ];
    const quoteRes = lintEditTimeline(quoteTimeline, { skipFileChecks: true });
    expect(quoteRes.warnings.some((w) => w.code === "TEXT_TOO_BRIEF")).toBe(true);

    const punchTimeline = makeMinimalValidTimeline({ fps: 30 });
    punchTimeline.textTrack = [
      {
        ...quoteTimeline.textTrack[0],
        role: "punch",
        text: "HIT",
      },
    ];
    const punchRes = lintEditTimeline(punchTimeline, { skipFileChecks: true });
    expect(punchRes.warnings.some((w) => w.code === "TEXT_TOO_BRIEF")).toBe(false);
  });

  it("emits TEXT_TOO_EARLY_FOR_ALIGN when caption starts 10 frames before its aligned word", () => {
    const timeline = makeMinimalValidTimeline({ fps: 30 });
    timeline.textTrack = [
      {
        id: "txt_001",
        startFrame: 20,
        endFrame: 45,
        text: "eclipse",
        role: "caption",
        x: 0.5,
        y: 0.65,
        fontSize: 40,
        entrance: "type-snap",
        exit: "cut",
      },
    ];
    const align = {
      words: [{ text: "eclipse", startFrame: 30 }],
    };

    const earlyRes = lintEditTimeline(timeline, { align, skipFileChecks: true });
    expect(earlyRes.warnings.some((w) => w.code === "TEXT_TOO_EARLY_FOR_ALIGN")).toBe(true);

    timeline.textTrack[0].startFrame = 28;
    const alignedRes = lintEditTimeline(timeline, { align, skipFileChecks: true });
    expect(alignedRes.warnings.some((w) => w.code === "TEXT_TOO_EARLY_FOR_ALIGN")).toBe(false);
  });

  it("performs real file checks when skipFileChecks is false and catches MISSING_PREPARED_CLIP, MISSING_AUDIO_FILE, and MISSING_SFX_FILE", () => {
    const tempRoot = makeTempDir();
    const publicDir = path.join(tempRoot, "public", "prepared");
    mkdirSync(publicDir, { recursive: true });

    const timeline = makeMinimalValidTimeline();
    timeline.audio.sfx = [
      { id: "sfx_001", src: "prepared/sfx/whoosh.wav", startFrame: 15, volume: 0.8 },
    ];

    const missingRes = lintEditTimeline(timeline, {
      repoRoot: tempRoot,
      skipFileChecks: false,
    });
    expect(missingRes.errors.some((e) => e.code === "MISSING_PREPARED_CLIP")).toBe(true);
    expect(missingRes.errors.some((e) => e.code === "MISSING_AUDIO_FILE")).toBe(true);
    expect(missingRes.errors.some((e) => e.code === "MISSING_SFX_FILE")).toBe(true);

    // Create all referenced files on disk under tempRoot/public/
    mkdirSync(path.join(publicDir, "sfx"), { recursive: true });
    writeFileSync(path.join(tempRoot, "public", timeline.audio.src), "audio");
    writeFileSync(path.join(tempRoot, "public", timeline.audio.sfx[0].src), "sfx");
    for (const shot of timeline.shots) {
      writeFileSync(path.join(tempRoot, "public", shot.preparedSrc!), "clip");
    }

    const okRes = lintEditTimeline(timeline, {
      repoRoot: tempRoot,
      skipFileChecks: false,
    });
    expect(okRes.errors).toEqual([]);
  });

  it("CLI exits 0 when valid (including --beats/--align warnings) and exits 1 when errors are present", () => {
    const tempRoot = makeTempDir();
    const editPath = path.join(tempRoot, "edit.resolved.json");
    const beatsPath = path.join(tempRoot, "beats.json");
    const alignPath = path.join(tempRoot, "align.json");
    const validTimeline = makeMinimalValidTimeline();
    validTimeline.textTrack = [
      {
        id: "txt_001",
        startFrame: 20,
        endFrame: 45,
        text: "eclipse",
        role: "caption",
        x: 0.5,
        y: 0.65,
        fontSize: 40,
        entrance: "type-snap",
        exit: "cut",
      },
    ];
    writeFileSync(editPath, JSON.stringify(validTimeline, null, 2), "utf8");
    writeFileSync(beatsPath, JSON.stringify(makeSyntheticBeats(30), null, 2), "utf8");
    writeFileSync(
      alignPath,
      JSON.stringify({ words: [{ text: "eclipse", startFrame: 30 }] }, null, 2),
      "utf8",
    );

    const scriptPath = path.resolve(process.cwd(), "scripts/lint-edit.mjs");
    const okStdout = execFileSync(
      process.execPath,
      [
        scriptPath,
        "--edit",
        editPath,
        "--beats",
        beatsPath,
        "--align",
        alignPath,
        "--skip-file-checks",
      ],
      { encoding: "utf8" },
    );
    expect(okStdout).toMatch(/0 error/i);
    expect(okStdout).toMatch(/1 warning/i);

    const brokenTimeline = makeMinimalValidTimeline();
    brokenTimeline.shots[0].endFrame = 25;
    brokenTimeline.shots[1].startFrame = 35;
    writeFileSync(editPath, JSON.stringify(brokenTimeline, null, 2), "utf8");

    let exitCode = 0;
    let combinedOutput = "";
    try {
      execFileSync(
        process.execPath,
        [scriptPath, "--edit", editPath, "--skip-file-checks"],
        { encoding: "utf8" },
      );
    } catch (err) {
      const execErr = err as { status?: number; stdout?: string; stderr?: string };
      exitCode = execErr.status ?? 0;
      combinedOutput = `${execErr.stdout ?? ""}\n${execErr.stderr ?? ""}`;
    }
    expect(exitCode).toBe(1);
    expect(combinedOutput).toContain("TIMELINE_GAP");
  });
});
