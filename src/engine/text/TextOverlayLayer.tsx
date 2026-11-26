import type React from "react";
import { AbsoluteFill } from "remotion";
import { ensureFontsLoaded } from "../fonts.ts";
import { getSafeArea } from "../safeArea.ts";
import type {
  AspectPreset,
  StylePackConfig,
  SupportedFps,
  TextOverlayItem,
} from "../types.ts";
import { HollowEchoAccent } from "./HollowEchoAccent.tsx";
import { KineticAccentWord } from "./KineticAccentWord.tsx";

export interface ResolvedTextBox {
  leftPx: number;
  topPx: number;
  maxWidthPx: number;
  fontSizePx: number;
}

/**
 * Resolves normalized text coordinates into pixels bounded by aspect safe area,
 * scaling fontSize proportionally from the 1920px reference height.
 */
export function resolveTextBoxPosition(
  item: Pick<TextOverlayItem, "x" | "y" | "fontSize">,
  aspect: AspectPreset,
  width: number,
  height: number,
): ResolvedTextBox {
  const safe = getSafeArea(aspect);
  const clampedX = Math.min(safe.right, Math.max(safe.left, item.x));
  const clampedY = Math.min(safe.bottom, Math.max(safe.top, item.y));
  const safeWidthPx = Math.max(120, (safe.right - safe.left) * width);
  const fontSizePx = Math.max(18, Math.round(item.fontSize * (height / 1920)));

  return {
    leftPx: Math.round(clampedX * width),
    topPx: Math.round(clampedY * height),
    maxWidthPx: Math.round(safeWidthPx),
    fontSizePx,
  };
}

export interface TextOverlayLayerProps {
  frame: number;
  fps: SupportedFps;
  aspect: AspectPreset;
  width: number;
  height: number;
  style: StylePackConfig;
  textTrack: TextOverlayItem[];
}

export const TextOverlayLayer: React.FC<TextOverlayLayerProps> = ({
  frame,
  fps,
  aspect,
  width,
  height,
  style,
  textTrack,
}) => {
  const fonts = ensureFontsLoaded();
  const activeItems = textTrack.filter(
    (item) => frame >= item.startFrame && frame < item.endFrame,
  );

  if (activeItems.length === 0) {
    return null;
  }

  return (
    <AbsoluteFill style={{ zIndex: 30, pointerEvents: "none" }}>
      {activeItems.map((item) => {
        const box = resolveTextBoxPosition(item, aspect, width, height);
        const align = item.align ?? "center";
        const translateX =
          align === "center" ? "-50%" : align === "right" ? "-100%" : "0%";
        const fontFamily =
          item.role === "jp-accent"
            ? fonts.jp
            : item.role === "quote"
              ? fonts.serif
              : item.role === "caption"
                ? fonts.body
                : item.role === "punch"
                  ? fonts.display
                  : fonts.displayNarrow;
        const color =
          item.color ??
          (item.role === "punch" || item.role === "jp-accent"
            ? style.text.accentColor
            : style.text.textColor);
        const localFrame = frame - item.startFrame;
        const durationFrames = Math.max(1, item.endFrame - item.startFrame);

        return (
          <div
            key={item.id}
            style={{
              position: "absolute",
              left: box.leftPx,
              top: box.topPx,
              maxWidth: box.maxWidthPx,
              transform: `translate(${translateX}, -50%)`,
            }}
          >
            {item.entrance === "hollow-echo" ? (
              <HollowEchoAccent
                text={item.text}
                localFrame={localFrame}
                fps={fps}
                fontSizePx={box.fontSizePx}
                fontFamily={fontFamily}
                accentColor={style.text.accentColor}
                align={align}
              />
            ) : null}
            <KineticAccentWord
              text={item.text}
              role={item.role}
              entrance={item.entrance}
              exit={item.exit}
              localFrame={localFrame}
              durationFrames={durationFrames}
              fps={fps}
              fontSizePx={box.fontSizePx}
              fontFamily={fontFamily}
              color={color}
              align={align}
            />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
