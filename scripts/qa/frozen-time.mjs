#!/usr/bin/env node
// Report near-frozen stretches in a render by measuring frame-to-frame luma difference at a fixed
// sample rate (default 10 fps). Read-only FFmpeg filter pipeline; no shell execution.
//
// Usage:
//   node scripts/qa/frozen-time.mjs out/render.mp4 [--threshold 0.35] [--fps 10] [--max-run 0.6]
import { spawnSync } from "node:child_process";
import fs from "node:fs";

function parseArgs(argv) {
  const opts = { video: null, threshold: 0.35, fps: 10, maxRun: 0.6 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--threshold" && argv[i + 1]) {
      opts.threshold = Number(argv[++i]);
    } else if (a === "--fps" && argv[i + 1]) {
      opts.fps = Number(argv[++i]);
    } else if (a === "--max-run" && argv[i + 1]) {
      opts.maxRun = Number(argv[++i]);
    } else if (!a.startsWith("--") && !opts.video) {
      opts.video = a;
    } else {
      console.error(`Unknown or incomplete argument: ${a}`);
      process.exit(1);
    }
  }
  if (
    !opts.video ||
    !Number.isFinite(opts.threshold) ||
    opts.threshold <= 0 ||
    !Number.isFinite(opts.fps) ||
    opts.fps <= 0 ||
    !Number.isFinite(opts.maxRun) ||
    opts.maxRun <= 0
  ) {
    console.error(
      "Usage: node scripts/qa/frozen-time.mjs <video.mp4> [--threshold 0.35] [--fps 10] [--max-run 0.6]"
    );
    process.exit(1);
  }
  if (!fs.existsSync(opts.video)) {
    console.error(`File not found: ${opts.video}`);
    process.exit(1);
  }
  return opts;
}

const { video, threshold, fps, maxRun } = parseArgs(process.argv.slice(2));

const filter = `fps=${fps},scale=320:-1,format=gray,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG`;
const res = spawnSync(
  "ffmpeg",
  ["-hide_banner", "-i", video, "-vf", filter, "-an", "-f", "null", "-"],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, shell: false }
);

if (res.error) {
  console.error(`Failed to run ffmpeg: ${res.error.message}`);
  process.exit(1);
}
if (res.status !== 0) {
  console.error(res.stderr || `ffmpeg exited with code ${res.status}`);
  process.exit(1);
}

const combined = `${res.stdout ?? ""}\n${res.stderr ?? ""}`;
const yavgs = [];
for (const m of combined.matchAll(/lavfi\.signalstats\.YAVG=([0-9.]+)/g)) {
  yavgs.push(Number(m[1]));
}

if (yavgs.length === 0) {
  console.error("No frame luma differences parsed from ffmpeg output.");
  process.exit(1);
}

const step = 1 / fps;
const totalDurationSec = yavgs.length * step;
const runs = [];
let frozenCount = 0;
let curStart = null;
let curLen = 0;

// tblend outputs N-1 differences for N sampled frames; sample i corresponds to transition (i -> i+1).
for (let i = 0; i < yavgs.length; i++) {
  if (yavgs[i] < threshold) {
    frozenCount++;
    if (curStart === null) curStart = i * step;
    curLen++;
  } else if (curStart !== null) {
    runs.push({ start: curStart, end: i * step, duration: curLen * step });
    curStart = null;
    curLen = 0;
  }
}
if (curStart !== null) {
  runs.push({ start: curStart, end: yavgs.length * step, duration: curLen * step });
}

const frozenSec = frozenCount * step;
const per30s = totalDurationSec > 0 ? (frozenSec / totalDurationSec) * 30 : 0;
const longest = runs.reduce((m, r) => Math.max(m, r.duration), 0);
const overLimit = runs.filter((r) => r.duration > maxRun);

console.log(`Video: ${video}`);
console.log(
  `Samples: ${yavgs.length} @ ${fps} fps (~${totalDurationSec.toFixed(1)}s) | threshold YAVG < ${threshold}`
);
console.log(
  `Near-frozen total: ${frozenSec.toFixed(1)}s (${per30s.toFixed(2)}s per 30s) | longest stretch: ${longest.toFixed(1)}s`
);

if (runs.length === 0) {
  console.log("Stretches: none");
} else {
  console.log(
    "Stretches:",
    runs
      .map((r) => `${r.start.toFixed(1)}-${r.end.toFixed(1)}s (${r.duration.toFixed(1)}s)`)
      .join(", ")
  );
}

if (overLimit.length > 0) {
  console.log(
    `Flagged (> ${maxRun}s):`,
    overLimit
      .map((r) => `${r.start.toFixed(1)}-${r.end.toFixed(1)}s (${r.duration.toFixed(1)}s)`)
      .join(", ")
  );
}
