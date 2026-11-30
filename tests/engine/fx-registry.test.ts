import type React from "react";
import { describe, expect, it } from "vitest";
import { computeDesatPulseAmount } from "../../src/engine/fx/DesatPulseFX.tsx";
import { computeFlashOpacity } from "../../src/engine/fx/FlashFX.tsx";
import { computeFlickerBrightness } from "../../src/engine/fx/FlickerFX.tsx";
import { computeImpactFrameFilter } from "../../src/engine/fx/ImpactFrameFX.tsx";
import {
  FX_REGISTRY,
  getFxPass,
  registerFxPass,
  type FxPassComponent,
} from "../../src/engine/fx/registry.ts";
import { computeSplitCurtainOpacities } from "../../src/engine/fx/SplitCurtainFX.tsx";
import { computeTimeSliceBands } from "../../src/engine/fx/TimeSliceFX.tsx";
import { resolveTimeWarpRgbParams } from "../../src/engine/fx/TimeWarpRgbFX.tsx";

describe("FX registry and v1/AE passes", () => {
  it("registers all spec, ref-1/2/3, and AE-parity FX pass types", () => {
    expect(Object.keys(FX_REGISTRY).sort()).toEqual([
      "bloom-swell",
      "desat-pulse",
      "flash",
      "flicker",
      "glitch-slice",
      "impact-frame",
      "lens-flare",
      "letterbox",
      "light-rays",
      "overlay-video",
      "particles",
      "rgb-split",
      "shutter-wipe",
      "split-curtain",
      "time-slice",
      "time-warp-rgb",
      "twitch",
      "vhs-retro",
      "vignette-pulse",
    ]);
  });

  it("supports swapping an FX renderer via registerFxPass without schema changes", () => {
    const original = getFxPass("rgb-split");
    const customShaderPass: FxPassComponent = () => null as unknown as React.ReactElement;
    try {
      registerFxPass("rgb-split", customShaderPass);
      expect(getFxPass("rgb-split")).toBe(customShaderPass);
    } finally {
      registerFxPass("rgb-split", original);
    }
    expect(getFxPass("rgb-split")).toBe(original);
  });

  it("computes high-contrast grayscale and invert filters for impact frames", () => {
    expect(computeImpactFrameFilter("bw-high-contrast")).toContain("grayscale(1)");
    expect(computeImpactFrameFilter("bw-high-contrast")).toContain("contrast(");
    expect(computeImpactFrameFilter("invert")).toContain("invert(1)");
  });

  it("decays flash opacity from peak at frame 0 to 0 at end of duration", () => {
    const start = computeFlashOpacity(0, 6, 0.85);
    const mid = computeFlashOpacity(2, 6, 0.85);
    const end = computeFlashOpacity(5, 6, 0.85);
    const past = computeFlashOpacity(6, 6, 0.85);

    expect(start).toBeCloseTo(0.85, 3);
    expect(mid).toBeLessThan(start);
    expect(mid).toBeGreaterThan(0);
    expect(end).toBeCloseTo(0, 3);
    expect(past).toBe(0);
  });

  it("computes deterministic bounded S_Flicker exposure modulation", () => {
    const a = computeFlickerBrightness(12, 30, 0.08, 1.0, 0, 42);
    const b = computeFlickerBrightness(12, 30, 0.08, 1.0, 0, 42);
    const c = computeFlickerBrightness(15, 30, 0.08, 1.0, 0, 42);

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toBeGreaterThanOrEqual(0.9);
    expect(a).toBeLessThanOrEqual(1.1);
  });

  it("resolves S_TimeWarpRGB persistent and decaying temporal channel offsets", () => {
    const persistent = resolveTimeWarpRgbParams(
      { mode: "persistent", redOffset: 2, blueOffset: -2, prismPx: 2.5 },
      10,
      100,
    );
    expect(persistent.active).toBe(true);
    expect(persistent.redOffsetFrames).toBe(2);
    expect(persistent.blueOffsetFrames).toBe(-2);
    expect(persistent.prismPx).toBe(2.5);

    const decayEnd = resolveTimeWarpRgbParams(
      { mode: "decay", redOffset: 2, blueOffset: -2, prismPx: 2 },
      9,
      10,
    );
    expect(decayEnd.active).toBe(false);
  });

  it("computes alternating displaced S_TimeSlice bands with clamped shift", () => {
    const horiz = computeTimeSliceBands("horizontal", 4, 18, -3, 0);
    expect(horiz).toHaveLength(4);
    expect(horiz[0].isDisplaced).toBe(false);
    expect(horiz[1].isDisplaced).toBe(true);
    expect(horiz[1].frameOffset).toBe(-3);
    expect(Math.abs(horiz[1].offsetXPx)).toBe(18);
    expect(horiz[1].clipPath).toContain("inset(25.000% 0% 50.000% 0%)");

    const vert = computeTimeSliceBands("vertical", 2, 100, -2, 1);
    expect(vert[0].isDisplaced).toBe(true);
    expect(Math.abs(vert[0].offsetYPx)).toBe(24);
  });

  it("computes desat-pulse snap/release and split-curtain staggered halves", () => {
    expect(computeDesatPulseAmount(0, 4, 0.9)).toBeCloseTo(0.9, 3);
    expect(computeDesatPulseAmount(3, 4, 0.9)).toBe(0);
    expect(computeDesatPulseAmount(0, 2, 0.92)).toBeCloseTo(0.92, 3);

    const early = computeSplitCurtainOpacities(2, 10, 0.92);
    const late = computeSplitCurtainOpacities(7, 10, 0.92);
    expect(early.firstHalfOpacity).toBeGreaterThan(early.secondHalfOpacity);
    expect(late.secondHalfOpacity).toBeGreaterThan(late.firstHalfOpacity);
  });
});
