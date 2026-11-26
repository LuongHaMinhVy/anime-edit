import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertFfmpegAvailable, probeMedia } from "./lib/ffmpeg.mjs";
import {
  analyzeSegmentMotionAndBrightness,
  deriveClipMood,
  round4,
  toRepoRelativePosix,
  writeCatalogAndContactSheet,
} from "./lib/catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");
const VIDEO_EXTENSIONS = new Set([".mp4", ".mkv", ".mov", ".webm"]);

function collectVideoFiles(rootDir) {
  const results = [];

  function walk(currentDir) {
    const entries = readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (VIDEO_EXTENSIONS.has(ext)) {
          results.push(fullPath);
        }
      }
    }
  }

  walk(rootDir);

  return results
    .map((absPath) => ({
      absPath,
      relKey: path.relative(rootDir, absPath).replace(/\\/g, "/"),
    }))
    .sort((a, b) => (a.relKey < b.relKey ? -1 : a.relKey > b.relKey ? 1 : 0))
    .map((item) => item.absPath);
}

/**
 * Recursively scans a footage directory for video clips, analyzes metadata/motion/brightness,
 * writes edits/<slug>/clips.catalog.json, and generates out/catalog/<slug>.png.
 */
export function indexClips({ dir, slug, repoRoot = DEFAULT_REPO_ROOT }) {
  if (typeof dir !== "string" || !dir.trim()) {
    throw new Error("indexClips requires a non-empty dir path.");
  }
  if (typeof slug !== "string" || !slug.trim()) {
    throw new Error("indexClips requires a non-empty slug.");
  }

  const resolvedDir = path.resolve(dir);
  if (!existsSync(resolvedDir) || !statSync(resolvedDir).isDirectory()) {
    throw new Error(`Footage directory not found: ${resolvedDir}`);
  }

  assertFfmpegAvailable();

  const videoFiles = collectVideoFiles(resolvedDir);
  if (videoFiles.length === 0) {
    throw new Error(
      `No supported video files (.mp4, .mkv, .mov, .webm) found in ${resolvedDir}`,
    );
  }

  const resolvedRepoRoot = path.resolve(repoRoot);
  const absBySourcePath = new Map();
  const clips = [];

  for (let i = 0; i < videoFiles.length; i++) {
    const absPath = videoFiles[i];
    const probe = probeMedia(absPath);
    if (probe.width <= 0 || probe.height <= 0) {
      throw new Error(`Video clip has no valid video stream: ${absPath}`);
    }

    const durationSec = round4(probe.durationSec);
    const { motionScore, brightness } = analyzeSegmentMotionAndBrightness(
      absPath,
      0,
      probe.durationSec,
    );
    const sourcePath = toRepoRelativePosix(resolvedRepoRoot, absPath);
    absBySourcePath.set(sourcePath, absPath);

    clips.push({
      id: `clip_${String(i + 1).padStart(3, "0")}`,
      sourcePath,
      inSec: 0,
      outSec: durationSec,
      durationSec,
      width: probe.width,
      height: probe.height,
      fps: round4(probe.fps),
      motionScore,
      brightness,
      mood: deriveClipMood(brightness),
      focalPoint: { x: 0.5, y: 0.4 },
      thumbnailIndex: i,
    });
  }

  return writeCatalogAndContactSheet({
    slug,
    clips,
    repoRoot: resolvedRepoRoot,
    resolveSourcePath: (srcPath) =>
      absBySourcePath.get(srcPath) ?? path.resolve(resolvedRepoRoot, srcPath),
  });
}

function printUsage() {
  console.log(`Usage:
  pnpm run index:clips -- --dir <folder> --slug <slug>

Options:
  --dir <folder>      Folder containing clip/scenepack videos (required)
  --slug <slug>       Edit project slug (required)
  -h, --help          Show this help message`);
}

function parseCliArgs(rawArgs) {
  const argv = [...rawArgs];
  if (argv[0] === "--") {
    argv.shift();
  }

  const opts = {
    dir: undefined,
    slug: undefined,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for flag ${arg}`);
      }
      i += 1;
      return argv[i];
    };

    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--dir") opts.dir = nextValue();
    else if (arg === "--slug") opts.slug = nextValue();
    else throw new Error(`Unknown argument: ${arg}`);
  }

  return opts;
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      printUsage();
      process.exit(0);
    }
    if (!opts.dir || !opts.slug) {
      printUsage();
      throw new Error("Both --dir and --slug are required.");
    }
    const catalog = indexClips({ dir: opts.dir, slug: opts.slug });
    console.log(
      `Indexed ${catalog.clips.length} clips into edits/${opts.slug}/clips.catalog.json and out/catalog/${opts.slug}.png.`,
    );
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
