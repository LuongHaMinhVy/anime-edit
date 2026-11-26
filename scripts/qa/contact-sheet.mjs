#!/usr/bin/env node
// Build a tiled contact sheet from a video at a fixed time interval for visual QA / critic review.
// Also prints the exact timestamp map of every tile cell so reviewers do not need burned-in fonts.
//
// Usage:
//   node scripts/qa/contact-sheet.mjs out/render.mp4 out/qa/sheet.png [--every 1] [--cols 6] [--rows 5] [--start 0] [--duration 30] [--width 480]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const opts = {
    video: null,
    out: null,
    every: 1,
    cols: 6,
    rows: 5,
    start: 0,
    duration: null,
    width: 480,
  };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--every" && argv[i + 1]) opts.every = Number(argv[++i]);
    else if (a === "--cols" && argv[i + 1]) opts.cols = Number(argv[++i]);
    else if (a === "--rows" && argv[i + 1]) opts.rows = Number(argv[++i]);
    else if (a === "--start" && argv[i + 1]) opts.start = Number(argv[++i]);
    else if (a === "--duration" && argv[i + 1]) opts.duration = Number(argv[++i]);
    else if (a === "--width" && argv[i + 1]) opts.width = Number(argv[++i]);
    else if (!a.startsWith("--")) pos.push(a);
    else {
      console.error(`Unknown or incomplete argument: ${a}`);
      process.exit(1);
    }
  }
  opts.video = pos[0] ?? null;
  opts.out = pos[1] ?? null;

  const valid =
    opts.video &&
    opts.out &&
    Number.isFinite(opts.every) &&
    opts.every > 0 &&
    Number.isInteger(opts.cols) &&
    opts.cols > 0 &&
    Number.isInteger(opts.rows) &&
    opts.rows > 0 &&
    Number.isFinite(opts.start) &&
    opts.start >= 0 &&
    (opts.duration === null || (Number.isFinite(opts.duration) && opts.duration > 0)) &&
    Number.isInteger(opts.width) &&
    opts.width >= 64;

  if (!valid) {
    console.error(
      "Usage: node scripts/qa/contact-sheet.mjs <video.mp4> <out.png> [--every 1] [--cols 6] [--rows 5] [--start 0] [--duration <sec>] [--width 480]"
    );
    process.exit(1);
  }
  if (!fs.existsSync(opts.video)) {
    console.error(`File not found: ${opts.video}`);
    process.exit(1);
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });

const ffArgs = ["-loglevel", "error", "-y"];
if (opts.start > 0) ffArgs.push("-ss", String(opts.start));
if (opts.duration !== null) ffArgs.push("-t", String(opts.duration));
ffArgs.push(
  "-i",
  opts.video,
  "-vf",
  `fps=1/${opts.every},scale=${opts.width}:-1,tile=${opts.cols}x${opts.rows}`,
  "-frames:v",
  "1",
  opts.out
);

execFileSync("ffmpeg", ffArgs, { stdio: "inherit", shell: false });

console.log(
  `Wrote ${opts.out} (${opts.cols}x${opts.rows}, every ${opts.every}s from t=${opts.start}s, cell width ${opts.width}px)`
);
for (let r = 0; r < opts.rows; r++) {
  const rowCells = [];
  for (let c = 0; c < opts.cols; c++) {
    const idx = r * opts.cols + c;
    const t = opts.start + idx * opts.every;
    rowCells.push(`${t.toFixed(2)}s`);
  }
  console.log(`  row ${r + 1}: ${rowCells.join(" | ")}`);
}
