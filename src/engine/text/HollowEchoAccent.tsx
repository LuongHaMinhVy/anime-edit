import type React from "react";
import { applyEasing, scaleFrames } from "../timing.ts";
import type { SupportedFps } from "../types.ts";

export interface HollowEchoAccentProps {
  text: string;
  localFrame: number;
  fps: SupportedFps;
  fontSizePx: number;
  fontFamily: string;
  accentColor: string;
  align: "left" | "center" | "right";
}

export const HollowEchoAccent: React.FC<HollowEchoAccentProps> = ({
  text,
  localFrame,
  fps,
  fontSizePx,
  fontFamily,
  accentColor,
  align,
}) => {
  const spreadDur = scaleFrames(10, fps);
  const progress = Math.min(1, localFrame / Math.max(1, spreadDur));
  const spread = applyEasing(progress, "expoOut");

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
      }}
    >
      {[1, 2].map((layer) => {
        const dy = layer * 14 * spread;
        const opacity = (0.34 / layer) * (1 - progress * 0.35);
        return (
          <div
            key={layer}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              fontFamily,
              fontSize: fontSizePx,
              fontWeight: 900,
              lineHeight: 1.12,
              textAlign: align,
              textTransform: "uppercase",
              color: accentColor,
              opacity,
              transform: `translate3d(0, ${dy.toFixed(1)}px, 0) scale(${(1 + layer * 0.035 * spread).toFixed(3)})`,
              filter: `blur(${(layer * 2.5).toFixed(1)}px)`,
              padding: "10px 24px",
            }}
          >
            {text}
          </div>
        );
      })}
    </div>
  );
};
