import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertFfmpegAvailable,
  probeMedia,
  runFfmpeg,
} from "./lib/ffmpeg.mjs";
import {
  analyzeSegmentMotionAndBrightness,
  deriveClipMood,
  round4,
  toRepoRelativePosix,
  writeCatalogAndContactSheet,
} from "./lib/catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");

function parseSceneCutTimes(metadataOutput, durationSec) {
  const times = [];
  const pattern = /lavfi\.scd\.time=([0-9]+(?:\.[0-9]+)?)/g;
  for (const match of metadataOutput.matchAll(pattern)) {
    const t = Number(match[1]);
    if (Number.isFinite(t) && t > 0.001 && t < durationSec - 0.001) {
      times.push(t);
    }
  }
  times.sort((a, b) => a - b);

  // Deduplicate timestamps closer than 1ms
  const unique = [];
  for (const t of times) {
    if (unique.length === 0 || t - unique[unique.length - 1] > 0.001) {
      unique.push(t);
    }
  }
  return unique;
}

/**
 * Runs FFmpeg scene cut detection (scdet) on a video, filters segments shorter than minSec,
 * computes motionScore and brightness, and writes ClipCatalog JSON + contact sheet PNG.
 */
export function detectScenes({
  input,
  slug,
  threshold = 12,
  minSec = 0.4,
  repoRoot = DEFAULT_REPO_ROOT,
}) {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("detectScenes requires a non-empty input video path.");
  }
  if (typeof slug !== "string" || !slug.trim()) {
    throw new Error("detectScenes requires a non-empty slug.");
  }
  if (!Number.isFinite(threshold) || threshold < 0) {
    throw new Error(`Invalid scdet threshold "${String(threshold)}".`);
  }
  if (!Number.isFinite(minSec) || minSec <= 0) {
    throw new Error(`Invalid minSec "${String(minSec)}".`);
  }

  const resolvedInput = path.resolve(input);
  if (!existsSync(resolvedInput)) {
    throw new Error(`Input video not found: ${resolvedInput}`);
  }

  assertFfmpegAvailable();

  const probe = probeMedia(resolvedInput);
  if (probe.width <= 0 || probe.height <= 0) {
    throw new Error(`Input file has no valid video stream: ${resolvedInput}`);
  }

  const scdOut = runFfmpeg([
    "-v",
    "error",
    "-i",
    resolvedInput,
    "-vf",
    `scdet=t=${threshold},metadata=mode=print:file=-`,
    "-f",
    "null",
    "-",
  ]).toString("utf8");

  const cutTimes = parseSceneCutTimes(scdOut, probe.durationSec);
  const boundaries = [0, ...cutTimes, probe.durationSec];

  const segments = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    const dur = end - start;
    if (dur >= minSec) {
      segments.push({ inSec: start, outSec: end, durationSec: dur });
    }
  }

  if (segments.length === 0) {
    throw new Error(
      `No scene segments with duration >= ${minSec}s found in "${resolvedInput}" (duration ${probe.durationSec}s).`,
    );
  }

  const resolvedRepoRoot = path.resolve(repoRoot);
  const sourcePath = toRepoRelativePosix(resolvedRepoRoot, resolvedInput);
  const clips = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const { motionScore, brightness } = analyzeSegmentMotionAndBrightness(
      resolvedInput,
      seg.inSec,
      seg.outSec,
    );

    clips.push({
      id: `clip_${String(i + 1).padStart(3, "0")}`,
      sourcePath,
      inSec: round4(seg.inSec),
      outSec: round4(seg.outSec),
      durationSec: round4(seg.durationSec),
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
    resolveSourcePath: () => resolvedInput,
  });
}

function printUsage() {
  console.log(`Usage:
  pnpm run detect:scenes -- --input <video> --slug <slug> [options]

Options:
  --input <video>     Source long video or episode (required)
  --slug <slug>       Edit project slug (required)
  --threshold <num>   scdet scene cut threshold (default: 12)
  --min-sec <sec>     Minimum segment duration in seconds (default: 0.4)
  -h, --help          Show this help message`);
}

function parseCliArgs(rawArgs) {
  const argv = [...rawArgs];
  if (argv[0] === "--") {
    argv.shift();
  }

  const opts = {
    input: undefined,
    slug: undefined,
    threshold: 12,
    minSec: 0.4,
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
    else if (arg === "--input") opts.input = nextValue();
    else if (arg === "--slug") opts.slug = nextValue();
    else if (arg === "--threshold") opts.threshold = Number(nextValue());
    else if (arg === "--min-sec") opts.minSec = Number(nextValue());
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
    if (!opts.input || !opts.slug) {
      printUsage();
      throw new Error("Both --input and --slug are required.");
    }
    const catalog = detectScenes({
      input: opts.input,
      slug: opts.slug,
      threshold: opts.threshold,
      minSec: opts.minSec,
    });
    console.log(
      `Detected ${catalog.clips.length} scenes into edits/${opts.slug}/clips.catalog.json and out/catalog/${opts.slug}.png.`,
    );
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
