import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { runFfmpeg } from "./ffmpeg.mjs";

const SAMPLE_WIDTH = 64;
const SAMPLE_HEIGHT = 36;
const THUMB_WIDTH = 320;
const THUMB_HEIGHT = 180;

const FONT_CANDIDATES = [
  process.env.WINDIR
    ? path.join(process.env.WINDIR, "Fonts", "arial.ttf")
    : null,
  process.env.WINDIR
    ? path.join(process.env.WINDIR, "Fonts", "consola.ttf")
    : null,
  process.env.WINDIR
    ? path.join(process.env.WINDIR, "Fonts", "segoeui.ttf")
    : null,
  "C:\\Windows\\Fonts\\arial.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
  "/System/Library/Fonts/Helvetica.ttc",
  "/System/Library/Fonts/Supplemental/Arial.ttf",
].filter(Boolean);

export function round4(value) {
  return Math.round(value * 10000) / 10000;
}

/**
 * Classifies a clip's lighting mood from its normalized average brightness (0..1).
 */
export function deriveClipMood(brightness) {
  return brightness < 0.42 ? "dark" : "bright";
}

/**
 * Converts an absolute path to a repo-relative POSIX path when on the same root,
 * or normalized POSIX path across Windows drive letters.
 */
export function toRepoRelativePosix(repoRoot, targetPath) {
  const rel = path.relative(path.resolve(repoRoot), path.resolve(targetPath));
  const chosen = path.isAbsolute(rel) ? path.resolve(targetPath) : rel;
  return chosen.replace(/\\/g, "/");
}

function findSystemFontFile() {
  for (const candidate of FONT_CANDIDATES) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function escapeFilterValue(value) {
  return String(value)
    .replace(/\\/g, "/")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'");
}

/**
 * Samples grayscale frames over [inSec, outSec] to compute normalized brightness (0..1)
 * and frame-to-frame pixel difference motionScore (0..1).
 */
export function analyzeSegmentMotionAndBrightness(inputPath, inSec, outSec) {
  const dur = Math.max(0.05, outSec - inSec);
  const sampleDur = Math.min(dur, 4.0);
  const sampleFps = Math.max(2, Math.min(15, Math.ceil(8 / sampleDur)));

  const rawBuf = runFfmpeg([
    "-v",
    "error",
    "-ss",
    String(inSec),
    "-t",
    String(sampleDur),
    "-i",
    inputPath,
    "-vf",
    `fps=${sampleFps},scale=${SAMPLE_WIDTH}:${SAMPLE_HEIGHT},format=gray`,
    "-f",
    "rawvideo",
    "-pix_fmt",
    "gray",
    "pipe:1",
  ]);

  const frameBytes = SAMPLE_WIDTH * SAMPLE_HEIGHT;
  const frameCount = Math.floor(rawBuf.length / frameBytes);
  if (frameCount <= 0) {
    return { motionScore: 0, brightness: 0 };
  }

  let lumaSum = 0;
  const totalPixels = frameCount * frameBytes;
  for (let i = 0; i < totalPixels; i++) {
    lumaSum += rawBuf[i];
  }
  const brightness = round4(
    Math.min(1, Math.max(0, lumaSum / (totalPixels * 255))),
  );

  let motionScore = 0;
  if (frameCount > 1) {
    let diffSum = 0;
    for (let f = 1; f < frameCount; f++) {
      const prevOffset = (f - 1) * frameBytes;
      const currOffset = f * frameBytes;
      for (let i = 0; i < frameBytes; i++) {
        diffSum += Math.abs(rawBuf[currOffset + i] - rawBuf[prevOffset + i]);
      }
    }
    const meanAbsDiff = diffSum / ((frameCount - 1) * frameBytes);
    motionScore = round4(Math.min(1, Math.max(0, meanAbsDiff / 64)));
  }

  return { motionScore, brightness };
}

function buildThumbnailFilter(labelText, fontFile) {
  const baseFilter =
    `scale=${THUMB_WIDTH}:${THUMB_HEIGHT}:force_original_aspect_ratio=decrease,` +
    `pad=${THUMB_WIDTH}:${THUMB_HEIGHT}:(ow-iw)/2:(oh-ih)/2:black,setsar=1`;

  if (!fontFile) {
    return baseFilter;
  }

  const escapedFont = escapeFilterValue(fontFile);
  const escapedLabel = escapeFilterValue(labelText);
  return `${baseFilter},drawtext=fontfile='${escapedFont}':text='${escapedLabel}':x=8:y=8:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=4`;
}

/**
 * Writes clips.catalog.json and generates a labeled tiled contact sheet PNG.
 */
export function writeCatalogAndContactSheet({
  slug,
  clips,
  repoRoot,
  resolveSourcePath,
}) {
  const catalogPath = path.join(repoRoot, "edits", slug, "clips.catalog.json");
  const sheetPath = path.join(repoRoot, "out", "catalog", `${slug}.png`);
  mkdirSync(path.dirname(catalogPath), { recursive: true });
  mkdirSync(path.dirname(sheetPath), { recursive: true });

  const catalog = {
    slug,
    generatedAt: new Date().toISOString(),
    clips,
  };

  if (clips.length > 0) {
    const fontFile = findSystemFontFile();
    const thumbDir = mkdtempSync(path.join(tmpdir(), "anime-edit-thumbs-"));
    try {
      for (let i = 0; i < clips.length; i++) {
        const clip = clips[i];
        const absSource = resolveSourcePath(clip.sourcePath);
        const midSec = clip.inSec + clip.durationSec * 0.5;
        const label = `${clip.id} ${clip.durationSec.toFixed(2)}s`;
        const thumbOut = path.join(
          thumbDir,
          `thumb_${String(i).padStart(4, "0")}.png`,
        );

        runFfmpeg([
          "-y",
          "-v",
          "error",
          "-ss",
          String(midSec),
          "-i",
          absSource,
          "-vf",
          buildThumbnailFilter(label, fontFile),
          "-frames:v",
          "1",
          thumbOut,
        ]);
      }

      const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(clips.length))));
      const rows = Math.ceil(clips.length / cols);
      const pattern = path.join(thumbDir, "thumb_%04d.png");

      runFfmpeg([
        "-y",
        "-v",
        "error",
        "-framerate",
        "1",
        "-i",
        pattern,
        "-vf",
        `tile=${cols}x${rows}`,
        "-frames:v",
        "1",
        sheetPath,
      ]);
    } finally {
      rmSync(thumbDir, { recursive: true, force: true });
    }
  }

  writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
  return catalog;
}
