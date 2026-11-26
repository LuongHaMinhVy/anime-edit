import type React from "react";
import { seededRandom } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

export const GlitchSliceFX: React.FC<FxPassProps> = ({
  frame,
  localFrame,
  durationFrames,
  params,
}) => {
  const bands =
    typeof params.bands === "number" ? Math.max(1, Math.min(8, Math.round(params.bands))) : 4;
  const intensity =
    typeof params.intensity === "number" ? params.intensity : 0.6;
  const rng = seededRandom((frame + 1) * 48271 + localFrame * 97);
  const decay = durationFrames > 0 ? 1 - localFrame / durationFrames : 0;

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {Array.from({ length: bands }, (_, idx) => {
        const topPct = rng() * 88;
        const heightPct = 2 + rng() * 6;
        const shiftPx = (rng() * 2 - 1) * 28 * intensity * decay;
        const tint = idx % 2 === 0 ? "rgba(0,240,255,0.22)" : "rgba(255,30,90,0.22)";
        return (
          <div
            key={idx}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: `${topPct.toFixed(2)}%`,
              height: `${heightPct.toFixed(2)}%`,
              transform: `translateX(${shiftPx.toFixed(1)}px)`,
              backgroundColor: tint,
              backdropFilter: "contrast(1.4) saturate(1.5)",
              WebkitBackdropFilter: "contrast(1.4) saturate(1.5)",
              mixBlendMode: "screen",
            }}
          />
        );
      })}
    </div>
  );
};
