import type React from "react";
import { OffthreadVideo, staticFile } from "remotion";
import { applyEasing, lerp } from "./timing.ts";
import type { EasingName, EditShot } from "./types.ts";

export interface FocalTransformInput {
  focalX: number;
  focalY: number;
  scale: number;
  cropBottomPct?: number;
  zoom?: [number, number];
  panX?: [number, number];
  panY?: [number, number];
  rotateDeg?: [number, number];
  easing?: EasingName;
  progress: number;
}

export interface FocalTransformResult {
  objectPosition: string;
  effectiveScale: number;
  translateXPct: number;
  translateYPct: number;
  rotateDeg: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Computes deterministic framing transform for cropping anime footage (often 16:9)
 * into target viewports (9:16, 16:9, 4:3, 1:1) while preserving focalPoint and
 * pushing optional hardcoded bottom subtitles out of frame without black bars.
 */
export function computeFocalTransform(
  input: FocalTransformInput,
): FocalTransformResult {
  const rawT = clamp01(input.progress);
  const t = input.easing ? applyEasing(rawT, input.easing) : rawT;
  const focalX = clamp01(input.focalX);
  const focalY = clamp01(input.focalY);
  const cropBottomPct = Math.min(0.4, Math.max(0, input.cropBottomPct ?? 0));

  const zoomAtT = input.zoom ? lerp(input.zoom[0], input.zoom[1], t) : 1;
  const basePanX = input.panX ? lerp(input.panX[0], input.panX[1], t) : 0;
  const basePanY = input.panY ? lerp(input.panY[0], input.panY[1], t) : 0;
  const rotateDeg = input.rotateDeg
    ? lerp(input.rotateDeg[0], input.rotateDeg[1], t)
    : 0;

  const cropScale = cropBottomPct > 0 ? 1 / (1 - cropBottomPct) : 1;
  const effectiveScale = Math.max(1, input.scale) * cropScale * zoomAtT;
  const cropShiftYPct = cropBottomPct > 0 ? -(cropBottomPct * 50) : 0;
  const adjustedFocalY =
    cropBottomPct > 0 ? clamp01(focalY * (1 - cropBottomPct)) : focalY;

  return {
    objectPosition: `${(focalX * 100).toFixed(2)}% ${(adjustedFocalY * 100).toFixed(2)}%`,
    effectiveScale,
    translateXPct: basePanX,
    translateYPct: basePanY + cropShiftYPct,
    rotateDeg,
  };
}

export interface FocalCropProps {
  shot: EditShot;
  localFrame: number;
  durationFrames: number;
}

export const FocalCrop: React.FC<FocalCropProps> = ({
  shot,
  localFrame,
  durationFrames,
}) => {
  const progress =
    durationFrames > 1 ? clamp01(localFrame / (durationFrames - 1)) : 0;
  const tf = computeFocalTransform({
    focalX: shot.framing.focalX,
    focalY: shot.framing.focalY,
    scale: shot.framing.scale,
    cropBottomPct: shot.framing.cropBottomPct,
    zoom: shot.framing.zoom,
    panX: shot.framing.panX,
    panY: shot.framing.panY,
    rotateDeg: shot.framing.rotateDeg,
    easing: shot.framing.zoom ? "cubicOut" : undefined,
    progress,
  });

  if (!shot.preparedSrc) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
      }}
    >
      <OffthreadVideo
        src={staticFile(shot.preparedSrc)}
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: tf.objectPosition,
          transformOrigin: "50% 50%",
          transform: `translate3d(${tf.translateXPct.toFixed(3)}%, ${tf.translateYPct.toFixed(3)}%, 0) scale(${tf.effectiveScale.toFixed(4)}) rotate(${tf.rotateDeg.toFixed(3)}deg)`,
          willChange: "transform",
        }}
      />
    </div>
  );
};
