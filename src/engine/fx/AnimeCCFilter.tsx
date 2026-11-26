import type React from "react";
import type { ColorGradeTokens } from "../types.ts";

export interface AnimeCCSvgDefsProps {
  filterId: string;
  grade: ColorGradeTokens;
  chromaX: number;
  chromaY: number;
}

/**
 * Full-frame SVG Anime Edit CC pipeline applied directly to ShotLayer:
 * 1. Optional crisp lineart sharpen (unsharp kernel)
 * 2. Shadow-crush / S-curve gamma transfer (turns flat daylight anime into glossy edit contrast)
 * 3. Optional grayscale (monochrome shots)
 * 4. True optical Deep Glow / Bloom halo (threshold highlights -> blur -> screen blend)
 * 5. Optional full-frame RGB chromatic aberration (Cycles 3 & 4)
 */
export const AnimeCCSvgDefs: React.FC<AnimeCCSvgDefsProps> = ({
  filterId,
  grade,
  chromaX,
  chromaY,
}) => {
  const glow = Math.min(1.2, Math.max(0, grade.glowIntensity ?? 0));
  const glowRadius = Math.max(2, grade.glowRadius ?? 14);
  const crush = Math.min(0.45, Math.max(0, grade.shadowCrush ?? 0));
  const grayscale = Math.min(1, Math.max(0, grade.grayscale ?? 0));
  const sharpen = Math.min(1, Math.max(0, grade.sharpen ?? 0));
  const hasChroma = chromaX > 0.3 || chromaY > 0.3;

  // S-curve gamma + slight black-point crush for glossy anime edit look
  const gamma = (1 + crush * 0.72).toFixed(3);
  const amp = (1 + crush * 0.16).toFixed(3);
  const offset = (-crush * 0.12).toFixed(3);

  // Subtle unsharp kernel: center = 1 + 4*k, neighbors = -k
  const k = sharpen * 0.35;
  const center = (1 + 4 * k).toFixed(3);
  const edge = (-k).toFixed(3);
  const kernelMatrix = `0 ${edge} 0 ${edge} ${center} ${edge} 0 ${edge} 0`;

  let current = "SourceGraphic";

  return (
    <svg
      width="0"
      height="0"
      style={{ position: "absolute", pointerEvents: "none" }}
    >
      <defs>
        <filter
          id={filterId}
          x="-12%"
          y="-12%"
          width="124%"
          height="124%"
          colorInterpolationFilters="sRGB"
        >
          {sharpen > 0.01 ? (
            <feConvolveMatrix
              in={current}
              order="3"
              kernelMatrix={kernelMatrix}
              preserveAlpha="true"
              result="sharpOut"
            />
          ) : null}
          {(() => {
            if (sharpen > 0.01) current = "sharpOut";
            return null;
          })()}

          {crush > 0.005 ? (
            <feComponentTransfer in={current} result="ccCurve">
              <feFuncR
                type="gamma"
                amplitude={amp}
                exponent={gamma}
                offset={offset}
              />
              <feFuncG
                type="gamma"
                amplitude={amp}
                exponent={gamma}
                offset={offset}
              />
              <feFuncB
                type="gamma"
                amplitude={amp}
                exponent={gamma}
                offset={offset}
              />
            </feComponentTransfer>
          ) : null}
          {(() => {
            if (crush > 0.005) current = "ccCurve";
            return null;
          })()}

          {grayscale > 0.01 ? (
            <feColorMatrix
              in={current}
              type="saturate"
              values={(1 - grayscale).toFixed(3)}
              result="grayOut"
            />
          ) : null}
          {(() => {
            if (grayscale > 0.01) current = "grayOut";
            return null;
          })()}

          {glow > 0.01 ? (
            <>
              {/* Extract bright highlights only so shadows stay deep and clean */}
              <feComponentTransfer in={current} result="brightPass">
                <feFuncR
                  type="linear"
                  slope={(1.65 * glow).toFixed(3)}
                  intercept={(-0.55 * glow).toFixed(3)}
                />
                <feFuncG
                  type="linear"
                  slope={(1.5 * glow).toFixed(3)}
                  intercept={(-0.55 * glow).toFixed(3)}
                />
                <feFuncB
                  type="linear"
                  slope={(1.75 * glow).toFixed(3)}
                  intercept={(-0.55 * glow).toFixed(3)}
                />
              </feComponentTransfer>
              <feGaussianBlur
                in="brightPass"
                stdDeviation={glowRadius.toFixed(1)}
                result="glowBlur"
              />
              <feBlend
                in={current}
                in2="glowBlur"
                mode="screen"
                result="glowMerged"
              />
            </>
          ) : null}
          {(() => {
            if (glow > 0.01) current = "glowMerged";
            return null;
          })()}

          {hasChroma ? (
            <>
              <feColorMatrix
                in={current}
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="rChan"
              />
              <feOffset
                in="rChan"
                dx={chromaX.toFixed(2)}
                dy={chromaY.toFixed(2)}
                result="rShift"
              />
              <feColorMatrix
                in={current}
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="gChan"
              />
              <feColorMatrix
                in={current}
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="bChan"
              />
              <feOffset
                in="bChan"
                dx={(-chromaX).toFixed(2)}
                dy={(-chromaY).toFixed(2)}
                result="bShift"
              />
              <feBlend in="rShift" in2="gChan" mode="screen" result="rg" />
              <feBlend in="rg" in2="bShift" mode="screen" result="finalOut" />
            </>
          ) : null}
        </filter>
      </defs>
    </svg>
  );
};
