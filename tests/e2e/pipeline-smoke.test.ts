import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { generateEditTimeline } from "../../scripts/gen-edit.mjs";
import { indexClips } from "../../scripts/index-clips.mjs";
import { probeMedia, runFfmpeg } from "../../scripts/lib/ffmpeg.mjs";
import { lintEditTimeline } from "../../scripts/lint-edit.mjs";
import { prepAudio } from "../../scripts/prep-audio.mjs";
import { prepareEditClips } from "../../scripts/prep-clips.mjs";

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const REMOTION_CLI = path.join(
  REPO_ROOT,
  "node_modules",
  "@remotion",
  "cli",
  "remotion-cli.js",
);
const SLUG = "e2e-smoke-test";

const tempRawDir = mkdtempSync(path.join(os.tmpdir(), "anime-edit-e2e-"));
const createdPreparedFiles: string[] = [];

function synthesizeAudioWav(outPath: string): void {
  // 2 seconds: quiet 0.8s intro + 1.2s rhythmic 120 BPM bass kicks (80Hz bursts)
  runFfmpeg([
    "-y",
    "-f",
    "lavfi",
    "-i",
    "aevalsrc='if(lt(t,0.8),0.04*sin(2*PI*220*t),0.55*sin(2*PI*80*t)*exp(-14*mod(t,0.5)))':s=48000:d=2.0",
    "-ac",
    "2",
    outPath,
  ]);
}

function synthesizeClipMp4(outPath: string, hueColor: string): void {
  runFfmpeg([
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=640x360:rate=30:duration=2.5",
    "-vf",
    `drawbox=x=0:y=0:w=iw:h=40:color=${hueColor}@0.8:t=fill`,
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    "-an",
    outPath,
  ]);
}

async function countVideoFrames(videoPath: string): Promise<number> {
  const { stdout } = await execFileAsync(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-count_frames",
      "-show_entries",
      "stream=nb_read_frames,nb_frames",
      "-of",
      "json",
      videoPath,
    ],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(stdout) as {
    streams?: Array<{ nb_read_frames?: string; nb_frames?: string }>;
  };
  const stream = parsed.streams?.[0];
  return Number(stream?.nb_read_frames ?? stream?.nb_frames ?? "0");
}

describe("end-to-end synthetic anime edit render pipeline", () => {
  afterAll(() => {
    rmSync(tempRawDir, { recursive: true, force: true });
    rmSync(path.join(REPO_ROOT, "edits", SLUG), { recursive: true, force: true });
    rmSync(path.join(REPO_ROOT, "out", "catalog", `${SLUG}.png`), { force: true });
    rmSync(path.join(REPO_ROOT, "out", "qa", `${SLUG}-overview.png`), { force: true });
    rmSync(path.join(REPO_ROOT, "out", "qa", `${SLUG}-transitions.png`), { force: true });
    rmSync(path.join(REPO_ROOT, "out", `${SLUG}-still.png`), { force: true });
    rmSync(path.join(REPO_ROOT, "out", `${SLUG}.mp4`), { force: true });
    rmSync(path.join(REPO_ROOT, "public", "prepared", `${SLUG}.mp3`), { force: true });
    for (const filePath of createdPreparedFiles) {
      rmSync(filePath, { force: true });
    }
  });

  it("runs prep:audio -> index:clips -> gen:edit -> prep:clips -> lint:edit -> Remotion still & MP4 -> QA scripts", async () => {
    const audioInput = path.join(tempRawDir, "track.wav");
    const clipsDir = path.join(tempRawDir, "clips");
    mkdirSync(clipsDir, { recursive: true });

    synthesizeAudioWav(audioInput);
    synthesizeClipMp4(path.join(clipsDir, "scene_01.mp4"), "red");
    synthesizeClipMp4(path.join(clipsDir, "scene_02.mp4"), "blue");
    synthesizeClipMp4(path.join(clipsDir, "scene_03.mp4"), "green");

    // 1. prep:audio
    const beats = prepAudio({
      input: audioInput,
      slug: SLUG,
      fps: 30,
      repoRoot: REPO_ROOT,
    });
    expect(beats.totalFrames).toBeGreaterThanOrEqual(55);

    // 2. index:clips
    const catalog = indexClips({
      dir: clipsDir,
      slug: SLUG,
      repoRoot: REPO_ROOT,
    });
    expect(catalog.clips).toHaveLength(3);

    // 3. gen:edit
    const edit = generateEditTimeline({
      beats,
      catalog,
      style: "hard-beat-impact",
      aspect: "9:16",
      fps: 30,
      title: "E2E SMOKE",
      seed: 7,
    });
    const editPath = path.join(REPO_ROOT, "edits", SLUG, "edit.json");
    writeFileSync(editPath, `${JSON.stringify(edit, null, 2)}\n`, "utf8");

    // 4. prep:clips
    const resolved = await prepareEditClips(editPath, { repoRoot: REPO_ROOT });
    for (const shot of resolved.shots) {
      if (shot.preparedSrc) {
        createdPreparedFiles.push(path.join(REPO_ROOT, "public", shot.preparedSrc));
      }
    }

    // 5. lint:edit (0 errors)
    const lint = lintEditTimeline(resolved, {
      repoRoot: REPO_ROOT,
      beats,
      skipFileChecks: false,
    });
    expect(lint.errors).toEqual([]);

    const resolvedPath = path.join(REPO_ROOT, "edits", SLUG, "edit.resolved.json");
    const stillPath = path.join(REPO_ROOT, "out", `${SLUG}-still.png`);
    const videoPath = path.join(REPO_ROOT, "out", `${SLUG}.mp4`);

    // 6. Remotion still + full MP4 render (async so Vitest RPC stays responsive)
    await execFileAsync(
      process.execPath,
      [
        REMOTION_CLI,
        "still",
        "src/index.ts",
        "AnimeEditVertical",
        stillPath,
        "--frame=15",
        `--props=${resolvedPath}`,
      ],
      { cwd: REPO_ROOT, maxBuffer: 32 * 1024 * 1024 },
    );
    expect(existsSync(stillPath)).toBe(true);
    expect(statSync(stillPath).size).toBeGreaterThan(1024);

    await execFileAsync(
      process.execPath,
      [
        REMOTION_CLI,
        "render",
        "src/index.ts",
        "AnimeEditVertical",
        videoPath,
        `--props=${resolvedPath}`,
        "--log=error",
      ],
      { cwd: REPO_ROOT, maxBuffer: 32 * 1024 * 1024 },
    );
    expect(existsSync(videoPath)).toBe(true);

    // 7. Stream & frame-count verification via ffprobe
    const probed = probeMedia(videoPath);
    expect(probed.width).toBe(1080);
    expect(probed.height).toBe(1920);
    expect(probed.hasAudio).toBe(true);
    expect(await countVideoFrames(videoPath)).toBe(resolved.meta.durationFrames);

    // 8. Visual QA & loudness scripts
    const overviewPng = path.join(REPO_ROOT, "out", "qa", `${SLUG}-overview.png`);
    const transitionsPng = path.join(REPO_ROOT, "out", "qa", `${SLUG}-transitions.png`);

    await execFileAsync(
      process.execPath,
      [
        path.join(REPO_ROOT, "scripts", "qa", "contact-sheet.mjs"),
        videoPath,
        overviewPng,
        "--every",
        "0.5",
        "--cols",
        "2",
        "--rows",
        "2",
        "--width",
        "240",
      ],
      { cwd: REPO_ROOT },
    );
    expect(existsSync(overviewPng)).toBe(true);
    expect(statSync(overviewPng).size).toBeGreaterThan(1024);

    await execFileAsync(
      process.execPath,
      [
        path.join(REPO_ROOT, "scripts", "qa", "transition-sheet.mjs"),
        resolvedPath,
        videoPath,
        transitionsPng,
        "--radius",
        "2",
        "--width",
        "200",
      ],
      { cwd: REPO_ROOT },
    );
    expect(existsSync(transitionsPng)).toBe(true);
    expect(statSync(transitionsPng).size).toBeGreaterThan(1024);

    const { stdout: loudnessOut } = await execFileAsync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "qa", "loudness.mjs"), videoPath],
      { cwd: REPO_ROOT, encoding: "utf8" },
    );
    const peakMatch = loudnessOut.match(/True Peak:\s*([-0-9.]+)\s*dBFS/);
    expect(peakMatch).not.toBeNull();
    expect(Number(peakMatch![1])).toBeLessThanOrEqual(-1.0);
  }, 180_000);
});
