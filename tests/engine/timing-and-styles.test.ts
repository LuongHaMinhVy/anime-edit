import { describe, expect, it } from "vitest";
import type { StylePackId } from "../../src/engine/types.ts";
import {
  ASPECT_DIMENSIONS,
  applyEasing,
  computeMinSafeScale,
  cubicBezier,
  lerp,
  scaleFrames,
  seededRandom,
} from "../../src/engine/timing.ts";
import { getSafeArea, isPointInSafeArea } from "../../src/engine/safeArea.ts";
import { STYLE_PACKS, getStylePack } from "../../src/styles/index.ts";

describe("timing and aspect utilities", () => {
  it("defines exact dimensions for all supported aspect presets", () => {
    expect(ASPECT_DIMENSIONS).toEqual({
      "9:16": { width: 1080, height: 1920 },
      "3:4": { width: 1080, height: 1440 },
      "4:5": { width: 1080, height: 1350 },
      "1:1": { width: 1080, height: 1080 },
      "4:3": { width: 1440, height: 1080 },
      "16:9": { width: 1920, height: 1080 },
    });
  });

  it("scales 30fps base frame counts across 24, 30, and 60 fps", () => {
    expect(scaleFrames(0, 24)).toBe(0);
    expect(scaleFrames(-5, 60)).toBe(0);

    expect(scaleFrames(1, 24)).toBe(1);
    expect(scaleFrames(6, 24)).toBe(5);
    expect(scaleFrames(6, 30)).toBe(6);
    expect(scaleFrames(6, 60)).toBe(12);
    expect(scaleFrames(9, 60)).toBe(18);
  });

  it("interpolates numbers linearly with lerp", () => {
    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(lerp(10, 20, 1)).toBe(20);
  });

  it("solves cubicBezier curves accurately without external dependencies", () => {
    const linear = cubicBezier(0, 0, 1, 1);
    expect(linear(0)).toBe(0);
    expect(linear(0.25)).toBeCloseTo(0.25, 5);
    expect(linear(0.75)).toBeCloseTo(0.75, 5);
    expect(linear(1)).toBe(1);

    const ease = cubicBezier(0.42, 0, 0.58, 1);
    expect(ease(0.5)).toBeCloseTo(0.5, 4);
    expect(ease(0.25)).toBeLessThan(0.25);
    expect(ease(0.75)).toBeGreaterThan(0.75);
  });

  it("applies all named easings and clamps out-of-range inputs", () => {
    expect(applyEasing(-0.5, "linear")).toBe(0);
    expect(applyEasing(1.5, "linear")).toBe(1);
    expect(applyEasing(0.4, "linear")).toBeCloseTo(0.4, 6);

    expect(applyEasing(0, "cubicOut")).toBe(0);
    expect(applyEasing(1, "cubicOut")).toBe(1);
    expect(applyEasing(0.5, "cubicOut")).toBeCloseTo(0.875, 6);

    expect(applyEasing(0, "expoOut")).toBe(0);
    expect(applyEasing(1, "expoOut")).toBe(1);
    expect(applyEasing(0.5, "expoOut")).toBeGreaterThan(0.95);

    expect(applyEasing(0, "expoInOut")).toBe(0);
    expect(applyEasing(0.5, "expoInOut")).toBeCloseTo(0.5, 6);
    expect(applyEasing(1, "expoInOut")).toBe(1);

    // backOut overshoots past 1 before settling
    expect(applyEasing(0.5, "backOut")).toBeGreaterThan(1);
    expect(applyEasing(1, "backOut")).toBe(1);

    // whipSnap reaches near target very early
    expect(applyEasing(0.3, "whipSnap")).toBeGreaterThan(0.85);
    expect(applyEasing(1, "whipSnap")).toBe(1);

    expect(applyEasing(0, "hold")).toBe(0);
    expect(applyEasing(0.99, "hold")).toBe(0);
    expect(applyEasing(1, "hold")).toBe(1);
  });

  it("produces deterministic Mulberry32 sequences in [0, 1) from seededRandom", () => {
    const rngA1 = seededRandom(42);
    const rngA2 = seededRandom(42);
    const rngB = seededRandom(99);

    const seqA1 = Array.from({ length: 10 }, () => rngA1());
    const seqA2 = Array.from({ length: 10 }, () => rngA2());
    const seqB = Array.from({ length: 10 }, () => rngB());

    expect(seqA1).toEqual(seqA2);
    expect(seqA1).not.toEqual(seqB);
    for (const val of seqA1) {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });

  it("computes minimum safe scale to prevent black borders", () => {
    expect(computeMinSafeScale(0, 1080, 0, false)).toBe(1);
    expect(computeMinSafeScale(-2, 1080, 0, false)).toBe(1);

    expect(computeMinSafeScale(10, 1080, 0, false)).toBeGreaterThanOrEqual(1.15);
    expect(computeMinSafeScale(0, 1080, 4, false)).toBeGreaterThanOrEqual(1.15);
    expect(computeMinSafeScale(0, 1080, -4, false)).toBeGreaterThanOrEqual(1.15);
    expect(computeMinSafeScale(0, 1080, 0, true)).toBeGreaterThanOrEqual(1.15);

    // Very large shake should push required scale above 1.15 baseline
    const heavyScale = computeMinSafeScale(120, 1080, 10, true);
    expect(heavyScale).toBeGreaterThan(1.35);
  });
});

describe("safe areas", () => {
  it("reserves TikTok UI margins for 9:16 and standard margins for 16:9, 4:3, 1:1", () => {
    expect(getSafeArea("9:16")).toEqual({
      left: 0.06,
      right: 0.85,
      top: 0.1,
      bottom: 0.78,
    });

    const wide = { left: 0.06, right: 0.94, top: 0.07, bottom: 0.93 };
    expect(getSafeArea("16:9")).toEqual(wide);
    expect(getSafeArea("4:3")).toEqual(wide);
    expect(getSafeArea("1:1")).toEqual(wide);
    const portrait = {
      left: 0.06,
      right: 0.94,
      top: 0.08,
      bottom: 0.88,
    };
    expect(getSafeArea("4:5")).toEqual(portrait);
    expect(getSafeArea("3:4")).toEqual(portrait);
  });

  it("checks point containment within aspect safe area", () => {
    expect(isPointInSafeArea(0.5, 0.5, "9:16")).toBe(true);
    expect(isPointInSafeArea(0.06, 0.1, "9:16")).toBe(true);
    expect(isPointInSafeArea(0.85, 0.78, "9:16")).toBe(true);

    // Blocked by TikTok right buttons (x > 0.85) or bottom caption (y > 0.78) or top bar (y < 0.1)
    expect(isPointInSafeArea(0.9, 0.5, "9:16")).toBe(false);
    expect(isPointInSafeArea(0.5, 0.82, "9:16")).toBe(false);
    expect(isPointInSafeArea(0.5, 0.08, "9:16")).toBe(false);
    expect(isPointInSafeArea(0.04, 0.5, "9:16")).toBe(false);

    // Same coordinates valid inside 16:9 / 4:3 / 1:1
    expect(isPointInSafeArea(0.9, 0.5, "16:9")).toBe(true);
    expect(isPointInSafeArea(0.5, 0.82, "4:3")).toBe(true);
    expect(isPointInSafeArea(0.5, 0.08, "1:1")).toBe(true);
  });
});

describe("style packs", () => {
  it("registers all 6 style packs and resolves them via getStylePack", () => {
    expect(Object.keys(STYLE_PACKS).sort()).toEqual([
      "ae-flow-overdrive",
      "cinematic-typo",
      "hard-beat-impact",
      "pop-spin-bounce",
      "soft-glaze-flow",
      "velocity-flow",
    ]);

    expect(getStylePack("velocity-flow")).toBe(STYLE_PACKS["velocity-flow"]);
    expect(getStylePack("hard-beat-impact")).toBe(STYLE_PACKS["hard-beat-impact"]);
    expect(getStylePack("cinematic-typo")).toBe(STYLE_PACKS["cinematic-typo"]);
    expect(getStylePack("ae-flow-overdrive")).toBe(STYLE_PACKS["ae-flow-overdrive"]);
    expect(getStylePack("soft-glaze-flow")).toBe(STYLE_PACKS["soft-glaze-flow"]);
    expect(getStylePack("pop-spin-bounce")).toBe(STYLE_PACKS["pop-spin-bounce"]);
  });

  it("throws an explicit error for unknown style pack ids", () => {
    expect(() => getStylePack("non-existent" as StylePackId)).toThrow(
      /unknown style pack/i,
    );
  });

  it("configures velocity-flow with 60fps, velocity curve, whip/zoom transitions, and 2f tolerance", () => {
    const style = getStylePack("velocity-flow");
    expect(style.id).toBe("velocity-flow");
    expect(style.defaultFps).toBe(60);
    expect(style.shotDurationSec.buildup).toEqual([0.7, 1.2]);
    expect(style.shotDurationSec.drop).toEqual([0.4, 0.8]);
    expect(style.defaultRetime.mode).toBe("velocity");
    expect(style.defaultRetime.curve).toEqual([
      { t: 0, speed: 1.6 },
      { t: 0.35, speed: 0.45 },
      { t: 0.75, speed: 0.5 },
      { t: 1, speed: 1.8 },
    ]);
    expect(style.transitions.length).toBeGreaterThanOrEqual(2);
    for (const tr of style.transitions) {
      expect(["whip-left", "whip-right", "whip-up", "zoom-in", "zoom-out"]).toContain(
        tr.type,
      );
      expect(tr.durationAt30).toBeGreaterThanOrEqual(6);
      expect(tr.durationAt30).toBeLessThanOrEqual(9);
    }
    expect(style.fx.vignettePulse).toBe(true);
    expect(style.beatSyncToleranceFramesAt30).toBe(2);
  });

  it("configures hard-beat-impact with 30fps, strong shake, impact-frame, rgb-split, and 2f tolerance", () => {
    const style = getStylePack("hard-beat-impact");
    expect(style.id).toBe("hard-beat-impact");
    expect(style.defaultFps).toBe(30);
    expect(style.shotDurationSec.buildup).toEqual([1.2, 2.0]);
    expect(style.shotDurationSec.drop).toEqual([0.2, 0.5]);
    expect(style.transitions.map((t) => t.type)).toEqual(
      expect.arrayContaining(["hard-cut", "zoom-in", "flash"]),
    );
    expect(style.camera.shakeIntensity).toBeGreaterThanOrEqual(12);
    expect(style.fx.impactFrameEnabled).toBe(true);
    expect(style.fx.impactFramesAt30).toBeGreaterThanOrEqual(1);
    expect(style.fx.impactFramesAt30).toBeLessThanOrEqual(2);
    expect(style.fx.rgbSplitOnKick).toBe(true);
    expect(style.fx.flashOnDrop).toBe(true);
    expect(style.text.defaultRoles).toContain("punch");
    expect(style.beatSyncToleranceFramesAt30).toBe(2);
  });

  it("configures cinematic-typo with 24fps, film grain, letterbox, deep vignette, blur-slide text, and relaxed beat tolerance", () => {
    const style = getStylePack("cinematic-typo");
    expect(style.id).toBe("cinematic-typo");
    expect(style.defaultFps).toBe(24);
    expect(style.shotDurationSec.buildup).toEqual([1.5, 3.0]);
    expect(style.shotDurationSec.drop).toEqual([1.2, 2.2]);
    expect(style.transitions.map((t) => t.type)).toEqual(
      expect.arrayContaining(["crossfade", "hard-cut", "zoom-in"]),
    );
    expect(style.grade.filmGrain).toBeGreaterThan(0.15);
    expect(style.grade.letterbox).toBeGreaterThan(0);
    expect(style.grade.vignette).toBeGreaterThanOrEqual(0.5);
    expect(style.fx.flashOnDrop).toBe(false);
    expect(style.fx.impactFrameEnabled).toBe(false);
    expect(style.text.defaultRoles).toEqual(
      expect.arrayContaining(["quote", "caption", "title"]),
    );
    expect(style.text.defaultEntrance).toBe("blur-slide");
    expect(style.beatSyncToleranceFramesAt30).toBeNull();
  });

  it("configures ae-flow-overdrive with 30fps, glossy non-milky AE CC, flicker/time-warp-rgb/time-slice FX, and no auto-text", () => {
    const style = getStylePack("ae-flow-overdrive");
    expect(style.id).toBe("ae-flow-overdrive");
    expect(style.defaultFps).toBe(30);
    expect(style.defaultRetime.mode).toBe("velocity");
    expect(style.grade.sharpen).toBeGreaterThanOrEqual(0.5);
    expect(style.grade.blackCrushOffset).toBeGreaterThanOrEqual(0.05);
    expect(style.grade.glowThreshold).toBeGreaterThanOrEqual(0.72);
    expect(style.fx.flickerAmplitude).toBeGreaterThan(0);
    expect(style.fx.bloomSwellOnIntro).toBe(true);
    expect(style.fx.timeWarpRgbOnLateDrop).toBe(true);
    expect(style.fx.timeSliceOnDrop).toBe(true);
    expect(style.text.noAutoText).toBe(true);
    expect(style.beatSyncToleranceFramesAt30).toBe(2);
  });

  it("configures soft-glaze-flow (ref2) and pop-spin-bounce (ref3) with their signature transitions and FX", () => {
    const glaze = getStylePack("soft-glaze-flow");
    expect(glaze.defaultFps).toBe(60);
    expect(glaze.transitions.map((t) => t.type)).toEqual(
      expect.arrayContaining(["film-strip", "focus-rack", "crossfade"]),
    );
    expect(glaze.fx.desatPulseOnBeat).toBe(true);
    expect(glaze.fx.splitCurtainOnDrop).toBe(true);
    expect(glaze.fx.flashOnDrop).toBe(false);
    expect(glaze.text.noAutoText).toBe(true);

    const pop = getStylePack("pop-spin-bounce");
    expect(pop.defaultFps).toBe(30);
    expect(pop.transitions.map((t) => t.type)).toEqual(
      expect.arrayContaining(["spin-cw", "spin-ccw", "zoom-in", "zoom-out"]),
    );
    expect(pop.camera.rotateRangeDeg).toBeDefined();
    expect(pop.grade.saturation).toBeGreaterThanOrEqual(1.2);
  });
});
