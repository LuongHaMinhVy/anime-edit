import type React from "react";
import { AbsoluteFill } from "remotion";
import { seededRandom } from "../timing.ts";
import type { FxPassProps } from "./registry.ts";

/**
 * Red Giant Universe VHS / Retro / CRT / HUD free code equivalent.
 * Adds deterministic CRT scanlines, scrolling analog tracking interference bar,
 * chroma edge tint, and optional camcorder REC / timecode HUD overlay.
 */
export const VhsRetroFX: React.FC<FxPassProps> = ({
  frame,
  fps,
  params,
}) => {
  const intensity = Math.min(
    1,
    Math.max(0, typeof params.intensity === "number" ? params.intensity : 0.6),
  );
  if (intensity <= 0.01) {
    return null;
  }

  const showHud = params.hud !== false;
  const hudLabel =
    typeof params.hudLabel === "string" ? params.hudLabel : "SP // PLAY";
  const scanlineOpacity = Math.min(0.45, 0.24 * intensity);
  const trackingY = ((frame * 2.4) % 118) - 10;
  const rng = seededRandom((frame * 997 + 131) >>> 0);
  const trackingJitterX = (rng() - 0.5) * 18 * intensity;
  const trackingHeightPct = 2.6 + rng() * 3.2;

  const totalSeconds = Math.floor(frame / Math.max(1, fps));
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  const subF = String(frame % Math.max(1, fps)).padStart(2, "0");
  const blinkOn = Math.floor(frame / Math.max(1, Math.round(fps * 0.5))) % 2 === 0;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      {/* Horizontal CRT scanlines */}
      <AbsoluteFill
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(0,0,0,0.52) 0px, rgba(0,0,0,0.52) 1px, transparent 1px, transparent 4px)",
          opacity: scanlineOpacity,
        }}
      />

      {/* Subtle RGB phosphor / chroma edge wash */}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(90deg, rgba(255,40,90,0.09) 0%, transparent 6%, transparent 94%, rgba(40,220,255,0.09) 100%)",
          mixBlendMode: "screen",
          opacity: intensity,
        }}
      />

      {/* Analog scrolling VHS tracking bar */}
      <div
        style={{
          position: "absolute",
          left: "-4%",
          right: "-4%",
          top: `${trackingY.toFixed(1)}%`,
          height: `${trackingHeightPct.toFixed(1)}%`,
          transform: `translateX(${trackingJitterX.toFixed(1)}px)`,
          background:
            "linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.22) 38%, rgba(80,240,255,0.16) 55%, rgba(255,60,120,0.16) 72%, transparent 100%)",
          mixBlendMode: "screen",
          opacity: Math.min(0.65, 0.55 * intensity),
        }}
      />

      {/* Subtle CRT tube corner shading */}
      <AbsoluteFill
        style={{
          boxShadow: `inset 0 0 90px rgba(0, 0, 0, ${(0.45 * intensity).toFixed(2)})`,
        }}
      />

      {/* Optional Camcorder / Retro HUD */}
      {showHud ? (
        <div
          style={{
            position: "absolute",
            inset: "4.5% 5.5%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            fontFamily: "monospace",
            color: "rgba(245, 250, 255, 0.82)",
            textShadow:
              "1px 0 0 rgba(255,40,80,0.65), -1px 0 0 rgba(40,220,255,0.65)",
            letterSpacing: "0.08em",
            fontSize: 22,
            fontWeight: 700,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: "50%",
                  backgroundColor: blinkOn ? "#ff3040" : "transparent",
                  border: "1.5px solid #ff3040",
                  display: "inline-block",
                }}
              />
              REC
            </span>
            <span>{hudLabel}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>CH-03</span>
            <span>{`00:${mins}:${secs}:${subF}`}</span>
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
