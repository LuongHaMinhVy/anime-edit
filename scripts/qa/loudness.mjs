#!/usr/bin/env node
// Measure EBU R128 integrated loudness (I), loudness range (LRA), true peak, and 1-second
// short-term loudness profile. Read-only FFmpeg filter pipeline; no shell execution.
//
// Usage:
//   node scripts/qa/loudness.mjs out/render.mp4
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const video = process.argv[2];
if (!video) {
  console.error("Usage: node scripts/qa/loudness.mjs <video.mp4>");
  process.exit(1);
}
if (!fs.existsSync(video)) {
  console.error(`File not found: ${video}`);
  process.exit(1);
}

const res = spawnSync(
  "ffmpeg",
  ["-hide_banner", "-i", video, "-af", "ebur128=peak=true", "-f", "null", "-"],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, shell: false }
);

if (res.error) {
  console.error(`Failed to run ffmpeg: ${res.error.message}`);
  process.exit(1);
}

const log = `${res.stdout ?? ""}\n${res.stderr ?? ""}`;
if (/Output file .* does not contain any stream|matches no streams/i.test(log)) {
  console.error(`No audio stream found in ${video}`);
  process.exit(2);
}
if (res.status !== 0) {
  console.error(res.stderr || `ffmpeg exited with code ${res.status}`);
  process.exit(1);
}

const integrated = log.match(/Integrated loudness:\s*\r?\n\s*I:\s*([-0-9.]+)\s*LUFS/);
const lra = log.match(/Loudness range:\s*\r?\n\s*LRA:\s*([-0-9.]+)\s*LU/);
const truePeak = log.match(/True peak:\s*\r?\n\s*Peak:\s*([-0-9.]+)\s*dBFS/);

if (!integrated && !truePeak) {
  console.error("Could not parse EBU R128 summary (does this file have an audio track?).");
  process.exit(2);
}

const iVal = integrated ? Number(integrated[1]) : null;
const lraVal = lra ? Number(lra[1]) : null;
const peakVal = truePeak ? Number(truePeak[1]) : null;

console.log(`Video: ${video}`);
if (iVal !== null) console.log(`  I (Integrated): ${iVal.toFixed(1)} LUFS`);
if (lraVal !== null) console.log(`  LRA (Range):    ${lraVal.toFixed(1)} LU`);
if (peakVal !== null) console.log(`  True Peak:      ${peakVal.toFixed(1)} dBFS`);

const perSec = new Map();
for (const m of log.matchAll(/t:\s*([0-9.]+)\s+TARGET:[^\r\n]*?\sS:\s*([-0-9.]+)/g)) {
  const t = Number(m[1]);
  const s = Number(m[2]);
  if (Math.abs(t - Math.round(t)) < 0.06 && Number.isFinite(s)) {
    perSec.set(Math.round(t), s);
  }
}
if (perSec.size > 0) {
  const ordered = [...perSec.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([sec, val]) => `${sec}s:${val.toFixed(1)}`);
  console.log("  Short-term (S, LUFS):", ordered.join(" "));
}

const warnings = [];
if (peakVal !== null && peakVal > -1.0) {
  warnings.push(`True peak ${peakVal.toFixed(1)} dBFS exceeds -1.0 dBFS (risk of clipping on web)`);
}
if (iVal !== null && iVal < -24.0) {
  warnings.push(`Integrated loudness ${iVal.toFixed(1)} LUFS is unusually quiet`);
}
if (warnings.length > 0) {
  console.log("Warnings:");
  for (const w of warnings) console.log(`  - ${w}`);
}
