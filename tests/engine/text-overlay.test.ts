import { describe, expect, it } from "vitest";
import {
  buildTextLegibilityStyle,
  computeTextEntranceState,
} from "../../src/engine/text/KineticAccentWord.tsx";
import { resolveTextBoxPosition } from "../../src/engine/text/TextOverlayLayer.tsx";

describe("TextOverlayLayer positioning and scaling", () => {
  it("clamps coordinates into 9:16 TikTok safe area and scales fontSize by height", () => {
    const vertical = resolveTextBoxPosition(
      { x: 0.95, y: 0.9, fontSize: 120 },
      "9:16",
      1080,
      1920,
    );
    expect(vertical.leftPx).toBeLessThanOrEqual(Math.round(0.85 * 1080));
    expect(vertical.topPx).toBeLessThanOrEqual(Math.round(0.78 * 1920));
    expect(vertical.fontSizePx).toBe(120);

    const wide = resolveTextBoxPosition(
      { x: 0.5, y: 0.5, fontSize: 120 },
      "16:9",
      1920,
      1080,
    );
    expect(wide.leftPx).toBe(960);
    expect(wide.topPx).toBe(540);
    expect(wide.fontSizePx).toBe(Math.round(120 * (1080 / 1920)));
  });
});

describe("KineticAccentWord motion and legibility", () => {
  it("starts blurred/offset for blur-slide and settles cleanly to 0 blur and opacity 1", () => {
    const start = computeTextEntranceState("blur-slide", "blur-out", 0, 30, 30);
    const settled = computeTextEntranceState("blur-slide", "blur-out", 10, 30, 30);
    const exiting = computeTextEntranceState("blur-slide", "blur-out", 28, 30, 30);

    expect(start.blurPx).toBeGreaterThan(0);
    expect(start.offsetX).toBeLessThan(0);
    expect(settled).toEqual({
      opacity: 1,
      blurPx: 0,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
    });
    expect(exiting.opacity).toBeLessThan(1);
    expect(exiting.blurPx).toBeGreaterThan(0);
  });

  it("overshoots slightly on pop-beat and settles to scale 1", () => {
    const early = computeTextEntranceState("pop-beat", "cut", 0, 20, 30);
    const settled = computeTextEntranceState("pop-beat", "cut", 10, 20, 30);

    expect(early.scale).toBeLessThan(1);
    expect(settled.scale).toBe(1);
    expect(settled.opacity).toBe(1);
  });

  it("never uses hard text outlines or WebkitTextStroke in legibility styles", () => {
    for (const role of ["title", "punch", "quote", "caption", "jp-accent"] as const) {
      const style = buildTextLegibilityStyle(role) as Record<string, unknown>;
      expect(style.WebkitTextStroke).toBeUndefined();
      expect(style.webkitTextStroke).toBeUndefined();
      expect(style.textStroke).toBeUndefined();
    }
  });
});
