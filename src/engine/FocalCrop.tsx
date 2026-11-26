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
  sourceAspect?: number;
  viewportAspect?: number;
  minCoverScale?: number;
  progress: number;
}

export interface FocalTransformResult {
  objectPosition: string;
  coverWidthPct: number;
  coverHeightPct: number;
  effectiveScale: number;
  translateXPct: number;
  translateYPct: number;
  rotateDeg: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/**
 * Computes deterministic framing transform that preserves the full unclipped source
 * aspect box (`coverWidthPct` x `coverHeightPct`) and translates source point
 * `(focalX, focalY)` to the exact center `(50%, 50%)` of the target viewport,
 * clamped safely so edges never expose black bars during shake/whip/rotate.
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

  const srcAspect =
    input.sourceAspect && input.sourceAspect > 0 ? input.sourceAspect : 16 / 9;
  const dstAspect =
    input.viewportAspect && input.viewportAspect > 0 ? input.viewportAspect : 1;

  // Full unclipped cover dimensions in viewport units BEFORE transform scale
  const coverW = srcAspect >= dstAspect ? srcAspect / dstAspect : 1;
  const coverH = srcAspect >= dstAspect ? 1 : dstAspect / srcAspect;

  const scaledW = coverW * effectiveScale;
  const scaledH = coverH * effectiveScale;

  // Reserve safety margin for shake/whip so clamping never exposes black borders
  const minCover = Math.min(effectiveScale, Math.max(1.0, input.minCoverScale ?? 1.14));
  const maxShiftX = Math.max(0, (scaledW - minCover) * 0.5);
  const maxShiftY = Math.max(0, (scaledH - minCover) * 0.5);

  const adjustedFocalY =
    cropBottomPct > 0 ? clamp01(focalY * (1 - cropBottomPct)) : focalY;

  // Translate required (in viewport units) to bring (focalX, adjustedFocalY) to center (0.5, 0.5)
  const desiredShiftX = -(focalX - 0.5) * scaledW;
  const desiredShiftY = -(adjustedFocalY - 0.5) * scaledH;
  const cropShiftY = cropBottomPct > 0 ? -(cropBottomPct * 0.5) : 0;

  const clampedShiftX = clamp(desiredShiftX, -maxShiftX, maxShiftX);
  const clampedShiftY = clamp(desiredShiftY + cropShiftY, -maxShiftY, maxShiftY);

  return {
    objectPosition: "50.00% 50.00%",
    coverWidthPct: Number((coverW * 100).toFixed(3)),
    coverHeightPct: Number((coverH * 100).toFixed(3)),
    effectiveScale,
    translateXPct: Number((basePanX + clampedShiftX * 100).toFixed(3)),
    translateYPct: Number((basePanY + clampedShiftY * 100).toFixed(3)),
    rotateDeg,
  };
}

export interface FocalCropProps {
  shot: EditShot;
  localFrame: number;
  durationFrames: number;
  viewportWidth?: number;
  viewportHeight?: number;
  sourceAspect?: number;
  /**
   * Optional explicit frame index inside the prepared clip (used by temporal
   * passes like `time-warp-rgb` and `time-slice` mounted inside a 1-frame Sequence).
   */
  explicitClipFrame?: number;
}

export const FocalCrop: React.FC<FocalCropProps> = ({
  shot,
  localFrame,
  durationFrames,
  viewportWidth = 1080,
  viewportHeight = 1080,
  sourceAspect = 16 / 9,
  explicitClipFrame,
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
    easing: "cubicOut",
    sourceAspect,
    viewportAspect: viewportWidth / Math.max(1, viewportHeight),
    progress,
  });

  if (!shot.preparedSrc) {
    return null;
  }

  const maxClipFrame =
    typeof shot.preparedFrames === "number" && shot.preparedFrames > 0
      ? shot.preparedFrames - 1
      : undefined;
  const clampedStartFrom =
    explicitClipFrame !== undefined
      ? Math.max(
          0,
          maxClipFrame !== undefined
            ? Math.min(maxClipFrame, Math.round(explicitClipFrame))
            : Math.round(explicitClipFrame),
        )
      : undefined;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        transformOrigin: "50% 50%",
        transform: `translate3d(${tf.translateXPct.toFixed(3)}%, ${tf.translateYPct.toFixed(3)}%, 0) scale(${tf.effectiveScale.toFixed(4)}) rotate(${tf.rotateDeg.toFixed(3)}deg)`,
        willChange: "transform",
      }}
    >
      <OffthreadVideo
        src={staticFile(shot.preparedSrc)}
        startFrom={clampedStartFrom}
        muted
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: `${tf.coverWidthPct}%`,
          height: `${tf.coverHeightPct}%`,
          transform: "translate(-50%, -50%)",
          objectFit: "cover",
          objectPosition: tf.objectPosition,
        }}
      />
    </div>
  );
};
