import type React from "react";
import { describe, expect, it } from "vitest";
import { computeFlashOpacity } from "../../src/engine/fx/FlashFX.tsx";
import { computeImpactFrameFilter } from "../../src/engine/fx/ImpactFrameFX.tsx";
import {
  FX_REGISTRY,
  getFxPass,
  registerFxPass,
  type FxPassComponent,
} from "../../src/engine/fx/registry.ts";

describe("FX registry and v1 passes", () => {
  it("registers all spec and ref-1 FX pass types", () => {
    expect(Object.keys(FX_REGISTRY).sort()).toEqual([
      "bloom-swell",
      "flash",
      "glitch-slice",
      "impact-frame",
      "letterbox",
      "overlay-video",
      "rgb-split",
      "shutter-wipe",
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
});
