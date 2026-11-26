import type React from "react";
import { applyEasing, lerp, scaleFrames, seededRandom } from "./timing.ts";
import type { EditShot, ShotTransition, SupportedFps } from "./types.ts";

export interface SampleBeatCameraInput {
  localFrame: number;
  durationFrames: number;
  fps: SupportedFps;
  seed: number;
  width: number;
  camera?: EditShot["camera"];
  transitionIn: ShotTransition;
  outgoingTransition?: ShotTransition;
  outgoingLocalFrame?: number;
}

export interface BeatCameraSample {
  translateX: number;
  translateY: number;
  scale: number;
  rotateDeg: number;
  blurPx: number;
  blurX: number;
  blurY: number;
  opacity: number;
}

function hashSeed(baseSeed: number, frame: number): number {
  return ((baseSeed * 1664525 + 1013904223) ^ Math.imul(frame + 1, 2654435761)) >>> 0;
}

/**
 * Deterministic camera & transition sampler for beat-synced anime edits:
 * zoom-punch spring decay, damped seeded camera shake, whip-pan with motion blur,
 * zoom-in/zoom-out, and crossfade transitions.
 */
export function sampleBeatCamera(
  input: SampleBeatCameraInput,
): BeatCameraSample {
  const { localFrame, fps, seed, width, camera, transitionIn } = input;
  let translateX = 0;
  let translateY = 0;
  let scale = 1;
  let rotateDeg = 0;
  let blurPx = 0;
  let blurX = 0;
  let blurY = 0;
  let opacity = 1;

  // 1. Beat zoom-punch on shot entrance (never dips below 1.0 to protect overscan)
  const punch = camera?.punchOnStart ?? 0;
  const punchDuration = scaleFrames(8, fps);
  if (punch > 0 && localFrame >= 0 && localFrame < punchDuration) {
    const t = localFrame / Math.max(1, punchDuration);
    const decay = Math.exp(-5.2 * t);
    const rebound = Math.cos(t * Math.PI * 1.25);
    scale *= 1 + punch * decay * Math.max(0, rebound);
  }

  // 2. Damped seeded camera shake
  const shake = camera?.shake;
  if (
    shake &&
    shake.intensity > 0 &&
    shake.decayFrames > 0 &&
    localFrame >= 0 &&
    localFrame < shake.decayFrames
  ) {
    const progress = localFrame / Math.max(1, shake.decayFrames);
    const envelope = Math.pow(Math.max(0, 1 - progress), 1.65);
    const scaledPx = shake.intensity * (width / 1080) * envelope;
    const rng = seededRandom(hashSeed(seed, localFrame));
    const axis = shake.axis ?? "xy";
    const rx = rng() * 2 - 1;
    const ry = rng() * 2 - 1;
    const rr = rng() * 2 - 1;

    if (axis === "xy" || axis === "x") {
      translateX += rx * scaledPx;
    }
    if (axis === "xy" || axis === "y") {
      translateY += ry * scaledPx;
    }
    if (axis === "rot") {
      rotateDeg += rr * Math.min(4.5, (shake.intensity / 18) * 2.5) * envelope;
    } else if (axis === "xy") {
      rotateDeg += rr * Math.min(2.0, (shake.intensity / 24) * 1.2) * envelope;
    }
  }

  // 3. Incoming transition
  const inDur = transitionIn.durationFrames;
  if (
    transitionIn.type !== "hard-cut" &&
    inDur > 0 &&
    localFrame >= 0 &&
    localFrame < inDur
  ) {
    const p = localFrame / inDur;
    const eased = applyEasing(p, "whipSnap");
    const blurEnvelope = Math.sin(p * Math.PI) * 0.5 + (1 - eased) * 0.5;
    const whipDist = width * 0.42;

    if (transitionIn.type === "whip-left") {
      translateX += lerp(whipDist * 0.68, 0, eased);
      blurPx = Math.max(blurPx, blurEnvelope * 18);
      blurX = Math.max(blurX, blurEnvelope * 42);
      blurY = Math.max(blurY, blurEnvelope * 2.0);
      scale *= lerp(1.14, 1, eased);
      opacity *= applyEasing(Math.min(1, p * 1.65), "cubicOut");
    } else if (transitionIn.type === "whip-right") {
      translateX += lerp(-whipDist * 0.68, 0, eased);
      blurPx = Math.max(blurPx, blurEnvelope * 18);
      blurX = Math.max(blurX, blurEnvelope * 42);
      blurY = Math.max(blurY, blurEnvelope * 2.0);
      scale *= lerp(1.14, 1, eased);
      opacity *= applyEasing(Math.min(1, p * 1.65), "cubicOut");
    } else if (transitionIn.type === "whip-up") {
      translateY += lerp(whipDist * 0.68, 0, eased);
      blurPx = Math.max(blurPx, blurEnvelope * 18);
      blurX = Math.max(blurX, blurEnvelope * 2.0);
      blurY = Math.max(blurY, blurEnvelope * 42);
      scale *= lerp(1.14, 1, eased);
      opacity *= applyEasing(Math.min(1, p * 1.65), "cubicOut");
    } else if (transitionIn.type === "zoom-in") {
      scale *= lerp(1.24, 1, eased);
      blurPx = Math.max(blurPx, (1 - eased) * 6);
      blurX = Math.max(blurX, (1 - eased) * 6);
      blurY = Math.max(blurY, (1 - eased) * 6);
    } else if (transitionIn.type === "zoom-out") {
      scale *= lerp(1.16, 1, eased);
      blurPx = Math.max(blurPx, (1 - eased) * 6);
      blurX = Math.max(blurX, (1 - eased) * 6);
      blurY = Math.max(blurY, (1 - eased) * 6);
    } else if (transitionIn.type === "crossfade") {
      opacity *= applyEasing(p, "cubicOut");
    }
  }

  // 4. Outgoing transition (when this shot is underneath the incoming shot during overlap)
  const outTr = input.outgoingTransition;
  const outLocal = input.outgoingLocalFrame;
  if (
    outTr &&
    outTr.type !== "hard-cut" &&
    outTr.durationFrames > 0 &&
    outLocal !== undefined &&
    outLocal >= 0 &&
    outLocal < outTr.durationFrames
  ) {
    const p = outLocal / outTr.durationFrames;
    const eased = applyEasing(p, "expoOut");
    const whipDist = width * 0.42;

    if (outTr.type === "whip-left") {
      translateX += lerp(0, -whipDist * 0.55, eased);
      blurPx = Math.max(blurPx, eased * 16);
      blurX = Math.max(blurX, eased * 38);
      blurY = Math.max(blurY, eased * 2.0);
      scale *= lerp(1, 1.12, eased);
    } else if (outTr.type === "whip-right") {
      translateX += lerp(0, whipDist * 0.55, eased);
      blurPx = Math.max(blurPx, eased * 16);
      blurX = Math.max(blurX, eased * 38);
      blurY = Math.max(blurY, eased * 2.0);
      scale *= lerp(1, 1.12, eased);
    } else if (outTr.type === "whip-up") {
      translateY += lerp(0, -whipDist * 0.55, eased);
      blurPx = Math.max(blurPx, eased * 16);
      blurX = Math.max(blurX, eased * 2.0);
      blurY = Math.max(blurY, eased * 38);
      scale *= lerp(1, 1.12, eased);
    } else if (outTr.type === "zoom-in") {
      scale *= lerp(1, 1.18, eased);
      blurPx = Math.max(blurPx, eased * 5);
      blurX = Math.max(blurX, eased * 5);
      blurY = Math.max(blurY, eased * 5);
    } else if (outTr.type === "zoom-out") {
      scale *= lerp(1, 1.08, eased);
      blurPx = Math.max(blurPx, eased * 5);
      blurX = Math.max(blurX, eased * 5);
      blurY = Math.max(blurY, eased * 5);
    } else if (outTr.type === "crossfade") {
      opacity *= 1 - applyEasing(p, "cubicOut");
    }
  }

  return {
    translateX,
    translateY,
    scale,
    rotateDeg,
    blurPx: Math.max(0, Number(blurPx.toFixed(3))),
    blurX: Math.max(0, Number(blurX.toFixed(3))),
    blurY: Math.max(0, Number(blurY.toFixed(3))),
    opacity: Math.min(1, Math.max(0, opacity)),
  };
}

export interface BeatCameraRigProps {
  sample: BeatCameraSample;
  zIndex?: number;
  filterKey?: string;
  children: React.ReactNode;
}

export const BeatCameraRig: React.FC<BeatCameraRigProps> = ({
  sample,
  zIndex = 1,
  filterKey = "rig",
  children,
}) => {
  const hasDirectionalBlur =
    (sample.blurX > 0.2 || sample.blurY > 0.2) &&
    Math.abs(sample.blurX - sample.blurY) > 1.0;
  const filterId = `dir-blur-${filterKey}`;
  const filterCss = hasDirectionalBlur
    ? `url(#${filterId})`
    : sample.blurPx > 0.1
      ? `blur(${sample.blurPx.toFixed(2)}px)`
      : undefined;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex,
        overflow: "hidden",
        opacity: sample.opacity,
      }}
    >
      {hasDirectionalBlur ? (
        <svg
          width="0"
          height="0"
          style={{ position: "absolute", pointerEvents: "none" }}
        >
          <defs>
            <filter id={filterId} x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur
                in="SourceGraphic"
                stdDeviation={`${sample.blurX.toFixed(2)} ${sample.blurY.toFixed(2)}`}
              />
            </filter>
          </defs>
        </svg>
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "50% 50%",
          transform: `translate3d(${sample.translateX.toFixed(2)}px, ${sample.translateY.toFixed(2)}px, 0) scale(${sample.scale.toFixed(4)}) rotate(${sample.rotateDeg.toFixed(3)}deg)`,
          filter: filterCss,
          willChange: "transform",
        }}
      >
        {children}
      </div>
    </div>
  );
};
