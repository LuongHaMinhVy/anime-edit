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
  /**
   * Transition type of the immediately following contiguous shot so this shot's
   * final frames accelerate smoothly into the cut (S_BlurMoCurves expoIn tail).
   */
  nextTransition?: ShotTransition;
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
  brightnessBoost?: number;
  filmStripPos?: number;
}

function hashSeed(baseSeed: number, frame: number): number {
  return ((baseSeed * 1664525 + 1013904223) ^ Math.imul(frame + 1, 2654435761)) >>> 0;
}

/**
 * Deterministic S_BlurMoCurves-style camera & transition sampler for beat-synced anime edits:
 * - Opaque elastic whip-pan and zoom-punch curves (expoIn pre-cut acceleration -> expoOut snap-in)
 * - Damped seeded camera shake
 * - Overscan-safe scale boosting so zero black edges ever appear
 * - Crossfade opacity only for explicit crossfade transitions
 */
export function sampleBeatCamera(
  input: SampleBeatCameraInput,
): BeatCameraSample {
  const {
    localFrame,
    durationFrames,
    fps,
    seed,
    width,
    camera,
    transitionIn,
    nextTransition,
  } = input;
  let translateX = 0;
  let translateY = 0;
  let scale = 1;
  let rotateDeg = 0;
  let blurPx = 0;
  let blurX = 0;
  let blurY = 0;
  let opacity = 1;
  let brightnessBoost = 1;
  let filmStripPos: number | undefined;

  // 1. Beat zoom-punch on shot entrance (never dips below 1.0 to protect overscan)
  const punch = camera?.punchOnStart ?? 0;
  const punchDuration = scaleFrames(7, fps);
  if (punch > 0 && localFrame >= 0 && localFrame < punchDuration) {
    const t = localFrame / Math.max(1, punchDuration);
    const decay = Math.exp(-5.0 * t);
    const rebound = Math.cos(t * Math.PI * 1.15);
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
    const envelope = Math.pow(Math.max(0, 1 - progress), 1.55);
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
      rotateDeg += rr * Math.min(2.2, (shake.intensity / 22) * 1.3) * envelope;
    }
  }

  // 2b. Optional RSMB-style directional motion blur driven by camera shake & punch speed
  const mbAmount = Math.min(1, Math.max(0, camera?.motionBlurAmount ?? 0));
  if (mbAmount > 0.01) {
    const velX = Math.abs(translateX) * 0.24 * mbAmount;
    const velY = Math.abs(translateY) * 0.24 * mbAmount;
    const velScale = Math.abs(scale - 1) * 26 * mbAmount;
    blurX = Math.max(blurX, velX + velScale * 0.5);
    blurY = Math.max(blurY, velY + velScale * 0.5);
    blurPx = Math.max(blurPx, Math.hypot(velX, velY) + velScale * 0.5);
  }

  // 3. Incoming S_BlurMoCurves snap-in (opaque hard handoff for whip/zoom, smooth opacity only for crossfade)
  const inDur = transitionIn.durationFrames;
  if (
    transitionIn.type !== "hard-cut" &&
    inDur > 0 &&
    localFrame >= 0 &&
    localFrame < inDur
  ) {
    const p = localFrame / inDur;
    const eased = applyEasing(p, "whipSnap");
    const zoomEased = applyEasing(p, "expoOut");
    const inv = 1 - eased;
    const whipDist = width * 0.42;

    if (transitionIn.type === "whip-left") {
      translateX += lerp(whipDist * 0.56, 0, eased);
      rotateDeg += lerp(-2.4, 0, eased);
      blurPx = Math.max(blurPx, inv * 22);
      blurX = Math.max(blurX, inv * 46);
      blurY = Math.max(blurY, inv * 1.5);
      scale *= lerp(1.32, 1, eased);
    } else if (transitionIn.type === "whip-right") {
      translateX += lerp(-whipDist * 0.56, 0, eased);
      rotateDeg += lerp(2.4, 0, eased);
      blurPx = Math.max(blurPx, inv * 22);
      blurX = Math.max(blurX, inv * 46);
      blurY = Math.max(blurY, inv * 1.5);
      scale *= lerp(1.32, 1, eased);
    } else if (transitionIn.type === "whip-up") {
      translateY += lerp(whipDist * 0.42, 0, eased);
      blurPx = Math.max(blurPx, inv * 22);
      blurX = Math.max(blurX, inv * 1.5);
      blurY = Math.max(blurY, inv * 44);
      scale *= lerp(1.36, 1, eased);
    } else if (transitionIn.type === "zoom-in") {
      scale *= lerp(1.56, 1, zoomEased);
      blurPx = Math.max(blurPx, (1 - zoomEased) * 14);
      blurX = Math.max(blurX, (1 - zoomEased) * 14);
      blurY = Math.max(blurY, (1 - zoomEased) * 14);
    } else if (transitionIn.type === "zoom-out") {
      scale *= lerp(1.34, 1, zoomEased);
      blurPx = Math.max(blurPx, (1 - zoomEased) * 10);
      blurX = Math.max(blurX, (1 - zoomEased) * 10);
      blurY = Math.max(blurY, (1 - zoomEased) * 10);
    } else if (transitionIn.type === "crossfade") {
      opacity *= applyEasing(p, "cubicOut");
    } else if (transitionIn.type === "spin-cw" || transitionIn.type === "spin-ccw") {
      const dir = transitionIn.type === "spin-cw" ? -1 : 1;
      rotateDeg += dir * lerp(86, 0, eased);
      scale *= lerp(1.44, 1, eased);
      blurPx = Math.max(blurPx, inv * 18);
      blurX = Math.max(blurX, inv * 18);
      blurY = Math.max(blurY, inv * 18);
    } else if (transitionIn.type === "film-strip") {
      translateX += lerp(width * 0.24, 0, eased);
      blurPx = Math.max(blurPx, inv * 14);
      blurX = Math.max(blurX, inv * 28);
      blurY = Math.max(blurY, inv * 2);
      scale *= lerp(1.24, 1, eased);
      filmStripPos = lerp(0.5, -0.18, eased);
    } else if (transitionIn.type === "focus-rack") {
      const focusInv = 1 - zoomEased;
      scale *= lerp(1.07, 1, zoomEased);
      blurPx = Math.max(blurPx, focusInv * 16);
      blurX = Math.max(blurX, focusInv * 16);
      blurY = Math.max(blurY, focusInv * 16);
      brightnessBoost = Math.max(brightnessBoost, lerp(1.2, 1, zoomEased));
    }
  }

  // 4. Pre-cut S_BlurMoCurves acceleration tail (last frames before next shot cuts in)
  if (
    nextTransition &&
    nextTransition.type !== "hard-cut" &&
    nextTransition.type !== "crossfade" &&
    nextTransition.type !== "flash" &&
    nextTransition.type !== "focus-rack" &&
    nextTransition.durationFrames > 0 &&
    durationFrames >= 4
  ) {
    const preLead = Math.min(
      Math.max(2, nextTransition.durationFrames),
      Math.max(2, Math.floor(durationFrames * 0.42)),
    );
    const tailStart = durationFrames - preLead;
    if (localFrame >= tailStart && localFrame < durationFrames) {
      const p = (localFrame - tailStart + 1) / preLead;
      const accel = applyEasing(p, "expoIn");
      const whipDist = width * 0.42;

      if (nextTransition.type === "whip-left") {
        translateX += lerp(0, -whipDist * 0.52, accel);
        rotateDeg += lerp(0, 2.2, accel);
        blurPx = Math.max(blurPx, accel * 20);
        blurX = Math.max(blurX, accel * 44);
        blurY = Math.max(blurY, accel * 1.5);
        scale *= lerp(1, 1.3, accel);
      } else if (nextTransition.type === "whip-right") {
        translateX += lerp(0, whipDist * 0.52, accel);
        rotateDeg += lerp(0, -2.2, accel);
        blurPx = Math.max(blurPx, accel * 20);
        blurX = Math.max(blurX, accel * 44);
        blurY = Math.max(blurY, accel * 1.5);
        scale *= lerp(1, 1.3, accel);
      } else if (nextTransition.type === "whip-up") {
        translateY += lerp(0, -whipDist * 0.38, accel);
        blurPx = Math.max(blurPx, accel * 20);
        blurX = Math.max(blurX, accel * 1.5);
        blurY = Math.max(blurY, accel * 42);
        scale *= lerp(1, 1.34, accel);
      } else if (nextTransition.type === "zoom-in") {
        scale *= lerp(1, 1.48, accel);
        blurPx = Math.max(blurPx, accel * 13);
        blurX = Math.max(blurX, accel * 13);
        blurY = Math.max(blurY, accel * 13);
      } else if (nextTransition.type === "zoom-out") {
        scale *= lerp(1, 1.32, accel);
        blurPx = Math.max(blurPx, accel * 10);
        blurX = Math.max(blurX, accel * 10);
        blurY = Math.max(blurY, accel * 10);
      } else if (
        nextTransition.type === "spin-cw" ||
        nextTransition.type === "spin-ccw"
      ) {
        const dir = nextTransition.type === "spin-cw" ? 1 : -1;
        rotateDeg += dir * lerp(0, 86, accel);
        scale *= lerp(1, 1.44, accel);
        blurPx = Math.max(blurPx, accel * 18);
        blurX = Math.max(blurX, accel * 18);
        blurY = Math.max(blurY, accel * 18);
      } else if (nextTransition.type === "film-strip") {
        translateX += lerp(0, -width * 0.24, accel);
        blurPx = Math.max(blurPx, accel * 14);
        blurX = Math.max(blurX, accel * 28);
        blurY = Math.max(blurY, accel * 2);
        scale *= lerp(1, 1.24, accel);
        filmStripPos = lerp(1.12, 0.5, accel);
      }
    }
  }

  // 5. Outgoing overlap transition (for crossfades or direct API callers)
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
      blurPx = Math.max(blurPx, eased * 18);
      blurX = Math.max(blurX, eased * 40);
      blurY = Math.max(blurY, eased * 2.0);
      scale *= lerp(1, 1.28, eased);
    } else if (outTr.type === "whip-right") {
      translateX += lerp(0, whipDist * 0.55, eased);
      blurPx = Math.max(blurPx, eased * 18);
      blurX = Math.max(blurX, eased * 40);
      blurY = Math.max(blurY, eased * 2.0);
      scale *= lerp(1, 1.28, eased);
    } else if (outTr.type === "whip-up") {
      translateY += lerp(0, -whipDist * 0.4, eased);
      blurPx = Math.max(blurPx, eased * 18);
      blurX = Math.max(blurX, eased * 2.0);
      blurY = Math.max(blurY, eased * 40);
      scale *= lerp(1, 1.32, eased);
    } else if (outTr.type === "zoom-in") {
      scale *= lerp(1, 1.32, eased);
      blurPx = Math.max(blurPx, eased * 8);
      blurX = Math.max(blurX, eased * 8);
      blurY = Math.max(blurY, eased * 8);
    } else if (outTr.type === "zoom-out") {
      scale *= lerp(1, 1.2, eased);
      blurPx = Math.max(blurPx, eased * 6);
      blurX = Math.max(blurX, eased * 6);
      blurY = Math.max(blurY, eased * 6);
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
    ...(brightnessBoost > 1.001
      ? { brightnessBoost: Number(brightnessBoost.toFixed(3)) }
      : {}),
    ...(filmStripPos !== undefined
      ? { filmStripPos: Number(filmStripPos.toFixed(4)) }
      : {}),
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
  const filterParts: string[] = [];
  if (hasDirectionalBlur) {
    filterParts.push(`url(#${filterId})`);
  } else if (sample.blurPx > 0.1) {
    filterParts.push(`blur(${sample.blurPx.toFixed(2)}px)`);
  }
  if (sample.brightnessBoost && sample.brightnessBoost > 1.001) {
    filterParts.push(`brightness(${sample.brightnessBoost.toFixed(3)})`);
  }
  const filterCss = filterParts.length > 0 ? filterParts.join(" ") : undefined;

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
      {sample.filmStripPos !== undefined ? (
        <div
          style={{
            position: "absolute",
            top: "-5%",
            bottom: "-5%",
            left: `${(sample.filmStripPos * 100 - 7).toFixed(2)}%`,
            width: "14%",
            background:
              "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.94) 28%, rgba(255,255,255,1) 50%, rgba(255,255,255,0.94) 72%, rgba(255,255,255,0) 100%)",
            boxShadow: "0 0 28px rgba(255,255,255,0.85)",
            pointerEvents: "none",
          }}
        />
      ) : null}
    </div>
  );
};
