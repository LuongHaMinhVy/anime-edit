import type React from "react";
import type { ColorGradeTokens } from "../types.ts";
import { resolveMagicBulletGrade } from "./MagicBulletConfig.ts";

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
  const mb = resolveMagicBulletGrade(merged);

  const filterParts = [
    `contrast(${mb.contrast.toFixed(3)})`,
    `saturate(${mb.saturation.toFixed(3)})`,
    `brightness(${mb.brightness.toFixed(3)})`,
    ...(mb.grayscale > 0
      ? [`grayscale(${Math.min(1, mb.grayscale).toFixed(3)})`]
      : []),
  ];

  const letterboxPct = suppressLetterbox
    ? 0
    : Math.min(25, Math.max(0, merged.letterbox * 100));

  const grainFilterId = `anime-grain-${frame % 16}`;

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

      {mb.shadowTintColor && mb.shadowTintOpacity > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: `radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 28%, ${mb.shadowTintColor} 100%)`,
            opacity: Math.min(0.75, Math.max(0, mb.shadowTintOpacity)),
            mixBlendMode: "multiply",
          }}
        />
      ) : null}

      {mb.tintColor && mb.tintOpacity > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            backgroundColor: mb.tintColor,
            opacity: Math.min(0.65, Math.max(0, mb.tintOpacity)),
            mixBlendMode: "soft-light",
          }}
        />
      ) : null}

      {mb.highlightTintColor && mb.highlightTintOpacity > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: `radial-gradient(ellipse at 50% 35%, ${mb.highlightTintColor} 0%, rgba(0,0,0,0) 70%)`,
            opacity: Math.min(0.3, Math.max(0, mb.highlightTintOpacity)),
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

      {mb.grainOpacity > 0 ? (
        <svg
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
            opacity: Math.min(0.38, mb.grainOpacity),
            mixBlendMode: "overlay",
          }}
        >
          <filter id={grainFilterId}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency={mb.grainBaseFrequency}
              numOctaves={2}
              seed={(frame % 16) + 1}
              stitchTiles="stitch"
            />
            {!mb.grainColor ? (
              <feColorMatrix type="saturate" values="0" />
            ) : null}
          </filter>
          <rect
            width="100%"
            height="100%"
            filter={`url(#${grainFilterId})`}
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
