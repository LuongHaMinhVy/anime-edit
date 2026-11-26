import type React from "react";
import type { ColorGradeTokens } from "../types.ts";

export interface ColorGradeLayerProps {
  grade: ColorGradeTokens;
  override?: Partial<ColorGradeTokens>;
  frame: number;
  suppressLetterbox?: boolean;
}

export const ColorGradeLayer: React.FC<ColorGradeLayerProps> = ({
  grade,
  override,
  frame,
  suppressLetterbox = false,
}) => {
  const merged: ColorGradeTokens = { ...grade, ...(override ?? {}) };
  const filterParts = [
    `contrast(${merged.contrast.toFixed(3)})`,
    `saturate(${merged.saturation.toFixed(3)})`,
    `brightness(${merged.brightness.toFixed(3)})`,
    ...(merged.grayscale && merged.grayscale > 0
      ? [`grayscale(${Math.min(1, merged.grayscale).toFixed(3)})`]
      : []),
  ];

  const letterboxPct = suppressLetterbox
    ? 0
    : Math.min(25, Math.max(0, merged.letterbox * 100));

  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          backdropFilter: filterParts.join(" "),
          WebkitBackdropFilter: filterParts.join(" "),
        }}
      />

      {merged.shadowTintColor && (merged.shadowTintOpacity ?? 0) > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: `radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 28%, ${merged.shadowTintColor} 100%)`,
            opacity: Math.min(0.75, Math.max(0, merged.shadowTintOpacity ?? 0)),
            mixBlendMode: "multiply",
          }}
        />
      ) : null}

      {merged.tintColor && (merged.tintOpacity ?? 0) > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            backgroundColor: merged.tintColor,
            opacity: Math.min(0.65, Math.max(0, merged.tintOpacity ?? 0)),
            mixBlendMode: "soft-light",
          }}
        />
      ) : null}

      {merged.highlightTintColor && (merged.highlightTintOpacity ?? 0) > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: `radial-gradient(ellipse at 50% 35%, ${merged.highlightTintColor} 0%, rgba(0,0,0,0) 70%)`,
            opacity: Math.min(0.28, Math.max(0, merged.highlightTintOpacity ?? 0)),
            mixBlendMode: "soft-light",
          }}
        />
      ) : null}

      {merged.vignette > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: `radial-gradient(circle at 50% 48%, rgba(0,0,0,0) 46%, rgba(0,0,0,${Math.min(0.9, merged.vignette).toFixed(3)}) 100%)`,
          }}
        />
      ) : null}

      {merged.filmGrain > 0 ? (
        <svg
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
            opacity: Math.min(0.35, merged.filmGrain),
            mixBlendMode: "overlay",
          }}
        >
          <filter id={`anime-grain-${frame % 12}`}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.82"
              numOctaves={2}
              seed={(frame % 12) + 1}
              stitchTiles="stitch"
            />
          </filter>
          <rect
            width="100%"
            height="100%"
            filter={`url(#anime-grain-${frame % 12})`}
          />
        </svg>
      ) : null}

      {letterboxPct > 0 ? (
        <>
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: `${letterboxPct.toFixed(2)}%`,
              backgroundColor: "#000000",
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: `${letterboxPct.toFixed(2)}%`,
              backgroundColor: "#000000",
              pointerEvents: "none",
            }}
          />
        </>
      ) : null}
    </>
  );
};
