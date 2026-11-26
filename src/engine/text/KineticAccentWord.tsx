import type React from "react";
import { applyEasing, lerp, scaleFrames } from "../timing.ts";
import type {
  SupportedFps,
  TextEntrance,
  TextExit,
  TextRole,
} from "../types.ts";

export interface TextMotionState {
  opacity: number;
  blurPx: number;
  offsetX: number;
  offsetY: number;
  scale: number;
}

export function computeTextEntranceState(
  entrance: TextEntrance,
  exit: TextExit,
  localFrame: number,
  durationFrames: number,
  fps: SupportedFps,
): TextMotionState {
  const inDur =
    entrance === "type-snap"
      ? scaleFrames(3, fps)
      : entrance === "pop-beat"
        ? scaleFrames(5, fps)
        : scaleFrames(6, fps);
  const outDur = exit === "blur-out" ? scaleFrames(5, fps) : 0;

  let opacity = 1;
  let blurPx = 0;
  let offsetX = 0;
  let offsetY = 0;
  let scale = 1;

  if (localFrame < inDur) {
    const p = localFrame / Math.max(1, inDur);
    if (entrance === "blur-slide") {
      const e = applyEasing(p, "cubicOut");
      opacity = e;
      blurPx = lerp(12, 0, e);
      offsetX = lerp(-36, 0, e);
    } else if (entrance === "pop-beat") {
      const e = applyEasing(p, "backOut");
      opacity = Math.min(1, p * 2.5);
      scale = lerp(0.72, 1, e);
      blurPx = lerp(4, 0, Math.min(1, p * 1.5));
    } else if (entrance === "type-snap") {
      const e = applyEasing(p, "expoOut");
      opacity = Math.min(1, p * 3);
      offsetY = lerp(10, 0, e);
    } else if (entrance === "hollow-echo") {
      const e = applyEasing(p, "cubicOut");
      opacity = e;
      offsetY = lerp(18, 0, e);
      blurPx = lerp(6, 0, e);
    }
  }

  const remaining = durationFrames - 1 - localFrame;
  if (exit === "blur-out" && outDur > 0 && remaining >= 0 && remaining < outDur) {
    const pOut = 1 - remaining / Math.max(1, outDur);
    const eOut = applyEasing(pOut, "cubicOut");
    opacity *= 1 - eOut;
    blurPx = Math.max(blurPx, lerp(0, 10, eOut));
    offsetX += lerp(0, 24, eOut);
  }

  return {
    opacity: Math.min(1, Math.max(0, opacity)),
    blurPx: Math.max(0, Number(blurPx.toFixed(3))),
    offsetX: Number(offsetX.toFixed(3)),
    offsetY: Number(offsetY.toFixed(3)),
    scale: Number(scale.toFixed(4)),
  };
}

/**
 * Soft readability scrim over dynamic anime video.
 * Never sets WebkitTextStroke or hard text outlines (global house rule).
 */
export function buildTextLegibilityStyle(role: TextRole): React.CSSProperties {
  if (role === "jp-accent") {
    return {
      textShadow: "0 4px 18px rgba(0, 0, 0, 0.72)",
      letterSpacing: "0.18em",
    };
  }
  return {
    background:
      "radial-gradient(ellipse at center, rgba(6, 6, 10, 0.56) 0%, rgba(6, 6, 10, 0.24) 55%, rgba(6, 6, 10, 0) 100%)",
    padding: "10px 24px",
    borderRadius: 12,
    textShadow: "0 6px 24px rgba(0, 0, 0, 0.78)",
  };
}

export interface KineticAccentWordProps {
  text: string;
  role: TextRole;
  entrance: TextEntrance;
  exit: TextExit;
  localFrame: number;
  durationFrames: number;
  fps: SupportedFps;
  fontSizePx: number;
  fontFamily: string;
  color: string;
  align: "left" | "center" | "right";
}

export const KineticAccentWord: React.FC<KineticAccentWordProps> = ({
  text,
  role,
  entrance,
  exit,
  localFrame,
  durationFrames,
  fps,
  fontSizePx,
  fontFamily,
  color,
  align,
}) => {
  const motion = computeTextEntranceState(
    entrance,
    exit,
    localFrame,
    durationFrames,
    fps,
  );
  const legibilityStyle = buildTextLegibilityStyle(role);

  return (
    <div
      style={{
        ...legibilityStyle,
        fontFamily,
        fontSize: fontSizePx,
        fontWeight: role === "quote" || role === "caption" ? 700 : 900,
        lineHeight: 1.12,
        color,
        textAlign: align,
        textTransform: role === "punch" || role === "title" ? "uppercase" : "none",
        opacity: motion.opacity,
        transform: `translate3d(${motion.offsetX}px, ${motion.offsetY}px, 0) scale(${motion.scale})`,
        filter: motion.blurPx > 0.1 ? `blur(${motion.blurPx}px)` : undefined,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
      }}
    >
      {text}
    </div>
  );
};
