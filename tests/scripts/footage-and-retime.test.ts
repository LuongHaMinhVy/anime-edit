import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { ClipCatalog, EditTimeline } from "../../src/engine/types.ts";
import { probeMedia, runFfmpeg } from "../../scripts/lib/ffmpeg.mjs";
import { indexClips } from "../../scripts/index-clips.mjs";
import { detectScenes } from "../../scripts/detect-scenes.mjs";
import { getRetimeAdapter } from "../../scripts/lib/retime/index.mjs";
import { prepareEditClips } from "../../scripts/prep-clips.mjs";

function makeSolidOrTestClip(
  outPath: string,
  {
    source = "testsrc2",
    durationSec = 2,
    fps = 30,
    size = "320x240",
    withAudio = false,
  }: {
    source?: string;
    durationSec?: number;
    fps?: number;
    size?: string;
    withAudio?: boolean;
  } = {},
): void {
  mkdirSync(path.dirname(outPath), { recursive: true });
  const sep = source.includes("=") ? ":" : "=";
  const args = [
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `${source}${sep}s=${size}:r=${fps}:d=${durationSec}`,
  ];
  if (withAudio) {
    args.push("-f", "lavfi", "-i", `sine=frequency=440:duration=${durationSec}`);
  }
  args.push("-c:v", "libx264", "-pix_fmt", "yuv420p");
  if (withAudio) {
    args.push("-c:a", "aac", "-shortest");
  }
  args.push(outPath);
  runFfmpeg(args);
}

function make10BitVideo(outPath: string, durationSec = 2.0): void {
  mkdirSync(path.dirname(outPath), { recursive: true });
  runFfmpeg([
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `testsrc2=s=320x240:r=24:d=${durationSec}`,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p10le",
    outPath,
  ]);
}

function makeThreeColorVideo(
  outPath: string,
  durations: [number, number, number] = [1, 1, 1],
): void {
  mkdirSync(path.dirname(outPath), { recursive: true });
  runFfmpeg([
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `color=c=red:s=320x240:r=24:d=${durations[0]}`,
    "-f",
    "lavfi",
    "-i",
    `color=c=blue:s=320x240:r=24:d=${durations[1]}`,
    "-f",
    "lavfi",
    "-i",
    `color=c=green:s=320x240:r=24:d=${durations[2]}`,
    "-filter_complex",
    "[0:v][1:v][2:v]concat=n=3:v=1:a=0",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    outPath,
  ]);
}

function makeSubtitleMuxedVideo(outPath: string, durationSec = 2.5): void {
  const dir = path.dirname(outPath);
  mkdirSync(dir, { recursive: true });
  const srtPath = path.join(dir, "subs.srt");
  writeFileSync(
    srtPath,
    "1\n00:00:00,000 --> 00:00:02,000\nSample soft subtitle\n",
    "utf8",
  );
  runFfmpeg([
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `testsrc2=s=320x240:r=24:d=${durationSec}`,
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=220:duration=${durationSec}`,
    "-i",
    srtPath,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-c:s",
    "mov_text",
    "-t",
    String(durationSec),
    outPath,
  ]);
}

function probeVideoStreams(filePath: string): {
  streams: Array<{
    codec_type: string;
    pix_fmt?: string;
    avg_frame_rate?: string;
    r_frame_rate?: string;
    nb_read_frames?: string;
  }>;
} {
  const raw = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-count_frames",
      "-show_entries",
      "stream=codec_type,pix_fmt,avg_frame_rate,r_frame_rate,nb_read_frames",
      "-print_format",
      "json",
      filePath,
    ],
    { encoding: "utf8" },
  );
  return JSON.parse(raw) as {
    streams: Array<{
      codec_type: string;
      pix_fmt?: string;
      avg_frame_rate?: string;
      r_frame_rate?: string;
      nb_read_frames?: string;
    }>;
  };
}

function assertValidPng(filePath: string): void {
  expect(existsSync(filePath)).toBe(true);
  const buf = readFileSync(filePath);
  expect(buf.length).toBeGreaterThan(100);
  expect(buf.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  );
}

function makeBaseTimeline(
  slug: string,
  shots: EditTimeline["shots"],
  sfx: EditTimeline["audio"]["sfx"] = [],
): EditTimeline {
  const durationFrames = shots.reduce(
    (max, shot) => Math.max(max, shot.endFrame),
    1,
  );
  return {
    meta: {
      slug,
      title: "Test Edit",
      style: "velocity-flow",
      aspect: "9:16",
      width: 1080,
      height: 1920,
      fps: 30,
      durationFrames,
      seed: 42,
    },
    audio: {
      src: `prepared/${slug}.mp3`,
      volume: 0.92,
      fadeInFrames: 0,
      fadeOutFrames: 0,
      sfx,
    },
    shots,
    fxTrack: [],
    textTrack: [],
  };
}

describe("dual footage ingestion", () => {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "anime-edit-ingest-"));

  afterAll(() => {
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it("indexClips scans clips recursively, writes ClipCatalog JSON, and generates contact sheet PNG", () => {
    const clipsDir = path.join(tempRoot, "assets", "scenepack");
    makeSolidOrTestClip(path.join(clipsDir, "b-clip.mp4"), {
      source: "testsrc2",
      durationSec: 1.5,
      fps: 24,
      size: "320x240",
    });
    makeSolidOrTestClip(path.join(clipsDir, "nested", "a-clip.mp4"), {
      source: "color=c=white",
      durationSec: 1.2,
      fps: 30,
      size: "320x240",
    });

    const slug = "ingest-folder";
    const catalog = indexClips({
      dir: clipsDir,
      slug,
      repoRoot: tempRoot,
    });

    const catalogPath = path.join(tempRoot, "edits", slug, "clips.catalog.json");
    const sheetPath = path.join(tempRoot, "out", "catalog", `${slug}.png`);

    expect(existsSync(catalogPath)).toBe(true);
    assertValidPng(sheetPath);

    const parsed = JSON.parse(readFileSync(catalogPath, "utf8")) as ClipCatalog;
    expect(parsed).toEqual(catalog);
    expect(parsed.slug).toBe(slug);
    expect(parsed.clips).toHaveLength(2);

    expect(parsed.clips[0].id).toBe("clip_001");
    expect(parsed.clips[1].id).toBe("clip_002");
    expect(parsed.clips[0].sourcePath).toContain("b-clip.mp4");
    expect(parsed.clips[1].sourcePath).toContain("a-clip.mp4");

    for (let i = 0; i < parsed.clips.length; i++) {
      const clip = parsed.clips[i];
      expect(clip.focalPoint).toEqual({ x: 0.5, y: 0.4 });
      expect(clip.inSec).toBe(0);
      expect(clip.outSec).toBeGreaterThan(1.0);
      expect(clip.durationSec).toBeGreaterThan(1.0);
      expect(clip.width).toBe(320);
      expect(clip.height).toBe(240);
      expect(clip.fps).toBeGreaterThan(20);
      expect(clip.motionScore).toBeGreaterThanOrEqual(0);
      expect(clip.motionScore).toBeLessThanOrEqual(1);
      expect(clip.brightness).toBeGreaterThanOrEqual(0);
      expect(clip.brightness).toBeLessThanOrEqual(1);
      expect(clip.thumbnailIndex).toBe(i);
    }

    // Moving testsrc2 should have higher motionScore than solid white frame
    expect(parsed.clips[0].motionScore).toBeGreaterThan(
      parsed.clips[1].motionScore,
    );
    expect(parsed.clips[1].brightness).toBeGreaterThan(0.9);
    expect(parsed.clips[1].mood).toBe("bright");
    expect(["bright", "dark"]).toContain(parsed.clips[0].mood);
  });

  it("detectScenes detects >= 2 scenes on a 3-color concatenated video and writes catalog + contact sheet", () => {
    const rawVideo = path.join(tempRoot, "assets", "raw", "three-colors.mp4");
    makeThreeColorVideo(rawVideo);

    const slug = "ingest-scenes";
    const catalog = detectScenes({
      input: rawVideo,
      slug,
      threshold: 12,
      minSec: 0.4,
      repoRoot: tempRoot,
    });

    const catalogPath = path.join(tempRoot, "edits", slug, "clips.catalog.json");
    const sheetPath = path.join(tempRoot, "out", "catalog", `${slug}.png`);

    expect(existsSync(catalogPath)).toBe(true);
    assertValidPng(sheetPath);

    const parsed = JSON.parse(readFileSync(catalogPath, "utf8")) as ClipCatalog;
    expect(parsed).toEqual(catalog);
    expect(parsed.clips.length).toBeGreaterThanOrEqual(2);

    for (let i = 0; i < parsed.clips.length; i++) {
      const clip = parsed.clips[i];
      expect(clip.id).toBe(`clip_${String(i + 1).padStart(3, "0")}`);
      expect(clip.focalPoint).toEqual({ x: 0.5, y: 0.4 });
      expect(clip.durationSec).toBeGreaterThanOrEqual(0.4);
      expect(clip.outSec).toBeGreaterThan(clip.inSec);
      expect(clip.motionScore).toBeGreaterThanOrEqual(0);
      expect(clip.motionScore).toBeLessThanOrEqual(1);
      expect(clip.brightness).toBeGreaterThanOrEqual(0);
      expect(clip.brightness).toBeLessThanOrEqual(1);
      expect(clip.thumbnailIndex).toBe(i);
    }
  });

  it("detectScenes filters out segments shorter than minSec", () => {
    const rawVideo = path.join(tempRoot, "assets", "raw", "short-flash.mp4");
    makeThreeColorVideo(rawVideo, [1.0, 0.2, 1.0]);

    const catalog = detectScenes({
      input: rawVideo,
      slug: "ingest-filtered",
      threshold: 12,
      minSec: 0.4,
      repoRoot: tempRoot,
    });

    expect(catalog.clips).toHaveLength(2);
    for (const clip of catalog.clips) {
      expect(clip.durationSec).toBeGreaterThanOrEqual(0.4);
    }
  });
});

describe("retime adapters", () => {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "anime-edit-retime-"));

  afterAll(() => {
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it("resolves none and minterpolate adapters and throws explicitly for rife (Review Focus #4)", async () => {
    const pts = getRetimeAdapter("none");
    expect(pts.name).toBe("ffmpeg-pts");
    expect(await pts.isAvailable()).toBe(true);

    const minterp = getRetimeAdapter("minterpolate");
    expect(minterp.name).toBe("ffmpeg-minterpolate");
    expect(await minterp.isAvailable()).toBe(true);

    expect(() => getRetimeAdapter("rife")).toThrow(
      /Retime interpolation 'rife' is not installed in v1/i,
    );

    expect(() =>
      // @ts-expect-error testing invalid runtime interpolation value
      getRetimeAdapter("unknown-adapter"),
    ).toThrow(/unsupported/i);
  });

  it("minterpolate adapter slows down source footage cleanly to target CFR and yuv420p", async () => {
    const src = path.join(tempRoot, "src.mp4");
    const out = path.join(tempRoot, "out-minterp.mp4");
    makeSolidOrTestClip(src, {
      source: "testsrc2",
      durationSec: 1.5,
      fps: 24,
      size: "320x240",
    });

    const adapter = getRetimeAdapter("minterpolate");
    const result = await adapter.buildClip({
      inputPath: src,
      inSec: 0,
      outSec: 1.2,
      targetFps: 60,
      targetFrames: 100,
      retime: {
        mode: "constant",
        rate: 0.5,
        interpolation: "minterpolate",
      },
      outputPath: out,
    });

    expect(existsSync(out)).toBe(true);
    expect(result.actualFrames).toBeGreaterThanOrEqual(120);
    const streams = probeVideoStreams(out).streams;
    expect(streams).toHaveLength(1);
    expect(streams[0].pix_fmt).toBe("yuv420p");
    expect(streams[0].avg_frame_rate).toBe("60/1");
  });
});

describe("prep-clips bake and cache pipeline", () => {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "anime-edit-prep-clips-"));

  afterAll(() => {
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it("bakes constant and velocity-curve shots to CFR yuv420p, strips audio/subs, copies SFX, and hits hash cache", async () => {
    const slug = "prep-happy";
    const clipA = path.join(tempRoot, "assets", "raw", "clip-a.mp4");
    const clipB = path.join(tempRoot, "assets", "raw", "clip-b.mp4");
    const sfxSrc = path.join(tempRoot, "assets", "sfx", "whoosh.wav");

    makeSubtitleMuxedVideo(clipA, 2.5);
    makeSolidOrTestClip(clipB, {
      source: "testsrc2",
      durationSec: 2.5,
      fps: 24,
      withAudio: true,
    });
    mkdirSync(path.dirname(sfxSrc), { recursive: true });
    runFfmpeg([
      "-y",
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=600:duration=0.3",
      sfxSrc,
    ]);

    const editDir = path.join(tempRoot, "edits", slug);
    mkdirSync(editDir, { recursive: true });
    const editPath = path.join(editDir, "edit.json");

    const timeline = makeBaseTimeline(
      slug,
      [
        {
          id: "shot_001",
          clipId: "clip_001",
          startFrame: 0,
          endFrame: 30,
          source: { path: "assets/raw/clip-a.mp4", inSec: 0, outSec: 1.5 },
          retime: { mode: "constant", rate: 1.0, interpolation: "none" },
          framing: { focalX: 0.5, focalY: 0.4, scale: 1.2 },
          transitionIn: { type: "hard-cut", durationFrames: 0 },
        },
        {
          id: "shot_002",
          clipId: "clip_002",
          startFrame: 30,
          endFrame: 60,
          source: { path: "assets/raw/clip-b.mp4", inSec: 0, outSec: 1.5 },
          retime: {
            mode: "velocity",
            curve: [
              { t: 0, speed: 1.6 },
              { t: 0.35, speed: 0.45 },
              { t: 0.75, speed: 0.5 },
              { t: 1, speed: 1.8 },
            ],
            interpolation: "none",
          },
          framing: { focalX: 0.5, focalY: 0.4, scale: 1.2 },
          transitionIn: { type: "whip-left", durationFrames: 6 },
        },
      ],
      [
        {
          id: "sfx_1",
          src: "assets/sfx/whoosh.wav",
          startFrame: 28,
          volume: 0.85,
        },
      ],
    );

    const originalJson = `${JSON.stringify(timeline, null, 2)}\n`;
    writeFileSync(editPath, originalJson, "utf8");

    const resolved = await prepareEditClips(editPath, {
      force: false,
      repoRoot: tempRoot,
    });

    const resolvedPath = path.join(editDir, "edit.resolved.json");
    expect(existsSync(resolvedPath)).toBe(true);
    // edit.json must remain untouched
    expect(readFileSync(editPath, "utf8")).toBe(originalJson);

    const parsedResolved = JSON.parse(
      readFileSync(resolvedPath, "utf8"),
    ) as EditTimeline;
    expect(parsedResolved).toEqual(resolved);

    // Check SFX copied into public/prepared/sfx/
    const copiedSfx = path.join(tempRoot, "public", "prepared", "sfx", "whoosh.wav");
    expect(existsSync(copiedSfx)).toBe(true);
    expect(resolved.audio.sfx[0].src).toBe("prepared/sfx/whoosh.wav");

    // Check both shots baked cleanly to CFR 30fps, yuv420p, video-only (no audio, no subtitles)
    const bakedMtimes: number[] = [];
    for (const shot of resolved.shots) {
      expect(shot.preparedSrc).toMatch(/^prepared\/[0-9a-f]{12}\.mp4$/);
      expect(shot.preparedFrames).toBeGreaterThanOrEqual(
        shot.endFrame - shot.startFrame,
      );
      const bakedAbs = path.join(tempRoot, "public", shot.preparedSrc!);
      expect(existsSync(bakedAbs)).toBe(true);
      bakedMtimes.push(statSync(bakedAbs).mtimeMs);

      const probe = probeMedia(bakedAbs);
      expect(probe.fps).toBeCloseTo(30, 1);
      expect(probe.hasAudio).toBe(false);

      const streams = probeVideoStreams(bakedAbs).streams;
      expect(streams).toHaveLength(1);
      expect(streams[0].codec_type).toBe("video");
      expect(streams[0].pix_fmt).toBe("yuv420p");
    }

    // Second run without force should hit hash cache and keep mtime unchanged
    await new Promise((r) => setTimeout(r, 30));
    await prepareEditClips(editPath, { force: false, repoRoot: tempRoot });
    for (let i = 0; i < resolved.shots.length; i++) {
      const bakedAbs = path.join(tempRoot, "public", resolved.shots[i].preparedSrc!);
      expect(statSync(bakedAbs).mtimeMs).toBe(bakedMtimes[i]);
    }

    // force: true re-bakes and updates file mtime
    await new Promise((r) => setTimeout(r, 30));
    await prepareEditClips(editPath, { force: true, repoRoot: tempRoot });
    for (let i = 0; i < resolved.shots.length; i++) {
      const bakedAbs = path.join(tempRoot, "public", resolved.shots[i].preparedSrc!);
      expect(statSync(bakedAbs).mtimeMs).toBeGreaterThan(bakedMtimes[i]);
    }
  });

  it("normalizes 10-bit yuv420p10le source sliced from inSec > 0 to 8-bit yuv420p CFR", async () => {
    const slug = "prep-10bit";
    const clip10Bit = path.join(tempRoot, "assets", "raw", "tenbit.mp4");
    make10BitVideo(clip10Bit, 2.5);

    const editDir = path.join(tempRoot, "edits", slug);
    mkdirSync(editDir, { recursive: true });
    const editPath = path.join(editDir, "edit.json");

    const timeline = makeBaseTimeline(slug, [
      {
        id: "shot_10bit",
        clipId: "clip_001",
        startFrame: 0,
        endFrame: 24,
        source: { path: "assets/raw/tenbit.mp4", inSec: 0.5, outSec: 1.75 },
        retime: { mode: "constant", rate: 1.0, interpolation: "none" },
        framing: { focalX: 0.5, focalY: 0.4, scale: 1.15 },
        transitionIn: { type: "hard-cut", durationFrames: 0 },
      },
    ]);
    timeline.meta.fps = 24;
    writeFileSync(editPath, JSON.stringify(timeline, null, 2), "utf8");

    const resolved = await prepareEditClips(editPath, {
      force: false,
      repoRoot: tempRoot,
    });
    const bakedAbs = path.join(
      tempRoot,
      "public",
      resolved.shots[0].preparedSrc!,
    );
    const streams = probeVideoStreams(bakedAbs).streams;
    expect(streams).toHaveLength(1);
    expect(streams[0].pix_fmt).toBe("yuv420p");
    expect(streams[0].avg_frame_rate).toBe("24/1");
    expect(resolved.shots[0].preparedFrames).toBeGreaterThanOrEqual(24);
  });

  it("throws hard error when baked frames < requiredFrames including outgoing transition overlap unless holdLastFrame is true (Review Focus #1)", async () => {
    const slug = "prep-short-overlap";
    const clipShort = path.join(tempRoot, "assets", "raw", "short-1s.mp4");
    const clipLong = path.join(tempRoot, "assets", "raw", "long-2s.mp4");

    makeSolidOrTestClip(clipShort, { durationSec: 1.0, fps: 30 });
    makeSolidOrTestClip(clipLong, { durationSec: 2.0, fps: 30 });

    const editDir = path.join(tempRoot, "edits", slug);
    mkdirSync(editDir, { recursive: true });
    const editPath = path.join(editDir, "edit.json");

    // shot_short is 30 frames (0..30), next shot starts at 30 with 6-frame whip-left -> requiredFrames = 36
    // Source [0, 1.0] at 1x yields ~30 frames < 36 -> MUST fail hard!
    const shortTimeline = makeBaseTimeline(slug, [
      {
        id: "shot_short",
        clipId: "clip_001",
        startFrame: 0,
        endFrame: 30,
        source: { path: "assets/raw/short-1s.mp4", inSec: 0, outSec: 1.0 },
        retime: { mode: "constant", rate: 1.0, interpolation: "none" },
        framing: { focalX: 0.5, focalY: 0.4, scale: 1.2 },
        transitionIn: { type: "hard-cut", durationFrames: 0 },
      },
      {
        id: "shot_next",
        clipId: "clip_002",
        startFrame: 30,
        endFrame: 60,
        source: { path: "assets/raw/long-2s.mp4", inSec: 0, outSec: 1.5 },
        retime: { mode: "constant", rate: 1.0, interpolation: "none" },
        framing: { focalX: 0.5, focalY: 0.4, scale: 1.2 },
        transitionIn: { type: "whip-left", durationFrames: 6 },
      },
    ]);

    writeFileSync(editPath, JSON.stringify(shortTimeline, null, 2), "utf8");

    await expect(
      prepareEditClips(editPath, { force: false, repoRoot: tempRoot }),
    ).rejects.toThrow(/shot_short.*30.*36|requiredFrames/i);

    // Setting holdLastFrame: true allows it explicitly
    shortTimeline.shots[0].holdLastFrame = true;
    writeFileSync(editPath, JSON.stringify(shortTimeline, null, 2), "utf8");

    const resolved = await prepareEditClips(editPath, {
      force: false,
      repoRoot: tempRoot,
    });
    expect(resolved.shots[0].preparedFrames).toBe(30);
  });

  it("throws explicit error in prepareEditClips when interpolation is 'rife' without silent downgrade (Review Focus #4)", async () => {
    const slug = "prep-rife-error";
    const clip = path.join(tempRoot, "assets", "raw", "rife-src.mp4");
    makeSolidOrTestClip(clip, { durationSec: 1.5, fps: 30 });

    const editDir = path.join(tempRoot, "edits", slug);
    mkdirSync(editDir, { recursive: true });
    const editPath = path.join(editDir, "edit.json");

    const rifeTimeline = makeBaseTimeline(slug, [
      {
        id: "shot_rife",
        clipId: "clip_001",
        startFrame: 0,
        endFrame: 30,
        source: { path: "assets/raw/rife-src.mp4", inSec: 0, outSec: 1.5 },
        retime: { mode: "constant", rate: 0.5, interpolation: "rife" },
        framing: { focalX: 0.5, focalY: 0.4, scale: 1.15 },
        transitionIn: { type: "hard-cut", durationFrames: 0 },
      },
    ]);

    writeFileSync(editPath, JSON.stringify(rifeTimeline, null, 2), "utf8");

    await expect(
      prepareEditClips(editPath, { force: false, repoRoot: tempRoot }),
    ).rejects.toThrow(/rife/i);
  });

  it("prints CLI help cleanly for index-clips, detect-scenes, and prep-clips", () => {
    for (const [scriptRel, expectedFlag] of [
      ["../../scripts/index-clips.mjs", "--dir"],
      ["../../scripts/detect-scenes.mjs", "--input"],
      ["../../scripts/prep-clips.mjs", "--edit"],
    ]) {
      const cliPath = path.resolve(import.meta.dirname, scriptRel);
      const out = execFileSync(process.execPath, [cliPath, "--help"], {
        encoding: "utf8",
      });
      expect(out).toContain(expectedFlag);
    }
  });
});
