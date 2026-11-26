import { describe, expect, it } from "vitest";
import { sampleBeatCamera } from "../../src/engine/BeatCameraRig.tsx";
import { computeFocalTransform } from "../../src/engine/FocalCrop.tsx";

describe("FocalCrop computeFocalTransform", () => {
  it("increases scale and shifts upward when cropBottomPct removes bottom subtitles", () => {
    const clean = computeFocalTransform({
      focalX: 0.5,
      focalY: 0.5,
      scale: 1.0,
      cropBottomPct: 0,
      progress: 0.5,
    });
    const cropped = computeFocalTransform({
      focalX: 0.5,
      focalY: 0.5,
      scale: 1.0,
      cropBottomPct: 0.15,
      progress: 0.5,
    });

    expect(cropped.effectiveScale).toBeGreaterThanOrEqual(1.15);
    expect(cropped.effectiveScale).toBeGreaterThan(clean.effectiveScale);
    expect(cropped.objectPosition).toBe("50.00% 50.00%");
  });

  it("centers off-center focalX/focalY faces via translate3d clamped safely inside scaled bounds", () => {
    // Subject on right side (focalX=0.76) of 16:9 source cropped to 1:1 at scale=1.5
    const rightFace = computeFocalTransform({
      focalX: 0.76,
      focalY: 0.35,
      scale: 1.5,
      sourceAspect: 16 / 9,
      viewportAspect: 1,
      minCoverScale: 1.12,
      progress: 0.5,
    });
    // Must translate LEFT (negative X) to bring right-side face to center 50%,
    // and DOWN (positive Y) to bring upper face (0.35) toward center 50%
    expect(rightFace.translateXPct).toBeLessThan(-50);
    expect(rightFace.translateYPct).toBeGreaterThan(10);
    // Clamped strictly inside max safe shift so no black edge appears
    const maxSafeX = ((16 / 9) * 1.5 - 1.12) * 50;
    const maxSafeY = (1.5 - 1.12) * 50;
    expect(Math.abs(rightFace.translateXPct)).toBeLessThanOrEqual(maxSafeX + 0.01);
    expect(Math.abs(rightFace.translateYPct)).toBeLessThanOrEqual(maxSafeY + 0.01);
  });

  it("interpolates zoom, pan, and rotation across progress", () => {
    const start = computeFocalTransform({
      focalX: 0.5,
      focalY: 0.5,
      scale: 1.2,
      zoom: [1, 1.1],
      panX: [-4, 4],
      panY: [2, -2],
      rotateDeg: [-2, 2],
      progress: 0,
    });
    const end = computeFocalTransform({
      focalX: 0.5,
      focalY: 0.5,
      scale: 1.2,
      zoom: [1, 1.1],
      panX: [-4, 4],
      panY: [2, -2],
      rotateDeg: [-2, 2],
      progress: 1,
    });

    expect(start.effectiveScale).toBeCloseTo(1.2, 4);
    expect(end.effectiveScale).toBeCloseTo(1.32, 4);
    expect(start.translateXPct).toBe(-4);
    expect(end.translateXPct).toBe(4);
    expect(start.rotateDeg).toBe(-2);
    expect(end.rotateDeg).toBe(2);
  });
});

describe("BeatCameraRig sampleBeatCamera", () => {
  it("produces deterministic camera shake that decays to zero after decayFrames", () => {
    const base = {
      durationFrames: 30,
      fps: 30 as const,
      seed: 1337,
      width: 1080,
      camera: { shake: { intensity: 18, decayFrames: 8, axis: "xy" as const } },
      transitionIn: { type: "hard-cut" as const, durationFrames: 0 },
    };

    const f1a = sampleBeatCamera({ ...base, localFrame: 1 });
    const f1b = sampleBeatCamera({ ...base, localFrame: 1 });
    const f8 = sampleBeatCamera({ ...base, localFrame: 8 });

    expect(f1a).toEqual(f1b);
    expect(Math.hypot(f1a.translateX, f1a.translateY)).toBeGreaterThan(0);
    expect(f8.translateX).toBe(0);
    expect(f8.translateY).toBe(0);
    expect(f8.rotateDeg).toBe(0);
  });

  it("applies horizontal displacement and motion blur for whip-left and settles cleanly", () => {
    const base = {
      durationFrames: 30,
      fps: 30 as const,
      seed: 7,
      width: 1080,
      transitionIn: { type: "whip-left" as const, durationFrames: 6 },
    };

    const start = sampleBeatCamera({ ...base, localFrame: 0 });
    const mid = sampleBeatCamera({ ...base, localFrame: 2 });
    const settled = sampleBeatCamera({ ...base, localFrame: 6 });

    expect(start.translateX).toBeGreaterThan(200);
    expect(mid.blurPx).toBeGreaterThan(0);
    expect(settled.translateX).toBe(0);
    expect(settled.blurPx).toBe(0);
  });

  it("settles zoom-in and punchOnStart back to scale 1 after transition/punch decay", () => {
    const base = {
      durationFrames: 30,
      fps: 30 as const,
      seed: 9,
      width: 1080,
      camera: { punchOnStart: 0.1 },
      transitionIn: { type: "zoom-in" as const, durationFrames: 6 },
    };

    const start = sampleBeatCamera({ ...base, localFrame: 0 });
    const settled = sampleBeatCamera({ ...base, localFrame: 10 });

    expect(start.scale).toBeGreaterThan(1);
    expect(settled.scale).toBe(1);
    expect(settled.blurPx).toBe(0);
  });

  it("never shrinks below scale 1 on punch rebound and keeps outgoing whip opaque", () => {
    for (let f = 0; f < 10; f++) {
      const sample = sampleBeatCamera({
        localFrame: f,
        durationFrames: 30,
        fps: 30,
        seed: 9,
        width: 1080,
        camera: { punchOnStart: 0.12 },
        transitionIn: { type: "zoom-in", durationFrames: 6 },
      });
      expect(sample.scale).toBeGreaterThanOrEqual(1);
    }

    const outgoingWhip = sampleBeatCamera({
      localFrame: 25,
      durationFrames: 30,
      fps: 30,
      seed: 9,
      width: 1080,
      transitionIn: { type: "hard-cut", durationFrames: 0 },
      outgoingTransition: { type: "whip-left", durationFrames: 6 },
      outgoingLocalFrame: 3,
    });
    expect(outgoingWhip.opacity).toBe(1);
    expect(outgoingWhip.translateX).toBeLessThan(0);
  });

  it("accelerates smoothly into the cut via nextTransition (S_BlurMoCurves expoIn tail) and snaps in opaquely", () => {
    const tail = sampleBeatCamera({
      localFrame: 29,
      durationFrames: 30,
      fps: 30,
      seed: 9,
      width: 1080,
      transitionIn: { type: "hard-cut", durationFrames: 0 },
      nextTransition: { type: "whip-left", durationFrames: 4 },
    });
    expect(tail.translateX).toBeLessThan(-100);
    expect(tail.blurX).toBeGreaterThan(20);
    expect(tail.scale).toBeGreaterThan(1.15);
    expect(tail.opacity).toBe(1);

    const incoming = sampleBeatCamera({
      localFrame: 0,
      durationFrames: 20,
      fps: 30,
      seed: 9,
      width: 1080,
      transitionIn: { type: "whip-left", durationFrames: 4 },
    });
    expect(incoming.opacity).toBe(1);
    expect(incoming.translateX).toBeGreaterThan(200);
    expect(incoming.scale).toBeGreaterThan(1.2);
  });

  it("supports ref2/ref3 transitions: spin-cw, film-strip, and focus-rack with safe overscan", () => {
    const spinTail = sampleBeatCamera({
      localFrame: 29,
      durationFrames: 30,
      fps: 30,
      seed: 4,
      width: 1080,
      transitionIn: { type: "hard-cut", durationFrames: 0 },
      nextTransition: { type: "spin-cw", durationFrames: 8 },
    });
    expect(spinTail.rotateDeg).toBeGreaterThan(40);
    expect(spinTail.scale).toBeGreaterThan(1.3);
    expect(spinTail.opacity).toBe(1);

    const spinIn = sampleBeatCamera({
      localFrame: 0,
      durationFrames: 24,
      fps: 30,
      seed: 4,
      width: 1080,
      transitionIn: { type: "spin-cw", durationFrames: 8 },
    });
    expect(spinIn.rotateDeg).toBeLessThan(-40);
    expect(spinIn.scale).toBeGreaterThan(1.35);

    const filmIn = sampleBeatCamera({
      localFrame: 0,
      durationFrames: 24,
      fps: 30,
      seed: 4,
      width: 1080,
      transitionIn: { type: "film-strip", durationFrames: 5 },
    });
    expect(filmIn.filmStripPos).toBeCloseTo(0.5, 2);
    expect(filmIn.blurX).toBeGreaterThan(15);

    const focusIn = sampleBeatCamera({
      localFrame: 0,
      durationFrames: 24,
      fps: 30,
      seed: 4,
      width: 1080,
      transitionIn: { type: "focus-rack", durationFrames: 5 },
    });
    expect(focusIn.blurPx).toBeGreaterThan(10);
    expect(focusIn.brightnessBoost).toBeGreaterThan(1.1);
  });
});
