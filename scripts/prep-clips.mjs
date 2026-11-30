import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertFfmpegAvailable } from "./lib/ffmpeg.mjs";
import { hashShotBakeSpec } from "./lib/hash.mjs";
import { probeVideoFrameCount } from "./lib/retime/ffmpeg-pts.mjs";
import { getRetimeAdapter } from "./lib/retime/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");
const SUPPORTED_FPS = new Set([24, 30, 60]);

function validateEditTimeline(edit, editPath) {
  if (!edit || typeof edit !== "object" || Array.isArray(edit)) {
    throw new Error(`Invalid edit timeline object in "${editPath}".`);
  }
  if (!edit.meta || typeof edit.meta !== "object") {
    throw new Error(`Missing "meta" in "${editPath}".`);
  }
  if (!SUPPORTED_FPS.has(edit.meta.fps)) {
    throw new Error(
      `Unsupported meta.fps "${String(edit.meta.fps)}" in "${editPath}". Supported values are 24, 30, or 60.`,
    );
  }
  if (!Array.isArray(edit.shots)) {
    throw new Error(`Missing "shots" array in "${editPath}".`);
  }

  for (let i = 0; i < edit.shots.length; i++) {
    const shot = edit.shots[i];
    if (!shot || typeof shot.id !== "string" || !shot.id.trim()) {
      throw new Error(`Shot at index ${i} in "${editPath}" is missing a valid id.`);
    }
    if (
      !Number.isInteger(shot.startFrame) ||
      !Number.isInteger(shot.endFrame) ||
      shot.startFrame < 0 ||
      shot.endFrame <= shot.startFrame
    ) {
      throw new Error(
        `Shot "${shot.id}" has invalid frame range [${String(shot.startFrame)}, ${String(shot.endFrame)}].`,
      );
    }
    if (
      !shot.source ||
      typeof shot.source.path !== "string" ||
      !shot.source.path.trim() ||
      !Number.isFinite(shot.source.inSec) ||
      !Number.isFinite(shot.source.outSec) ||
      shot.source.inSec < 0 ||
      shot.source.outSec <= shot.source.inSec
    ) {
      throw new Error(
        `Shot "${shot.id}" has invalid source specification in "${editPath}".`,
      );
    }
    if (!shot.retime || typeof shot.retime !== "object") {
      throw new Error(`Shot "${shot.id}" is missing retime configuration.`);
    }
  }
}

function resolveSfxEntries(sfxList, repoRoot, editDir) {
  if (!Array.isArray(sfxList) || sfxList.length === 0) {
    return [];
  }

  const sfxOutDir = path.join(repoRoot, "public", "prepared", "sfx");
  const copiedFromByDest = new Map();

  return sfxList.map((entry) => {
    if (!entry || typeof entry.src !== "string" || !entry.src.trim()) {
      throw new Error(`SFX entry "${String(entry?.id)}" has an empty src path.`);
    }

    const normalized = entry.src.replace(/\\/g, "/");
    let resolvedSrc = null;
    let relUnderSfx = null;

    if (normalized.startsWith("prepared/sfx/")) {
      relUnderSfx = normalized.slice("prepared/sfx/".length);
      const candidate = path.join(sfxOutDir, relUnderSfx);
      if (existsSync(candidate)) {
        return { ...entry, src: `prepared/sfx/${relUnderSfx}` };
      }
    } else if (normalized.startsWith("public/prepared/sfx/")) {
      relUnderSfx = normalized.slice("public/prepared/sfx/".length);
      const candidate = path.join(sfxOutDir, relUnderSfx);
      if (existsSync(candidate)) {
        return { ...entry, src: `prepared/sfx/${relUnderSfx}` };
      }
    }

    if (path.isAbsolute(entry.src)) {
      resolvedSrc = entry.src;
    } else {
      const fromRepo = path.resolve(repoRoot, entry.src);
      const fromEdit = path.resolve(editDir, entry.src);
      resolvedSrc = existsSync(fromRepo) ? fromRepo : fromEdit;
    }

    if (!existsSync(resolvedSrc)) {
      throw new Error(
        `SFX file for "${entry.id}" not found: "${entry.src}" (resolved to "${resolvedSrc}").`,
      );
    }

    const fileName = path.basename(resolvedSrc);
    const destPath = path.join(sfxOutDir, fileName);
    const prevSource = copiedFromByDest.get(destPath);
    if (prevSource && path.resolve(prevSource) !== path.resolve(resolvedSrc)) {
      throw new Error(
        `SFX filename collision at "${destPath}": "${prevSource}" and "${resolvedSrc}" share the same basename.`,
      );
    }

    mkdirSync(sfxOutDir, { recursive: true });
    if (path.resolve(resolvedSrc) !== path.resolve(destPath)) {
      copyFileSync(resolvedSrc, destPath);
    }
    copiedFromByDest.set(destPath, resolvedSrc);

    return {
      ...entry,
      src: `prepared/sfx/${fileName}`,
    };
  });
}

function computeOutgoingOverlapFrames(shots, index) {
  const shot = shots[index];
  const nextShot = index + 1 < shots.length ? shots[index + 1] : null;
  if (
    !nextShot ||
    nextShot.startFrame !== shot.endFrame ||
    !nextShot.transitionIn ||
    nextShot.transitionIn.type === "hard-cut"
  ) {
    return 0;
  }

  const overlap = nextShot.transitionIn.durationFrames;
  return Number.isFinite(overlap) && overlap > 0 ? overlap : 0;
}

/**
 * Validates edit.json, bakes/retimes shots to CFR 8-bit yuv420p MP4 with hash caching,
 * enforces minimum frame counts including outgoing transition overlaps, copies SFX,
 * and writes edit.resolved.json alongside edit.json.
 */
export async function prepareEditClips(editPath, opts = {}) {
  if (typeof editPath !== "string" || !editPath.trim()) {
    throw new Error("prepareEditClips requires a non-empty editPath.");
  }

  const force = Boolean(opts?.force);
  const repoRoot = path.resolve(opts?.repoRoot ?? DEFAULT_REPO_ROOT);
  const resolvedEditPath = path.resolve(editPath);

  if (!existsSync(resolvedEditPath)) {
    throw new Error(`Edit timeline file not found: ${resolvedEditPath}`);
  }

  let edit;
  try {
    edit = JSON.parse(readFileSync(resolvedEditPath, "utf8"));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse "${resolvedEditPath}" as JSON: ${msg}`);
  }

  validateEditTimeline(edit, resolvedEditPath);
  assertFfmpegAvailable();

  const resolvedAudioSfx = resolveSfxEntries(
    edit.audio?.sfx ?? [],
    repoRoot,
    path.dirname(resolvedEditPath),
  );

  const resolvedShots = [];

  for (let i = 0; i < edit.shots.length; i++) {
    const shot = edit.shots[i];
    const adapter = getRetimeAdapter(shot.retime.interpolation);

    const resolvedSourcePath = path.isAbsolute(shot.source.path)
      ? shot.source.path
      : path.resolve(repoRoot, shot.source.path);

    if (!existsSync(resolvedSourcePath)) {
      throw new Error(
        `Source clip for shot "${shot.id}" not found: ${resolvedSourcePath}`,
      );
    }

    const outgoingOverlapFrames = computeOutgoingOverlapFrames(edit.shots, i);
    const shotFrames = shot.endFrame - shot.startFrame;
    const requiredFrames = shotFrames + outgoingOverlapFrames;

    const sourceStat = statSync(resolvedSourcePath);
    const cacheHash = hashShotBakeSpec({
      sourcePath: shot.source.path,
      mtimeMs: sourceStat.mtimeMs,
      size: sourceStat.size,
      inSec: shot.source.inSec,
      outSec: shot.source.outSec,
      retime: shot.retime,
      ...(shot.denoise && shot.denoise !== "none" ? { denoise: shot.denoise } : {}),
      targetFps: edit.meta.fps,
    });

    const preparedSrc = `prepared/${cacheHash}.mp4`;
    const outputPath = path.join(repoRoot, "public", "prepared", `${cacheHash}.mp4`);

    let actualFrames;
    if (!force && existsSync(outputPath)) {
      actualFrames = probeVideoFrameCount(outputPath);
    } else {
      const bakeResult = await adapter.buildClip({
        inputPath: resolvedSourcePath,
        inSec: shot.source.inSec,
        outSec: shot.source.outSec,
        targetFps: edit.meta.fps,
        targetFrames: requiredFrames,
        retime: shot.retime,
        denoise: shot.denoise,
        outputPath,
      });
      actualFrames = bakeResult.actualFrames;
    }

    if (actualFrames < requiredFrames && shot.holdLastFrame !== true) {
      throw new Error(
        `Shot "${shot.id}" baked only ${actualFrames} frames, fewer than requiredFrames=${requiredFrames} (shotFrames=${shotFrames}, outgoingOverlap=${outgoingOverlapFrames}). Provide longer source [inSec, outSec], adjust retime, or set holdLastFrame: true.`,
      );
    }

    resolvedShots.push({
      ...shot,
      preparedSrc,
      preparedFrames: actualFrames,
    });
  }

  const resolvedTimeline = {
    ...edit,
    audio: edit.audio
      ? {
          ...edit.audio,
          sfx: resolvedAudioSfx,
        }
      : edit.audio,
    shots: resolvedShots,
  };

  const resolvedPath = path.join(
    path.dirname(resolvedEditPath),
    "edit.resolved.json",
  );
  writeFileSync(
    resolvedPath,
    `${JSON.stringify(resolvedTimeline, null, 2)}\n`,
    "utf8",
  );

  return resolvedTimeline;
}

function printUsage() {
  console.log(`Usage:
  pnpm run prep:clips -- --edit <edits/<slug>/edit.json> [--force]

Options:
  --edit <path>       Path to edit.json timeline (required)
  --force             Ignore hash cache and re-bake all shots
  -h, --help          Show this help message`);
}

function parseCliArgs(rawArgs) {
  const argv = [...rawArgs];
  if (argv[0] === "--") {
    argv.shift();
  }

  const opts = {
    edit: undefined,
    force: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--force") opts.force = true;
    else if (arg === "--edit") {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for flag ${arg}`);
      }
      i += 1;
      opts.edit = argv[i];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  (async () => {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      printUsage();
      process.exit(0);
    }
    if (!opts.edit) {
      printUsage();
      throw new Error("--edit is required.");
    }
    const resolved = await prepareEditClips(opts.edit, { force: opts.force });
    const resolvedOut = path.join(
      path.dirname(path.resolve(opts.edit)),
      "edit.resolved.json",
    );
    console.log(
      `Prepared ${resolved.shots.length} shots @ ${resolved.meta.fps}fps and wrote ${resolvedOut}.`,
    );
  })().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
