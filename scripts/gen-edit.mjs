import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSafeArea } from "../src/engine/safeArea.ts";
import {
  ASPECT_DIMENSIONS,
  computeMinSafeScale,
  scaleFrames,
  seededRandom,
} from "../src/engine/timing.ts";
import { getStylePack } from "../src/styles/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "..");
const SUPPORTED_FPS = new Set([24, 30, 60]);

function round4(value) {
  return Math.round(value * 10000) / 10000;
}

function assertSupportedFps(fps, context = "fps") {
  if (!SUPPORTED_FPS.has(fps)) {
    throw new Error(
      `Unsupported ${context} "${String(fps)}". Supported values are 24, 30, or 60.`,
    );
  }
}

function cloneRetime(retime) {
  return {
    mode: retime.mode,
    ...(typeof retime.rate === "number" ? { rate: retime.rate } : {}),
    ...(Array.isArray(retime.curve)
      ? { curve: retime.curve.map((pt) => ({ t: pt.t, speed: pt.speed })) }
      : {}),
    interpolation: retime.interpolation,
  };
}

/**
 * Computes the analytical ratio (outputSeconds / inputSeconds) for a RetimeSpec,
 * matching scripts/lib/retime/ffmpeg-pts.mjs so source durations satisfy prep:clips.
 */
function computeEffectiveOutputRatio(retime) {
  if (retime.mode === "constant") {
    const rate = retime.rate ?? 1;
    return rate > 0 ? 1 / rate : 1;
  }

  if (retime.mode === "velocity" && Array.isArray(retime.curve) && retime.curve.length > 0) {
    const sorted = [...retime.curve].sort((a, b) => a.t - b.t);
    const points = [];
    if (sorted[0].t > 0) {
      points.push({ t: 0, speed: sorted[0].speed });
    }
    for (const pt of sorted) {
      points.push(pt);
    }
    if (points[points.length - 1].t < 1) {
      points.push({ t: 1, speed: points[points.length - 1].speed });
    }
    if (points.length === 1) {
      return 1 / Math.max(0.05, points[0].speed);
    }

    let ratio = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const dt = points[i + 1].t - points[i].t;
      if (dt <= 1e-6) continue;
      const v0 = Math.max(0.05, points[i].speed);
      const v1 = Math.max(0.05, points[i + 1].speed);
      if (Math.abs(v1 - v0) < 1e-4) {
        ratio += dt / v0;
      } else {
        const slope = (v1 - v0) / dt;
        ratio += Math.log(v1 / v0) / slope;
      }
    }
    return ratio > 0 ? ratio : 1;
  }

  return 1;
}

function normalizeSections(rawSections, ratio, totalFrames) {
  if (!Array.isArray(rawSections) || rawSections.length === 0) {
    return [{ startFrame: 0, endFrame: totalFrames, label: "drop", avgEnergy: 0.5 }];
  }

  const rescaled = [];
  let prevEnd = 0;
  for (let i = 0; i < rawSections.length; i++) {
    const sec = rawSections[i];
    const startFrame = i === 0 ? 0 : prevEnd;
    const rawEnd =
      i === rawSections.length - 1
        ? totalFrames
        : Math.min(totalFrames, Math.max(startFrame, Math.round(sec.endFrame * ratio)));
    if (rawEnd > startFrame) {
      rescaled.push({
        startFrame,
        endFrame: rawEnd,
        label: sec.label,
        avgEnergy: sec.avgEnergy,
      });
      prevEnd = rawEnd;
    }
  }

  if (rescaled.length === 0) {
    return [{ startFrame: 0, endFrame: totalFrames, label: "drop", avgEnergy: 0.5 }];
  }
  rescaled[rescaled.length - 1].endFrame = totalFrames;
  return rescaled;
}

function getSectionAtFrame(sections, frame) {
  for (const sec of sections) {
    if (frame >= sec.startFrame && frame < sec.endFrame) {
      return sec;
    }
  }
  return sections[sections.length - 1];
}

function planCutPoints(totalFrames, fps, beatsList, sections, stylePack, rng) {
  const cuts = [0];
  let cursor = 0;
  const tol = scaleFrames(stylePack.beatSyncToleranceFramesAt30 ?? 2, fps);

  while (cursor < totalFrames) {
    const section = getSectionAtFrame(sections, cursor);
    const kind = section.label === "drop" ? "drop" : "buildup";
    const [minSec, maxSec] = stylePack.shotDurationSec[kind];
    let targetSec = minSec + rng() * (maxSec - minSec);
    if (stylePack.id === "ae-flow-overdrive" && kind === "drop") {
      const sectionLen = Math.max(1, section.endFrame - section.startFrame);
      const progress = Math.min(1, Math.max(0, (cursor - section.startFrame) / sectionLen));
      const accelBase = maxSec - progress * (maxSec - minSec);
      const jitter = (rng() - 0.5) * (maxSec - minSec) * 0.25;
      targetSec = Math.min(maxSec, Math.max(minSec, accelBase + jitter));
    }

    const minFrames = Math.max(2, Math.round(minSec * fps));
    const maxFrames = Math.max(minFrames, Math.round(maxSec * fps));
    const remaining = totalFrames - cursor;

    if (remaining <= maxFrames) {
      cuts.push(totalFrames);
      break;
    }

    const idealEnd = cursor + Math.round(targetSec * fps);
    const winLo = cursor + minFrames;
    const winHi = Math.min(totalFrames, cursor + maxFrames);

    // Prefer snapping to a drop section boundary if one lies cleanly ahead
    let chosenEnd = null;
    if (
      section.endFrame < totalFrames &&
      section.endFrame >= winLo &&
      section.endFrame <= Math.min(totalFrames, winHi + tol)
    ) {
      chosenEnd = section.endFrame;
    }

    if (chosenEnd === null) {
      let bestBeat = null;
      let bestScore = Infinity;
      const searchHi = Math.min(totalFrames, winHi + tol);
      for (const b of beatsList) {
        if (b.frame < winLo || b.frame > searchHi) continue;
        const kindBonus =
          (b.kind === "drop" ? 4 : b.kind === "kick" ? 2 : 0) * (fps / 30);
        const score = Math.abs(b.frame - idealEnd) - kindBonus;
        if (score < bestScore) {
          bestScore = score;
          bestBeat = b;
        }
      }
      if (bestBeat) {
        chosenEnd = bestBeat.frame;
      }
    }

    if (chosenEnd === null) {
      chosenEnd = Math.min(totalFrames, Math.max(winLo, idealEnd));
    }

    // Avoid leaving a tiny orphan tail shot at the end
    const tail = totalFrames - chosenEnd;
    if (tail > 0 && tail < Math.max(2, Math.round(minFrames * 0.6))) {
      chosenEnd = totalFrames;
    }

    if (chosenEnd <= cursor) {
      chosenEnd = Math.min(totalFrames, cursor + minFrames);
    }

    cuts.push(chosenEnd);
    cursor = chosenEnd;
  }

  if (cuts[cuts.length - 1] !== totalFrames) {
    cuts[cuts.length - 1] = totalFrames;
  }
  return cuts;
}

function resolveClipShotSize(clip) {
  return clip.shotSize ?? "medium";
}

function resolveClipMood(clip) {
  return clip.mood ?? (clip.brightness < 0.42 ? "dark" : "bright");
}

function selectClip(clips, prevClip, isDrop, usageCount, rng) {
  let candidates =
    clips.length > 1 && prevClip
      ? clips.filter((c) => c.id !== prevClip.id)
      : clips;

  // Avoid consecutive tight close-ups when wider/medium alternatives exist
  if (prevClip && resolveClipShotSize(prevClip) === "closeup") {
    const nonCloseups = candidates.filter((c) => resolveClipShotSize(c) !== "closeup");
    if (nonCloseups.length > 0) {
      candidates = nonCloseups;
    }
  }

  const prevSize = prevClip ? resolveClipShotSize(prevClip) : null;
  const prevMood = prevClip ? resolveClipMood(prevClip) : null;

  const scored = candidates
    .map((clip, orderIdx) => {
      const uses = usageCount.get(clip.id) ?? 0;
      const size = resolveClipShotSize(clip);
      const mood = resolveClipMood(clip);
      let score = -uses * 0.35;
      if (isDrop) {
        score += clip.motionScore * 0.65;
      } else {
        score += (1 - Math.abs(clip.motionScore - 0.45)) * 0.2;
      }
      if (prevSize && size !== prevSize) {
        score += 0.3;
      }
      if (prevMood && mood !== prevMood) {
        score += 0.25;
      }
      return { clip, score, orderIdx };
    })
    .sort((a, b) => b.score - a.score || a.orderIdx - b.orderIdx);

  const bestScore = scored[0].score;
  const topPool = scored.filter((item) => item.score >= bestScore - 0.18);
  const pickIdx = Math.floor(rng() * topPool.length);
  return topPool[pickIdx].clip;
}

function canAddStrobe(strobeStarts, frame, fps, maxPerSecond = 2) {
  const candidate = [...strobeStarts, frame].sort((a, b) => a - b);
  for (let i = 0; i <= candidate.length - (maxPerSecond + 1); i++) {
    if (candidate[i + maxPerSecond] - candidate[i] < fps) {
      return false;
    }
  }
  return true;
}

function selectTransition(
  index,
  startFrame,
  shotLen,
  prevShotLen,
  isDrop,
  hasBeatAtCut,
  stylePack,
  fps,
  rng,
  transitionFlashStarts,
) {
  if (index === 0) {
    return { type: "hard-cut", durationFrames: 0 };
  }

  const pool = stylePack.transitions;
  let chosen = pool[Math.floor(rng() * pool.length)];

  if (stylePack.id === "hard-beat-impact" && isDrop && hasBeatAtCut && rng() < 0.5) {
    const hardCut = pool.find((t) => t.type === "hard-cut");
    if (hardCut) {
      chosen = hardCut;
    }
  }

  if (
    chosen.type === "flash" &&
    !canAddStrobe(transitionFlashStarts, startFrame, fps, 2)
  ) {
    chosen = { type: "hard-cut", durationAt30: 0 };
  }

  const maxAllowedAt30 = Math.floor(
    (Math.min(shotLen, prevShotLen) / (fps / 30)) * 0.4,
  );
  const clampedAt30 = Math.min(chosen.durationAt30, maxAllowedAt30);
  if (clampedAt30 <= 0 || chosen.type === "hard-cut") {
    return { type: "hard-cut", durationFrames: 0 };
  }

  if (chosen.type === "flash") {
    transitionFlashStarts.push(startFrame);
  }

  return {
    type: chosen.type,
    durationFrames: scaleFrames(clampedAt30, fps),
  };
}

function computeSourceAndRetime(clip, requiredFrames, fps, defaultRetime, rng) {
  // Small +2 frame buffer so FFmpeg frame rounding never under-delivers in prep:clips
  const requiredOutSec = (requiredFrames + 2) / fps;
  const clipAvail = Math.max(0.05, clip.outSec - clip.inSec);
  const baseRatio = computeEffectiveOutputRatio(defaultRetime);
  const neededInSec = requiredOutSec / baseRatio;

  if (neededInSec <= clipAvail) {
    const maxOffset = Math.max(0, clipAvail - neededInSec);
    const inSec = round4(clip.inSec + rng() * maxOffset);
    const outSec = round4(Math.min(clip.outSec, inSec + neededInSec));
    return {
      source: {
        path: clip.sourcePath,
        inSec,
        outSec,
      },
      retime: cloneRetime(defaultRetime),
      holdLastFrame: false,
    };
  }

  const rawRate = (clipAvail * 0.94) / requiredOutSec;
  const clampedRate = Math.max(0.25, Math.min(1.0, Math.floor(rawRate * 1000) / 1000));
  const needsHold = clipAvail / clampedRate < requiredOutSec;

  return {
    source: {
      path: clip.sourcePath,
      inSec: round4(clip.inSec),
      outSec: round4(clip.outSec),
    },
    retime: {
      mode: "constant",
      rate: clampedRate,
      interpolation: defaultRetime.interpolation,
    },
    holdLastFrame: needsHold,
  };
}

function buildFxTrack({
  beatsList,
  sections,
  shots = [],
  stylePack,
  fps,
  totalFrames,
  initialStrobeStarts = [],
}) {
  const fxTrack = [];
  const strobeStarts = [...initialStrobeStarts];
  let fxIdx = 1;

  const canEmitStrobe = (frame) => canAddStrobe(strobeStarts, frame, fps, 2);

  const nextFxId = () => `fx_${String(fxIdx++).padStart(3, "0")}`;

  if (stylePack.id === "cinematic-typo") {
    fxTrack.push({
      id: nextFxId(),
      startFrame: 0,
      endFrame: totalFrames,
      type: "letterbox",
      params: { barRatio: stylePack.grade.letterbox || 0.1 },
    });
    return fxTrack;
  }

  const isInDrop = (frame) => {
    const sec = getSectionAtFrame(sections, frame);
    return sec.label === "drop";
  };

  if (stylePack.fx.flickerAmplitude && stylePack.fx.flickerAmplitude > 0) {
    fxTrack.push({
      id: nextFxId(),
      startFrame: 0,
      endFrame: totalFrames,
      type: "flicker",
      params: {
        amplitude: stylePack.fx.flickerAmplitude,
        speedHz: 11,
      },
    });
  }

  if (stylePack.fx.bloomSwellOnIntro && totalFrames > 1) {
    const swellEnd = Math.min(totalFrames, scaleFrames(10, fps));
    if (swellEnd > 0) {
      fxTrack.push({
        id: nextFxId(),
        startFrame: 0,
        endFrame: swellEnd,
        type: "bloom-swell",
        params: {
          intensity: 0.45,
          color: "#ffdcf0",
        },
      });
    }
  }

  if (stylePack.fx.timeSliceOnDrop && shots.length > 2) {
    const sliceDur = Math.max(2, scaleFrames(4, fps));
    const minSpacing = Math.max(fps, scaleFrames(24, fps));
    let lastSliceStart = -minSpacing;
    let sliceCount = 0;

    for (let i = 1; i < shots.length && sliceCount < 3; i++) {
      const s = shots[i];
      if (!isInDrop(s.startFrame)) continue;
      if (s.startFrame - lastSliceStart < minSpacing) continue;
      if (s.endFrame - s.startFrame < sliceDur) continue;

      fxTrack.push({
        id: nextFxId(),
        startFrame: s.startFrame,
        endFrame: Math.min(totalFrames, s.startFrame + sliceDur),
        type: "time-slice",
        params: {
          slices: 5,
          frameOffset: 2,
          direction: "horizontal",
        },
      });
      lastSliceStart = s.startFrame;
      sliceCount += 1;
    }
  }

  if (stylePack.fx.timeWarpRgbOnLateDrop && totalFrames > scaleFrames(8, fps)) {
    const dropSections = sections.filter((s) => s.label === "drop");
    let warpStart = Math.round(totalFrames * 0.55);
    if (dropSections.length > 0) {
      const firstDrop = dropSections[0];
      warpStart = Math.round((firstDrop.startFrame + firstDrop.endFrame) / 2);
    }
    if (warpStart < totalFrames - 1) {
      fxTrack.push({
        id: nextFxId(),
        startFrame: warpStart,
        endFrame: totalFrames,
        type: "time-warp-rgb",
        params: {
          redOffset: 2,
          greenOffset: 0,
          blueOffset: -2,
          prismPx: 1.2,
        },
      });
    }
  }

  if (stylePack.fx.splitCurtainOnDrop && shots.length > 2) {
    const curtainDur = Math.max(4, scaleFrames(6, fps));
    const minSpacing = Math.max(fps * 2, scaleFrames(60, fps));
    let lastCurtain = -minSpacing;
    let curtainCount = 0;

    for (let i = 1; i < shots.length && curtainCount < 3; i++) {
      const s = shots[i];
      if (!isInDrop(s.startFrame)) continue;
      if (s.startFrame - lastCurtain < minSpacing) continue;
      if (s.endFrame - s.startFrame < curtainDur) continue;

      fxTrack.push({
        id: nextFxId(),
        startFrame: s.startFrame,
        endFrame: Math.min(totalFrames, s.startFrame + curtainDur),
        type: "split-curtain",
        params: {
          color: curtainCount % 2 === 0 ? "#05070c" : "#ffffff",
          orientation: "vertical",
          opacity: curtainCount % 2 === 0 ? 0.92 : 0.78,
        },
      });
      lastCurtain = s.startFrame;
      curtainCount += 1;
    }
  }

  if (stylePack.fx.desatPulseOnBeat && beatsList.length > 0) {
    const desatDur = Math.max(1, scaleFrames(2, fps));
    const minSpacing = Math.max(scaleFrames(18, fps), Math.round(fps * 0.6));
    let lastDesat = -minSpacing;
    let desatCount = 0;

    for (const b of beatsList) {
      if (desatCount >= 6 || b.frame >= totalFrames - desatDur) break;
      if (!isInDrop(b.frame)) continue;
      if (b.frame - lastDesat < minSpacing) continue;

      fxTrack.push({
        id: nextFxId(),
        startFrame: b.frame,
        endFrame: Math.min(totalFrames, b.frame + desatDur),
        type: "desat-pulse",
        params: {
          amount: 0.9,
          tint: "#c8d6e8",
        },
      });
      lastDesat = b.frame;
      desatCount += 1;
    }
  }

  if (stylePack.id === "hard-beat-impact") {
    const impactDur = Math.max(1, scaleFrames(stylePack.fx.impactFramesAt30 || 2, fps));
    const rgbDur = scaleFrames(4, fps);
    const flashDur = scaleFrames(3, fps);

    if (stylePack.fx.flashOnDrop) {
      for (const sec of sections) {
        if (sec.label === "drop" && sec.startFrame < totalFrames && canEmitStrobe(sec.startFrame)) {
          strobeStarts.push(sec.startFrame);
          fxTrack.push({
            id: nextFxId(),
            startFrame: sec.startFrame,
            endFrame: Math.min(totalFrames, sec.startFrame + flashDur),
            type: "flash",
            params: { opacity: 0.65 },
          });
        }
      }
    }

    const dropBeats = beatsList.filter(
      (b) =>
        b.frame < totalFrames &&
        (isInDrop(b.frame) || b.kind === "drop") &&
        (b.kind === "kick" || b.kind === "drop" || b.strength >= 0.7),
    );

    let impactCount = 0;
    for (const b of dropBeats) {
      if (
        stylePack.fx.impactFrameEnabled &&
        !strobeStarts.includes(b.frame) &&
        canEmitStrobe(b.frame)
      ) {
        strobeStarts.push(b.frame);
        impactCount += 1;
        fxTrack.push({
          id: nextFxId(),
          startFrame: b.frame,
          endFrame: Math.min(totalFrames, b.frame + impactDur),
          type: "impact-frame",
          params: {
            variant: stylePack.fx.impactVariant,
            strength: 0.9,
          },
        });
      }

      if (stylePack.fx.rgbSplitOnKick) {
        fxTrack.push({
          id: nextFxId(),
          startFrame: b.frame,
          endFrame: Math.min(totalFrames, b.frame + rgbDur),
          type: "rgb-split",
          params: {
            offsetPx: 10,
            decayFrames: rgbDur,
          },
        });
      }
    }

    if (stylePack.fx.impactFrameEnabled && impactCount === 0) {
      for (const b of dropBeats) {
        if (canEmitStrobe(b.frame)) {
          strobeStarts.push(b.frame);
          fxTrack.push({
            id: nextFxId(),
            startFrame: b.frame,
            endFrame: Math.min(totalFrames, b.frame + impactDur),
            type: "impact-frame",
            params: {
              variant: stylePack.fx.impactVariant,
              strength: 0.9,
            },
          });
          break;
        }
      }
    }

    fxTrack.sort((a, b) => a.startFrame - b.startFrame);
    return fxTrack;
  }

  // velocity-flow
  const pulseDur = scaleFrames(6, fps);
  const flashDur = scaleFrames(3, fps);

  if (stylePack.fx.flashOnDrop) {
    for (const sec of sections) {
      if (sec.label === "drop" && sec.startFrame < totalFrames && canEmitStrobe(sec.startFrame)) {
        strobeStarts.push(sec.startFrame);
        fxTrack.push({
          id: nextFxId(),
          startFrame: sec.startFrame,
          endFrame: Math.min(totalFrames, sec.startFrame + flashDur),
          type: "flash",
          params: { opacity: 0.45 },
        });
      }
    }
  }

  for (const b of beatsList) {
    if (b.frame >= totalFrames) continue;
    if (b.kind === "drop" || (isInDrop(b.frame) && b.kind === "kick")) {
      if (stylePack.fx.vignettePulse) {
        fxTrack.push({
          id: nextFxId(),
          startFrame: b.frame,
          endFrame: Math.min(totalFrames, b.frame + pulseDur),
          type: "vignette-pulse",
          params: { intensity: 0.25 },
        });
      }
      if (
        stylePack.fx.flashOnDrop &&
        b.kind === "drop" &&
        !strobeStarts.includes(b.frame) &&
        canEmitStrobe(b.frame)
      ) {
        strobeStarts.push(b.frame);
        fxTrack.push({
          id: nextFxId(),
          startFrame: b.frame,
          endFrame: Math.min(totalFrames, b.frame + flashDur),
          type: "flash",
          params: { opacity: 0.45 },
        });
      }
    }
  }

  fxTrack.sort((a, b) => a.startFrame - b.startFrame);
  return fxTrack;
}

function buildTextTrack({
  title,
  hasExplicitTitle = false,
  noText = false,
  aspect,
  width,
  stylePack,
  sections,
  fps,
  totalFrames,
}) {
  if (noText || (stylePack.text.noAutoText && !hasExplicitTitle)) {
    return [];
  }

  const safe = getSafeArea(aspect);
  const centerX = round4((safe.left + safe.right) / 2);
  const safeH = safe.bottom - safe.top;
  const titleY = round4(safe.top + safeH * 0.35);
  const punchY = round4(safe.top + safeH * 0.55);
  const quoteY = round4(safe.top + safeH * 0.72);

  const items = [];
  let textIdx = 1;
  const nextId = () => `txt_${String(textIdx++).padStart(3, "0")}`;

  const titleEnd = Math.min(totalFrames, scaleFrames(45, fps));
  if (titleEnd > 0) {
    items.push({
      id: nextId(),
      startFrame: 0,
      endFrame: titleEnd,
      text: title,
      role: "title",
      x: centerX,
      y: titleY,
      fontSize: Math.max(24, Math.round(width * 0.062)),
      entrance: stylePack.text.defaultEntrance,
      exit: stylePack.text.defaultExit,
      color: stylePack.text.textColor,
      align: "center",
    });
  }

  const firstDrop = sections.find((s) => s.label === "drop");
  if (stylePack.id === "cinematic-typo") {
    const quoteStart = Math.min(
      Math.max(titleEnd, Math.round(totalFrames * 0.35)),
      Math.max(0, totalFrames - 2),
    );
    const quoteEnd = Math.min(totalFrames, quoteStart + scaleFrames(60, fps));
    if (quoteEnd > quoteStart) {
      items.push({
        id: nextId(),
        startFrame: quoteStart,
        endFrame: quoteEnd,
        text: "SILENCE BEFORE THE FALL",
        role: "quote",
        x: centerX,
        y: quoteY,
        fontSize: Math.max(20, Math.round(width * 0.042)),
        entrance: stylePack.text.defaultEntrance,
        exit: stylePack.text.defaultExit,
        color: stylePack.text.accentColor,
        align: "center",
      });
    }
  } else if (firstDrop && firstDrop.startFrame < totalFrames - 1) {
    const punchStart = firstDrop.startFrame;
    const punchEnd = Math.min(totalFrames, punchStart + scaleFrames(24, fps));
    if (punchEnd > punchStart) {
      items.push({
        id: nextId(),
        startFrame: punchStart,
        endFrame: punchEnd,
        text: stylePack.id === "hard-beat-impact" ? "IMPACT" : "FLOW",
        role: "punch",
        x: centerX,
        y: punchY,
        fontSize: Math.max(28, Math.round(width * 0.075)),
        entrance: stylePack.text.defaultEntrance,
        exit: stylePack.text.defaultExit,
        color: stylePack.text.accentColor,
        align: "center",
      });
    }
  }

  return items;
}

function buildAudioSfx({ sfxMap, shots, sections, totalFrames }) {
  if (!sfxMap || typeof sfxMap !== "object") {
    return [];
  }
  const sfx = [];
  let idx = 1;

  if (sfxMap.impact) {
    for (const sec of sections) {
      if (sec.label === "drop" && sec.startFrame < totalFrames) {
        sfx.push({
          id: `sfx_${String(idx++).padStart(3, "0")}`,
          src: sfxMap.impact,
          startFrame: sec.startFrame,
          volume: 0.85,
        });
      }
    }
  }

  if (sfxMap.whip) {
    for (const shot of shots) {
      if (shot.transitionIn.type.startsWith("whip-") && shot.startFrame < totalFrames) {
        sfx.push({
          id: `sfx_${String(idx++).padStart(3, "0")}`,
          src: sfxMap.whip,
          startFrame: Math.max(0, shot.startFrame - 2),
          volume: 0.75,
        });
      }
    }
  }

  return sfx;
}

/**
 * Generates a deterministic, beat-snapped, strobe-safe and safe-area-compliant
 * EditTimeline from beats.json, clips.catalog.json, and a StylePackId.
 */
export function generateEditTimeline({
  beats,
  catalog,
  style,
  aspect = "9:16",
  fps,
  title,
  noText = false,
  seed = 1,
  sfxMap,
}) {
  if (!beats || typeof beats !== "object") {
    throw new Error("generateEditTimeline requires a valid beats object.");
  }
  if (!catalog || !Array.isArray(catalog.clips) || catalog.clips.length === 0) {
    throw new Error("generateEditTimeline requires a catalog with at least one clip.");
  }
  assertSupportedFps(beats.fps, "beats.fps");

  const targetFps = fps ?? beats.fps;
  assertSupportedFps(targetFps, "fps");

  const dimensions = ASPECT_DIMENSIONS[aspect];
  if (!dimensions) {
    throw new Error(
      `Unsupported aspect "${String(aspect)}". Supported: ${Object.keys(ASPECT_DIMENSIONS).join(", ")}.`,
    );
  }

  const stylePack = getStylePack(style);
  const { width, height } = dimensions;
  const resolvedSeed = Number.isFinite(seed) ? Math.trunc(seed) : 1;
  const rng = seededRandom(resolvedSeed);

  const ratio = targetFps / beats.fps;
  const totalFrames =
    targetFps === beats.fps
      ? beats.totalFrames
      : Math.max(1, Math.round(beats.totalFrames * ratio));

  const beatsList = (beats.beats ?? [])
    .map((b) => ({
      ...b,
      frame: Math.min(totalFrames, Math.max(0, Math.round(b.frame * ratio))),
    }))
    .sort((a, b) => a.frame - b.frame);

  const sections = normalizeSections(beats.sections, ratio, totalFrames);
  const cuts = planCutPoints(totalFrames, targetFps, beatsList, sections, stylePack, rng);

  const beatFrameSet = new Set(beatsList.map((b) => b.frame));
  const draftShots = [];
  const transitionFlashStarts = [];
  const clipUsageCount = new Map();
  let prevClip = null;

  for (let i = 0; i < cuts.length - 1; i++) {
    const startFrame = cuts[i];
    const endFrame = cuts[i + 1];
    const shotLen = endFrame - startFrame;
    const prevShotLen = i > 0 ? cuts[i] - cuts[i - 1] : shotLen;

    const section = getSectionAtFrame(sections, startFrame);
    const isDrop = section.label === "drop";
    const clip = selectClip(catalog.clips, prevClip, isDrop, clipUsageCount, rng);
    prevClip = clip;
    clipUsageCount.set(clip.id, (clipUsageCount.get(clip.id) ?? 0) + 1);

    const hasBeatAtCut = beatFrameSet.has(startFrame);
    const transitionIn = selectTransition(
      i,
      startFrame,
      shotLen,
      prevShotLen,
      isDrop,
      hasBeatAtCut,
      stylePack,
      targetFps,
      rng,
      transitionFlashStarts,
    );

    const hasKickOrDropNearStart = beatsList.some(
      (b) =>
        (b.kind === "kick" || b.kind === "drop") &&
        Math.abs(b.frame - startFrame) <= scaleFrames(2, targetFps),
    );

    const applyShake =
      stylePack.camera.shakeIntensity > 0 && (isDrop || hasKickOrDropNearStart);

    const camera =
      stylePack.camera.punchOnStart > 0 || applyShake
        ? {
            ...(stylePack.camera.punchOnStart > 0
              ? { punchOnStart: stylePack.camera.punchOnStart }
              : {}),
            ...(applyShake
              ? {
                  shake: {
                    intensity: stylePack.camera.shakeIntensity,
                    decayFrames: scaleFrames(stylePack.camera.shakeDecayAt30, targetFps),
                    axis: "xy",
                  },
                }
              : {}),
          }
        : undefined;

    draftShots.push({
      id: `shot_${String(i + 1).padStart(3, "0")}`,
      clipId: clip.id,
      clip,
      startFrame,
      endFrame,
      transitionIn,
      camera,
    });
  }

  const shots = draftShots.map((draft, i) => {
    const nextDraft = i + 1 < draftShots.length ? draftShots[i + 1] : null;
    const outgoingOverlapFrames =
      nextDraft && nextDraft.transitionIn.type !== "hard-cut"
        ? nextDraft.transitionIn.durationFrames
        : 0;
    const requiredFrames = draft.endFrame - draft.startFrame + outgoingOverlapFrames;

    const { source, retime, holdLastFrame } = computeSourceAndRetime(
      draft.clip,
      requiredFrames,
      targetFps,
      stylePack.defaultRetime,
      rng,
    );

    const isMotionTransition = (t) =>
      Boolean(
        t &&
          (t.startsWith("whip-") ||
            t.startsWith("spin-") ||
            t === "film-strip"),
      );
    const hasWhip =
      isMotionTransition(draft.transitionIn.type) ||
      Boolean(nextDraft && isMotionTransition(nextDraft.transitionIn.type));
    const shakeIntensity = draft.camera?.shake?.intensity ?? 0;

    let rotateDeg;
    if (Array.isArray(stylePack.camera.rotateRangeDeg)) {
      const [r0, r1] = stylePack.camera.rotateRangeDeg;
      rotateDeg = i % 2 === 0 ? [r0, r1] : [-r0, -r1];
    }
    const maxAbsRotateDeg = rotateDeg
      ? Math.max(Math.abs(rotateDeg[0]), Math.abs(rotateDeg[1]))
      : 0;

    let zoom;
    if (stylePack.id === "cinematic-typo") {
      zoom = [1.0, 1.05];
    } else if (Array.isArray(stylePack.camera.zoomRange)) {
      const [z0, z1] = stylePack.camera.zoomRange;
      zoom = i % 2 === 0 ? [z0, z1] : [z1, z0];
    }

    const minSafe = computeMinSafeScale(shakeIntensity, width, maxAbsRotateDeg, hasWhip);
    const scale = Math.max(1.0, Math.ceil(minSafe * 10000) / 10000);

    const framing = {
      focalX: draft.clip.focalPoint?.x ?? 0.5,
      focalY: draft.clip.focalPoint?.y ?? 0.4,
      scale,
      ...(typeof draft.clip.cropBottomPct === "number"
        ? { cropBottomPct: draft.clip.cropBottomPct }
        : {}),
      ...(zoom ? { zoom } : {}),
      ...(rotateDeg ? { rotateDeg } : {}),
    };

    return {
      id: draft.id,
      clipId: draft.clipId,
      startFrame: draft.startFrame,
      endFrame: draft.endFrame,
      source,
      ...(holdLastFrame ? { holdLastFrame: true } : {}),
      retime,
      framing,
      ...(draft.camera ? { camera: draft.camera } : {}),
      transitionIn: draft.transitionIn,
    };
  });

  const hasExplicitTitle = typeof title === "string" && title.trim().length > 0;
  const resolvedTitle =
    (hasExplicitTitle ? title.trim() : "") ||
    beats.slug ||
    catalog.slug ||
    stylePack.name;

  const fxTrack = buildFxTrack({
    beatsList,
    sections,
    shots,
    stylePack,
    fps: targetFps,
    totalFrames,
    initialStrobeStarts: transitionFlashStarts,
  });

  const textTrack = buildTextTrack({
    title: resolvedTitle,
    hasExplicitTitle,
    noText,
    aspect,
    width,
    stylePack,
    sections,
    fps: targetFps,
    totalFrames,
  });

  const sfx = buildAudioSfx({ sfxMap, shots, sections, totalFrames });

  return {
    meta: {
      slug: beats.slug,
      title: resolvedTitle,
      style,
      aspect,
      width,
      height,
      fps: targetFps,
      durationFrames: totalFrames,
      seed: resolvedSeed,
    },
    audio: {
      src: beats.audioSrc,
      volume: 0.92,
      fadeInFrames: 0,
      fadeOutFrames: Math.min(Math.max(0, totalFrames - 1), scaleFrames(15, targetFps)),
      sfx,
    },
    shots,
    fxTrack,
    textTrack,
  };
}

/**
 * Reads edits/<slug>/beats.json and edits/<slug>/clips.catalog.json, generates
 * an EditTimeline, and writes edits/<slug>/edit.json.
 */
export function genEdit({
  slug,
  style,
  aspect = "9:16",
  fps,
  title,
  noText = false,
  seed = 1,
  sfxMap,
  repoRoot = DEFAULT_REPO_ROOT,
}) {
  if (typeof slug !== "string" || !slug.trim()) {
    throw new Error("genEdit requires a non-empty slug.");
  }
  const resolvedRoot = path.resolve(repoRoot);
  const editDir = path.join(resolvedRoot, "edits", slug);
  const beatsPath = path.join(editDir, "beats.json");
  const catalogPath = path.join(editDir, "clips.catalog.json");

  if (!existsSync(beatsPath)) {
    throw new Error(`beats.json not found: ${beatsPath}`);
  }
  if (!existsSync(catalogPath)) {
    throw new Error(`clips.catalog.json not found: ${catalogPath}`);
  }

  const beats = JSON.parse(readFileSync(beatsPath, "utf8"));
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));

  const timeline = generateEditTimeline({
    beats,
    catalog,
    style,
    aspect,
    fps,
    title,
    noText,
    seed,
    sfxMap,
  });

  const outPath = path.join(editDir, "edit.json");
  mkdirSync(editDir, { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(timeline, null, 2)}\n`, "utf8");
  return timeline;
}

function printUsage() {
  console.log(`Usage:
  pnpm run gen:edit -- --slug <slug> --style <velocity-flow|hard-beat-impact|cinematic-typo|ae-flow-overdrive|soft-glaze-flow|pop-spin-bounce> [options]

Options:
  --slug <slug>         Edit slug under edits/<slug>/ (required)
  --style <id>          Style pack: velocity-flow | hard-beat-impact | cinematic-typo | ae-flow-overdrive | soft-glaze-flow | pop-spin-bounce (required)
  --aspect <preset>     Aspect preset: 9:16 | 3:4 | 4:5 | 1:1 | 4:3 | 16:9 (default: 9:16)
  --fps <number>        Target FPS: 24 | 30 | 60 (default: beats.fps)
  --title "<text>"      Timeline title (default: slug)
  --no-text             Disable all auto-generated text overlays
  --seed <number>       Deterministic PRNG seed (default: 1)
  --repo-root <path>    Repository root override (default: project root)
  -h, --help            Show this help message`);
}

function parseCliArgs(rawArgs) {
  const argv = [...rawArgs];
  if (argv[0] === "--") {
    argv.shift();
  }

  const opts = {
    slug: undefined,
    style: undefined,
    aspect: "9:16",
    fps: undefined,
    title: undefined,
    noText: false,
    seed: 1,
    repoRoot: DEFAULT_REPO_ROOT,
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
    else if (arg === "--no-text") opts.noText = true;
    else if (arg === "--slug") opts.slug = nextValue();
    else if (arg === "--style") opts.style = nextValue();
    else if (arg === "--aspect") opts.aspect = nextValue();
    else if (arg === "--fps") opts.fps = Number(nextValue());
    else if (arg === "--title") opts.title = nextValue();
    else if (arg === "--seed") opts.seed = Number(nextValue());
    else if (arg === "--repo-root") opts.repoRoot = nextValue();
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
    if (!opts.slug) {
      printUsage();
      throw new Error("--slug is required.");
    }
    if (!opts.style) {
      printUsage();
      throw new Error("--style is required.");
    }

    const timeline = genEdit({
      slug: opts.slug,
      style: opts.style,
      aspect: opts.aspect,
      fps: opts.fps,
      title: opts.title,
      noText: opts.noText,
      seed: opts.seed,
      repoRoot: opts.repoRoot,
    });
    const outPath = path.join(path.resolve(opts.repoRoot), "edits", opts.slug, "edit.json");
    console.log(
      `Generated ${timeline.shots.length} shots (${timeline.meta.durationFrames}f @ ${timeline.meta.fps}fps, style=${timeline.meta.style}) -> ${outPath}`,
    );
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
