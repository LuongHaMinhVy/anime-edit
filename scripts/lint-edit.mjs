import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isPointInSafeArea } from "../src/engine/safeArea.ts";
import { computeMinSafeScale, scaleFrames } from "../src/engine/timing.ts";
import { getStylePack } from "../src/styles/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");

function makeIssue(severity, code, message, extra = {}) {
  return {
    severity,
    code,
    message,
    ...(extra.targetId !== undefined ? { targetId: extra.targetId } : {}),
    ...(extra.frame !== undefined ? { frame: extra.frame } : {}),
  };
}

function resolvePublicAssetPath(repoRoot, assetSrc) {
  const cleaned = String(assetSrc).replace(/\\/g, "/").replace(/^\/+/, "");
  return path.join(path.resolve(repoRoot), "public", cleaned);
}

function checkTimelineCoverage(sortedShots, durationFrames, errors) {
  if (sortedShots.length === 0) {
    if (durationFrames > 0) {
      errors.push(
        makeIssue("error", "TIMELINE_GAP", "Timeline contains no shots to cover durationFrames.", {
          frame: 0,
        }),
      );
    }
    return;
  }

  for (const shot of sortedShots) {
    if (
      !Number.isFinite(shot.startFrame) ||
      !Number.isFinite(shot.endFrame) ||
      shot.startFrame < 0 ||
      shot.endFrame <= shot.startFrame
    ) {
      errors.push(
        makeIssue(
          "error",
          "TIMELINE_OVERLAP_INVALID",
          `Shot "${shot.id}" has invalid frame range [${shot.startFrame}, ${shot.endFrame}].`,
          { targetId: shot.id, frame: shot.startFrame },
        ),
      );
    }
  }

  const first = sortedShots[0];
  if (first.startFrame > 0 && first.gap !== "black") {
    errors.push(
      makeIssue(
        "error",
        "TIMELINE_GAP",
        `Timeline starts at frame ${first.startFrame} instead of 0 without gap="black".`,
        { targetId: first.id, frame: 0 },
      ),
    );
  }

  for (let i = 1; i < sortedShots.length; i++) {
    const prev = sortedShots[i - 1];
    const curr = sortedShots[i];
    if (curr.startFrame > prev.endFrame) {
      if (curr.gap !== "black") {
        errors.push(
          makeIssue(
            "error",
            "TIMELINE_GAP",
            `Gap of ${curr.startFrame - prev.endFrame} frames between "${prev.id}" (end ${prev.endFrame}) and "${curr.id}" (start ${curr.startFrame}).`,
            { targetId: curr.id, frame: prev.endFrame },
          ),
        );
      }
    } else if (curr.startFrame < prev.endFrame) {
      errors.push(
        makeIssue(
          "error",
          "TIMELINE_OVERLAP_INVALID",
          `Shot "${curr.id}" starts at frame ${curr.startFrame} before "${prev.id}" ends at ${prev.endFrame}.`,
          { targetId: curr.id, frame: curr.startFrame },
        ),
      );
    }
  }

  const last = sortedShots[sortedShots.length - 1];
  if (last.endFrame < durationFrames && last.gap !== "black") {
    errors.push(
      makeIssue(
        "error",
        "TIMELINE_GAP",
        `Last shot "${last.id}" ends at frame ${last.endFrame} before durationFrames=${durationFrames}.`,
        { targetId: last.id, frame: last.endFrame },
      ),
    );
  } else if (last.endFrame > durationFrames) {
    errors.push(
      makeIssue(
        "error",
        "TIMELINE_OVERLAP_INVALID",
        `Last shot "${last.id}" ends at frame ${last.endFrame} past durationFrames=${durationFrames}.`,
        { targetId: last.id, frame: last.endFrame },
      ),
    );
  }
}

function checkShotsClipsAndOverscan(sortedShots, editMeta, repoRoot, skipFileChecks, errors) {
  for (let i = 0; i < sortedShots.length; i++) {
    const shot = sortedShots[i];
    const nextShot = i + 1 < sortedShots.length ? sortedShots[i + 1] : null;
    const isContiguousNext = Boolean(nextShot && nextShot.startFrame === shot.endFrame);
    const outgoingOverlapFrames =
      isContiguousNext &&
      nextShot.transitionIn &&
      nextShot.transitionIn.type !== "hard-cut"
        ? Math.max(0, nextShot.transitionIn.durationFrames ?? 0)
        : 0;

    const requiredFrames = Math.max(0, shot.endFrame - shot.startFrame) + outgoingOverlapFrames;

    if (!skipFileChecks) {
      if (typeof shot.preparedSrc !== "string" || !shot.preparedSrc.trim()) {
        errors.push(
          makeIssue(
            "error",
            "MISSING_PREPARED_CLIP",
            `Shot "${shot.id}" is missing preparedSrc.`,
            { targetId: shot.id, frame: shot.startFrame },
          ),
        );
      } else {
        const clipPath = resolvePublicAssetPath(repoRoot, shot.preparedSrc);
        if (!existsSync(clipPath)) {
          errors.push(
            makeIssue(
              "error",
              "MISSING_PREPARED_CLIP",
              `Prepared clip for shot "${shot.id}" not found on disk: ${clipPath}`,
              { targetId: shot.id, frame: shot.startFrame },
            ),
          );
        }
      }
    }

    if (shot.holdLastFrame !== true) {
      if (typeof shot.preparedFrames === "number") {
        if (shot.preparedFrames < requiredFrames) {
          errors.push(
            makeIssue(
              "error",
              "CLIP_TOO_SHORT",
              `Shot "${shot.id}" has preparedFrames=${shot.preparedFrames}, fewer than requiredFrames=${requiredFrames}.`,
              { targetId: shot.id, frame: shot.startFrame },
            ),
          );
        }
      } else if (!skipFileChecks) {
        errors.push(
          makeIssue(
            "error",
            "CLIP_TOO_SHORT",
            `Shot "${shot.id}" is missing preparedFrames (requiredFrames=${requiredFrames}).`,
            { targetId: shot.id, frame: shot.startFrame },
          ),
        );
      }
    }

    const rotateDeg = shot.framing?.rotateDeg;
    const maxAbsRotateDeg =
      Array.isArray(rotateDeg) && rotateDeg.length >= 2
        ? Math.max(Math.abs(rotateDeg[0] ?? 0), Math.abs(rotateDeg[1] ?? 0))
        : 0;
    const isMotionTransition = (t) =>
      Boolean(
        t &&
          (t.startsWith("whip-") ||
            t.startsWith("spin-") ||
            t === "film-strip"),
      );
    const hasIncomingWhip = isMotionTransition(shot.transitionIn?.type);
    const hasOutgoingWhip = Boolean(
      isContiguousNext && isMotionTransition(nextShot.transitionIn?.type),
    );
    const minSafeScale = computeMinSafeScale(
      shot.camera?.shake?.intensity ?? 0,
      editMeta.width,
      maxAbsRotateDeg,
      hasIncomingWhip || hasOutgoingWhip,
    );
    const actualScale = shot.framing?.scale ?? 1;
    if (minSafeScale > 1 && actualScale < minSafeScale - 1e-6) {
      errors.push(
        makeIssue(
          "error",
          "INSUFFICIENT_OVERSCAN_SCALE",
          `Shot "${shot.id}" framing.scale=${actualScale} is below minSafeScale=${minSafeScale.toFixed(4)}.`,
          { targetId: shot.id, frame: shot.startFrame },
        ),
      );
    }
  }
}

function checkAudioAssets(audio, repoRoot, skipFileChecks, errors) {
  if (skipFileChecks) {
    return;
  }

  if (!audio || typeof audio.src !== "string" || !audio.src.trim()) {
    errors.push(makeIssue("error", "MISSING_AUDIO_FILE", "Timeline audio.src is missing."));
  } else {
    const audioPath = resolvePublicAssetPath(repoRoot, audio.src);
    if (!existsSync(audioPath)) {
      errors.push(
        makeIssue(
          "error",
          "MISSING_AUDIO_FILE",
          `Audio file not found on disk: ${audioPath}`,
        ),
      );
    }
  }

  for (const sfxItem of audio?.sfx ?? []) {
    if (!sfxItem || typeof sfxItem.src !== "string" || !sfxItem.src.trim()) {
      errors.push(
        makeIssue("error", "MISSING_SFX_FILE", `SFX "${sfxItem?.id ?? "unknown"}" is missing src.`, {
          targetId: sfxItem?.id,
          frame: sfxItem?.startFrame,
        }),
      );
      continue;
    }
    const sfxPath = resolvePublicAssetPath(repoRoot, sfxItem.src);
    if (!existsSync(sfxPath)) {
      errors.push(
        makeIssue(
          "error",
          "MISSING_SFX_FILE",
          `SFX file for "${sfxItem.id}" not found on disk: ${sfxPath}`,
          { targetId: sfxItem.id, frame: sfxItem.startFrame },
        ),
      );
    }
  }
}

function checkStrobeRate(edit, errors) {
  const strobeEvents = [];

  for (const ev of edit.fxTrack ?? []) {
    if (
      ev.type === "flash" ||
      ev.type === "impact-frame" ||
      (ev.type === "twitch" && Number(ev.params?.lightAmount ?? 0) >= 0.5)
    ) {
      strobeEvents.push({ frame: ev.startFrame, targetId: ev.id });
    }
  }

  for (const shot of edit.shots ?? []) {
    if (shot.transitionIn?.type === "flash") {
      strobeEvents.push({ frame: shot.startFrame, targetId: shot.id });
    }
  }

  strobeEvents.sort((a, b) => a.frame - b.frame);
  const fps = edit.meta.fps;

  for (let i = 0; i < strobeEvents.length; i++) {
    const f = strobeEvents[i].frame;
    if (i > 0 && strobeEvents[i - 1].frame === f) {
      continue;
    }
    let count = 0;
    for (let j = i; j < strobeEvents.length && strobeEvents[j].frame < f + fps; j++) {
      count += 1;
    }
    if (count > 3) {
      errors.push(
        makeIssue(
          "error",
          "STROBE_RATE_EXCEEDED",
          `${count} flash/impact events occur within 1 second [${f}, ${f + fps}) (max 3).`,
          { targetId: strobeEvents[i].targetId, frame: f },
        ),
      );
    }
  }
}

function normalizeToken(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  const stripped = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  return stripped || raw;
}

function findMatchingAlignedWordStart(item, alignWords, alignFps, editFps) {
  const itemNorm = normalizeToken(item.text);
  if (!itemNorm) {
    return null;
  }

  const ratio =
    typeof alignFps === "number" && alignFps > 0 && alignFps !== editFps
      ? editFps / alignFps
      : 1;
  const toEditFrame = (f) => Math.round(f * ratio);

  const normalizedWords = alignWords.map((w) => ({
    norm: normalizeToken(w.text),
    frame: toEditFrame(w.startFrame),
  }));

  let bestFrame = null;
  let bestDist = Infinity;

  for (const w of normalizedWords) {
    if (w.norm === itemNorm) {
      const dist = Math.abs(w.frame - item.startFrame);
      if (dist < bestDist) {
        bestDist = dist;
        bestFrame = w.frame;
      }
    }
  }
  if (bestFrame !== null) {
    return bestFrame;
  }

  const itemTokens = String(item.text)
    .trim()
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);
  if (itemTokens.length === 0) {
    return null;
  }

  for (let i = 0; i <= normalizedWords.length - itemTokens.length; i++) {
    let matches = true;
    for (let k = 0; k < itemTokens.length; k++) {
      if (normalizedWords[i + k].norm !== itemTokens[k]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      const frame = normalizedWords[i].frame;
      const dist = Math.abs(frame - item.startFrame);
      if (dist < bestDist) {
        bestDist = dist;
        bestFrame = frame;
      }
    }
  }
  if (bestFrame !== null) {
    return bestFrame;
  }

  if (itemTokens[0].length >= 3 || normalizedWords.length === 1) {
    for (const w of normalizedWords) {
      if (w.norm === itemTokens[0]) {
        const dist = Math.abs(w.frame - item.startFrame);
        if (dist < bestDist) {
          bestDist = dist;
          bestFrame = w.frame;
        }
      }
    }
  }

  return bestFrame;
}

function checkTextTrack(edit, ctx, errors, warnings) {
  const items = edit.textTrack ?? [];
  const fps = edit.meta.fps;
  const alignWords = ctx?.align?.words;
  const alignFps = ctx?.align?.fps;
  const earlyLeadFrames = scaleFrames(4, fps);

  for (const item of items) {
    if (!isPointInSafeArea(item.x, item.y, edit.meta.aspect)) {
      errors.push(
        makeIssue(
          "error",
          "TEXT_OUTSIDE_SAFE_AREA",
          `Text "${item.id}" at (${item.x}, ${item.y}) is outside safe area for aspect ${edit.meta.aspect}.`,
          { targetId: item.id, frame: item.startFrame },
        ),
      );
    }

    if (item.role !== "punch") {
      const durationSec = (item.endFrame - item.startFrame) / fps;
      if (durationSec < 0.35) {
        warnings.push(
          makeIssue(
            "warning",
            "TEXT_TOO_BRIEF",
            `Text "${item.id}" (role=${item.role}) lasts ${durationSec.toFixed(2)}s (< 0.35s).`,
            { targetId: item.id, frame: item.startFrame },
          ),
        );
      }
    }

    if (
      Array.isArray(alignWords) &&
      alignWords.length > 0 &&
      (item.role === "quote" || item.role === "caption")
    ) {
      const matchedStart = findMatchingAlignedWordStart(item, alignWords, alignFps, fps);
      if (matchedStart !== null && item.startFrame < matchedStart - earlyLeadFrames) {
        warnings.push(
          makeIssue(
            "warning",
            "TEXT_TOO_EARLY_FOR_ALIGN",
            `Text "${item.id}" starts at frame ${item.startFrame}, earlier than aligned word frame ${matchedStart} minus ${earlyLeadFrames}f lead.`,
            { targetId: item.id, frame: item.startFrame },
          ),
        );
      }
    }
  }

  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      if (a.role !== b.role) continue;
      if (!(a.startFrame < b.endFrame && b.startFrame < a.endFrame)) continue;
      if (Math.abs(a.x - b.x) < 0.25 && Math.abs(a.y - b.y) < 0.12) {
        errors.push(
          makeIssue(
            "error",
            "TEXT_OVERLAP",
            `Text items "${a.id}" and "${b.id}" (role=${a.role}) overlap in time and position.`,
            { targetId: b.id, frame: Math.max(a.startFrame, b.startFrame) },
          ),
        );
      }
    }
  }
}

function checkBeatSync(sortedShots, edit, beats, warnings) {
  if (!beats || !Array.isArray(beats.beats) || beats.beats.length === 0) {
    return;
  }

  const stylePack = getStylePack(edit.meta.style);
  if (stylePack.beatSyncToleranceFramesAt30 === null) {
    return;
  }

  const toleranceFrames = scaleFrames(stylePack.beatSyncToleranceFramesAt30, edit.meta.fps);
  const ratio = beats.fps && beats.fps !== edit.meta.fps ? edit.meta.fps / beats.fps : 1;
  const beatFrames = beats.beats.map((b) =>
    ratio === 1 ? b.frame : Math.round(b.frame * ratio),
  );

  for (let i = 1; i < sortedShots.length; i++) {
    const shot = sortedShots[i];
    if (shot.startFrame <= 0) continue;

    let minDist = Infinity;
    for (const bf of beatFrames) {
      const dist = Math.abs(bf - shot.startFrame);
      if (dist < minDist) {
        minDist = dist;
      }
    }

    if (minDist > toleranceFrames) {
      warnings.push(
        makeIssue(
          "warning",
          "OFF_BEAT_CUT",
          `Shot "${shot.id}" cut at frame ${shot.startFrame} is ${minDist} frames from nearest beat (tolerance ${toleranceFrames}).`,
          { targetId: shot.id, frame: shot.startFrame },
        ),
      );
    }
  }
}

/**
 * Validates an EditTimeline against all hard error rules and timing/readability warnings.
 */
export function lintEditTimeline(edit, ctx = {}) {
  const errors = [];
  const warnings = [];
  const repoRoot = ctx.repoRoot ?? DEFAULT_REPO_ROOT;
  const skipFileChecks = Boolean(ctx.skipFileChecks);

  const sortedShots = [...(edit.shots ?? [])].sort(
    (a, b) => a.startFrame - b.startFrame || a.endFrame - b.endFrame,
  );

  checkTimelineCoverage(sortedShots, edit.meta.durationFrames, errors);
  checkShotsClipsAndOverscan(sortedShots, edit.meta, repoRoot, skipFileChecks, errors);
  checkAudioAssets(edit.audio, repoRoot, skipFileChecks, errors);
  checkStrobeRate(edit, errors);
  checkTextTrack(edit, ctx, errors, warnings);
  checkBeatSync(sortedShots, edit, ctx.beats, warnings);

  return { errors, warnings };
}

function formatIssueLine(issue) {
  const tag = issue.severity === "error" ? "[ERROR]" : "[WARN]";
  const locParts = [];
  if (issue.targetId !== undefined) locParts.push(issue.targetId);
  if (issue.frame !== undefined) locParts.push(`@${issue.frame}`);
  const loc = locParts.length > 0 ? ` (${locParts.join(" ")})` : "";
  return `${tag} ${issue.code}${loc}: ${issue.message}`;
}

function printUsage() {
  console.log(`Usage:
  pnpm run lint:edit -- --edit <edits/<slug>/edit.resolved.json> [options]

Options:
  --edit <path>         Path to edit.json or edit.resolved.json (required)
  --beats <path>        Optional path to beats.json for beat-sync warnings
  --align <path>        Optional path to align.json for caption/quote lead warnings
  --repo-root <path>    Repository root override (default: project root)
  --skip-file-checks    Skip public/ disk existence checks
  -h, --help            Show this help message`);
}

function parseCliArgs(rawArgs) {
  const argv = [...rawArgs];
  if (argv[0] === "--") {
    argv.shift();
  }

  const opts = {
    edit: undefined,
    beats: undefined,
    align: undefined,
    repoRoot: DEFAULT_REPO_ROOT,
    skipFileChecks: false,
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
    else if (arg === "--skip-file-checks") opts.skipFileChecks = true;
    else if (arg === "--edit") opts.edit = nextValue();
    else if (arg === "--beats") opts.beats = nextValue();
    else if (arg === "--align") opts.align = nextValue();
    else if (arg === "--repo-root") opts.repoRoot = nextValue();
    else throw new Error(`Unknown argument: ${arg}`);
  }

  return opts;
}

function readJsonFile(filePath, label) {
  const resolved = path.resolve(filePath);
  if (!existsSync(resolved)) {
    throw new Error(`${label} file not found: ${resolved}`);
  }
  return JSON.parse(readFileSync(resolved, "utf8"));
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
    if (!opts.edit) {
      printUsage();
      throw new Error("--edit is required.");
    }

    const edit = readJsonFile(opts.edit, "Edit timeline");
    const beats = opts.beats ? readJsonFile(opts.beats, "Beats") : undefined;
    const align = opts.align ? readJsonFile(opts.align, "Align") : undefined;

    const { errors, warnings } = lintEditTimeline(edit, {
      repoRoot: opts.repoRoot,
      beats,
      align,
      skipFileChecks: opts.skipFileChecks,
    });

    console.log(
      `Lint summary: ${errors.length} error(s), ${warnings.length} warning(s)`,
    );
    for (const err of errors) {
      console.error(formatIssueLine(err));
    }
    for (const warn of warnings) {
      console.warn(formatIssueLine(warn));
    }

    process.exit(errors.length > 0 ? 1 : 0);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
