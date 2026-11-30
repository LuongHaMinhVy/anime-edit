import { Fragment, type FC, type ReactNode } from "react";
import type { ColorGradeTokens } from "../types.ts";
import {
  buildColoristaMatrix,
  resolveMagicBulletGrade,
} from "./MagicBulletConfig.ts";

export interface AnimeCCSvgDefsProps {
  filterId: string;
  grade: ColorGradeTokens;
  chromaX: number;
  chromaY: number;
}

/**
 * Full-frame SVG Anime Edit CC pipeline modeled after After Effects CC stacks
 * (`raw love potions_prob3`: Sharpen + Unsharp Mask2 -> Curves/Lumetri -> selective S_Glow):
 * 1. True arithmetic Unsharp Mask (`orig + k * (orig - blur)`) for razor-sharp anime lineart
 * 2. Deep-ink S-curve gamma + black-point anchor (eliminates washed-out grey shadows)
 * 3. Optional grayscale (monochrome dramatic shots)
 * 4. Selective high-threshold 2-stage optical Deep Glow (only true highlights >= glowThreshold bloom;
 *    skin, pastel hair, and dark shadows stay crystal clear without milky haze)
 * 5. Optional full-frame spatial RGB chromatic aberration (legacy `rgb-split`)
 */
export const AnimeCCSvgDefs: FC<AnimeCCSvgDefsProps> = ({
  filterId,
  grade,
  chromaX,
  chromaY,
}) => {
  const resolvedMb = resolveMagicBulletGrade(grade);
  const glow = Math.min(
    1.2,
    Math.max(0, grade.glow ?? grade.glowIntensity ?? 0),
  );
  const glowRadius = Math.max(3, grade.glowRadius ?? 14);
  const glowThreshold = Math.min(
    0.88,
    Math.max(0.58, grade.glowThreshold ?? 0.74),
  );
  const isDeepGlow2 = grade.glowQuality === "deep2";
  const halation = Math.min(1, Math.max(0, resolvedMb.halation));
  const halationRadius = Math.min(48, Math.max(4, grade.halationRadius ?? 18));
  const diffusion = Math.min(1, Math.max(0, resolvedMb.diffusion));
  const temperature = Math.max(-1, Math.min(1, grade.temperature ?? 0));
  const tint = Math.max(-1, Math.min(1, grade.tint ?? 0));
  const exposure = Math.max(-1, Math.min(1, grade.exposure ?? 0));
  const hasColorista =
    Math.abs(temperature) > 0.01 ||
    Math.abs(tint) > 0.01 ||
    Math.abs(exposure) > 0.01;
  const pop = Math.min(1, Math.max(0, grade.pop ?? 0));
  const crush = Math.min(0.75, Math.max(0, grade.shadowCrush ?? 0));
  const blackOffset = -Math.min(
    0.16,
    Math.max(0, grade.blackCrushOffset ?? crush * 0.09),
  );
  const grayscale = Math.min(1, Math.max(0, resolvedMb.grayscale));
  const sharpen = Math.min(1.5, Math.max(0, (grade.sharpen ?? 0) + pop * 0.45));
  const unsharpRadius = Math.min(4, Math.max(0.4, grade.unsharpRadius ?? 1.15));
  const hasChroma = chromaX > 0.3 || chromaY > 0.3;

  // Deep-ink gamma curve with true black-point anchor
  const gamma = (1 + crush * 0.78).toFixed(3);
  const amp = (1 + crush * 0.22).toFixed(3);

  // True Unsharp Mask: k2 * original + k3 * blurred
  const usmAmount = sharpen * 0.9;
  const k2 = (1 + usmAmount).toFixed(3);
  const k3 = (-usmAmount).toFixed(3);

  // High-threshold linear ramp: pixels below glowThreshold clamp to 0 (zero milky fog)
  const hiSlope = 1 / Math.max(0.12, 1 - glowThreshold);
  const hiIntercept = -glowThreshold * hiSlope;
  const haloGainR = (glow * 0.48).toFixed(3);
  const haloGainG = (glow * 0.44).toFixed(3);
  const haloGainB = (glow * 0.52).toFixed(3);

  const stages: Array<{ id: string; render: (input: string) => ReactNode }> = [];

  if (sharpen > 0.01) {
    stages.push({
      id: "sharpOut",
      render: (input) => (
        <>
          <feGaussianBlur
            in={input}
            stdDeviation={unsharpRadius.toFixed(2)}
            result="usmBlur"
          />
          <feComposite
            in={input}
            in2="usmBlur"
            operator="arithmetic"
            k1="0"
            k2={k2}
            k3={k3}
            k4="0"
            result="sharpOut"
          />
        </>
      ),
    });
  }

  if (crush > 0.01) {
    stages.push({
      id: "ccCurve",
      render: (input) => (
        <feComponentTransfer in={input} result="ccCurve">
          <feFuncR
            type="gamma"
            amplitude={amp}
            exponent={gamma}
            offset={blackOffset.toFixed(3)}
          />
          <feFuncG
            type="gamma"
            amplitude={amp}
            exponent={gamma}
            offset={blackOffset.toFixed(3)}
          />
          <feFuncB
            type="gamma"
            amplitude={amp}
            exponent={gamma}
            offset={blackOffset.toFixed(3)}
          />
        </feComponentTransfer>
      ),
    });
  }

  if (hasColorista) {
    const matrix = buildColoristaMatrix(temperature, tint, exposure);
    stages.push({
      id: "coloristaOut",
      render: (input) => (
        <feColorMatrix
          in={input}
          type="matrix"
          values={matrix}
          result="coloristaOut"
        />
      ),
    });
  }

  if (grayscale > 0.01) {
    stages.push({
      id: "grayOut",
      render: (input) => (
        <feColorMatrix
          in={input}
          type="saturate"
          values={(1 - grayscale).toFixed(3)}
          result="grayOut"
        />
      ),
    });
  }

  if (glow > 0.02) {
    stages.push({
      id: "glowMerged",
      render: (input) => (
        <>
          <feComponentTransfer in={input} result="highlights">
            <feFuncR
              type="linear"
              slope={hiSlope.toFixed(2)}
              intercept={hiIntercept.toFixed(2)}
            />
            <feFuncG
              type="linear"
              slope={hiSlope.toFixed(2)}
              intercept={hiIntercept.toFixed(2)}
            />
            <feFuncB
              type="linear"
              slope={hiSlope.toFixed(2)}
              intercept={hiIntercept.toFixed(2)}
            />
          </feComponentTransfer>
          {isDeepGlow2 ? (
            <>
              <feGaussianBlur
                in="highlights"
                stdDeviation={Math.max(1.8, glowRadius * 0.25).toFixed(1)}
                result="dgOct1"
              />
              <feGaussianBlur
                in="highlights"
                stdDeviation={Math.max(3.5, glowRadius * 0.55).toFixed(1)}
                result="dgOct2"
              />
              <feGaussianBlur
                in="highlights"
                stdDeviation={Math.max(7, glowRadius * 1.1).toFixed(1)}
                result="dgOct3"
              />
              <feGaussianBlur
                in="highlights"
                stdDeviation={Math.max(12, glowRadius * 2.1).toFixed(1)}
                result="dgOct4"
              />
              <feBlend in="dgOct1" in2="dgOct2" mode="screen" result="dgMix12" />
              <feBlend in="dgOct3" in2="dgOct4" mode="screen" result="dgMix34" />
              <feBlend in="dgMix12" in2="dgMix34" mode="screen" result="dualHalo" />
            </>
          ) : (
            <>
              <feGaussianBlur
                in="highlights"
                stdDeviation={Math.max(2.5, glowRadius * 0.42).toFixed(1)}
                result="tightHalo"
              />
              <feGaussianBlur
                in="highlights"
                stdDeviation={Math.max(5, glowRadius).toFixed(1)}
                result="wideHalo"
              />
              <feBlend in="tightHalo" in2="wideHalo" mode="screen" result="dualHalo" />
            </>
          )}
          <feComponentTransfer in="dualHalo" result="scaledHalo">
            <feFuncR type="linear" slope={haloGainR} />
            <feFuncG type="linear" slope={haloGainG} />
            <feFuncB type="linear" slope={haloGainB} />
          </feComponentTransfer>
          <feBlend
            in={input}
            in2="scaledHalo"
            mode="screen"
            result="glowMerged"
          />
        </>
      ),
    });
  }

  if (halation > 0.02) {
    const halSlope = (1 / 0.22).toFixed(2);
    const halIntercept = (-0.78 / 0.22).toFixed(2);
    const rGain = (halation * 0.62).toFixed(3);
    const gGain = (halation * 0.16).toFixed(3);
    const bGain = (halation * 0.04).toFixed(3);
    stages.push({
      id: "halationMerged",
      render: (input) => (
        <>
          <feComponentTransfer in={input} result="halHi">
            <feFuncR type="linear" slope={halSlope} intercept={halIntercept} />
            <feFuncG type="linear" slope={halSlope} intercept={halIntercept} />
            <feFuncB type="linear" slope={halSlope} intercept={halIntercept} />
          </feComponentTransfer>
          <feGaussianBlur
            in="halHi"
            stdDeviation={halationRadius.toFixed(1)}
            result="halBlur"
          />
          <feColorMatrix
            in="halBlur"
            type="matrix"
            values={`${rGain} 0 0 0 0  0 ${gGain} 0 0 0  0 0 ${bGain} 0 0  0 0 0 1 0`}
            result="halRed"
          />
          <feBlend
            in={input}
            in2="halRed"
            mode="screen"
            result="halationMerged"
          />
        </>
      ),
    });
  }

  if (diffusion > 0.02) {
    const diffBlur = (8 + diffusion * 14).toFixed(1);
    const diffGain = (diffusion * 0.34).toFixed(3);
    stages.push({
      id: "diffusionMerged",
      render: (input) => (
        <>
          <feGaussianBlur in={input} stdDeviation={diffBlur} result="diffBlur" />
          <feComponentTransfer in="diffBlur" result="diffScaled">
            <feFuncR type="linear" slope={diffGain} />
            <feFuncG type="linear" slope={diffGain} />
            <feFuncB type="linear" slope={diffGain} />
          </feComponentTransfer>
          <feBlend
            in={input}
            in2="diffScaled"
            mode="screen"
            result="diffusionMerged"
          />
        </>
      ),
    });
  }

  if (hasChroma) {
    stages.push({
      id: "chromaOut",
      render: (input) => (
        <>
          <feColorMatrix
            in={input}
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
            in={input}
            type="matrix"
            values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
            result="gChan"
          />
          <feColorMatrix
            in={input}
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
          <feBlend in="rg" in2="bShift" mode="screen" result="chromaOut" />
        </>
      ),
    });
  }

  if (stages.length === 0) {
    return null;
  }

  let currentInput = "SourceGraphic";
  const renderedStages = stages.map((stage) => {
    const node = (
      <Fragment key={stage.id}>
        {stage.render(currentInput)}
      </Fragment>
    );
    currentInput = stage.id;
    return node;
  });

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
          {renderedStages}
        </filter>
      </defs>
    </svg>
  );
};
