#!/usr/bin/env node
// Build a 1-frame-per-cell transition sheet around cut points and impact/flash frames
// declared in edit.resolved.json so visual QA can inspect every cut/transition frame by frame.
//
// Usage:
//   node scripts/qa/transition-sheet.mjs <edit.resolved.json> <video.mp4> <out.png> [--radius 2] [--width 240] [--max-events 12]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const opts = {
    editPath: null,
    videoPath: null,
    outPath: null,
    radius: 2,
    width: 240,
    maxEvents: 12,
  };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--radius" && argv[i + 1]) opts.radius = Number(argv[++i]);
    else if (a === "--width" && argv[i + 1]) opts.width = Number(argv[++i]);
    else if (a === "--max-events" && argv[i + 1]) opts.maxEvents = Number(argv[++i]);
    else if (!a.startsWith("--")) pos.push(a);
    else {
      console.error(`Unknown or incomplete argument: ${a}`);
      process.exit(1);
    }
  }
  opts.editPath = pos[0] ?? null;
  opts.videoPath = pos[1] ?? null;
  opts.outPath = pos[2] ?? null;

  if (
    !opts.editPath ||
    !opts.videoPath ||
    !opts.outPath ||
    !Number.isInteger(opts.radius) ||
    opts.radius < 0 ||
    !Number.isInteger(opts.width) ||
    opts.width < 64 ||
    !Number.isInteger(opts.maxEvents) ||
    opts.maxEvents < 1
  ) {
    console.error(
      "Usage: node scripts/qa/transition-sheet.mjs <edit.resolved.json> <video.mp4> <out.png> [--radius 2] [--width 240] [--max-events 12]",
    );
    process.exit(1);
  }
  if (!fs.existsSync(opts.editPath)) {
    console.error(`Edit file not found: ${opts.editPath}`);
    process.exit(1);
  }
  if (!fs.existsSync(opts.videoPath)) {
    console.error(`Video file not found: ${opts.videoPath}`);
    process.exit(1);
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
const edit = JSON.parse(fs.readFileSync(opts.editPath, "utf8"));
const totalFrames = Math.max(1, edit.meta?.durationFrames ?? 1);

const eventMap = new Map();
const sortedShots = [...(edit.shots ?? [])].sort((a, b) => a.startFrame - b.startFrame);
for (let i = 1; i < sortedShots.length; i++) {
  const s = sortedShots[i];
  if (!eventMap.has(s.startFrame)) {
    eventMap.set(s.startFrame, `cut:${s.id}(${s.transitionIn?.type ?? "hard-cut"})`);
  }
}
for (const fx of edit.fxTrack ?? []) {
  if (fx.type === "impact-frame" || fx.type === "flash") {
    if (!eventMap.has(fx.startFrame)) {
      eventMap.set(fx.startFrame, `fx:${fx.type}`);
    }
  }
}

let events = [...eventMap.entries()]
  .sort((a, b) => a[0] - b[0])
  .slice(0, opts.maxEvents);

if (events.length === 0) {
  events = [[Math.min(totalFrames - 1, Math.floor(totalFrames / 2)), "midframe"]];
}

const cols = opts.radius * 2 + 1;
const rows = events.length;
const selectedFrames = [];
const rowLogs = [];

for (const [center, label] of events) {
  const rowFrames = [];
  for (let offset = -opts.radius; offset <= opts.radius; offset++) {
    const f = Math.min(totalFrames - 1, Math.max(0, center + offset));
    selectedFrames.push(f);
    rowFrames.push(`f=${f}`);
  }
  rowLogs.push(`  ${label} @${center}: ${rowFrames.join(" | ")}`);
}

// Unique sorted frame indices for ffmpeg select (if duplicates exist, map via trim or deduplicate cleanly)
const uniqueFrames = [...new Set(selectedFrames)].sort((a, b) => a - b);
const selectExpr = uniqueFrames.map((f) => `eq(n\\,${f})`).join("+");
const actualCols = Math.min(cols, uniqueFrames.length);
const actualRows = Math.max(1, Math.ceil(uniqueFrames.length / actualCols));

fs.mkdirSync(path.dirname(path.resolve(opts.outPath)), { recursive: true });

execFileSync(
  "ffmpeg",
  [
    "-loglevel",
    "error",
    "-y",
    "-i",
    opts.videoPath,
    "-vf",
    `select='${selectExpr}',scale=${opts.width}:-2,tile=${actualCols}x${actualRows}`,
    "-fps_mode",
    "vfr",
    "-frames:v",
    "1",
    opts.outPath,
  ],
  { stdio: "inherit", shell: false },
);

console.log(
  `Wrote ${opts.outPath} (${actualCols}x${actualRows}, ${uniqueFrames.length} frames covering ${rows} cut/impact event(s))`,
);
for (const line of rowLogs) {
  console.log(line);
}
