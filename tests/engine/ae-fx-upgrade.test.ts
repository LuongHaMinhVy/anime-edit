import { describe, expect, it } from "vitest";
import { buildDenoiseFilter } from "../../scripts/lib/retime/ffmpeg-pts.mjs";
import { lintEditTimeline } from "../../scripts/lint-edit.mjs";
import { sampleBeatCamera } from "../../src/engine/BeatCameraRig.tsx";
import { computeLensFlareGhosts } from "../../src/engine/fx/LensFlareFX.tsx";
import {
  buildColoristaMatrix,
  MAGIC_BULLET_FILM_STOCKS,
  MAGIC_BULLET_LOOKS,
  resolveMagicBulletGrade,
} from "../../src/engine/fx/MagicBulletConfig.ts";
import { generateParticles } from "../../src/engine/fx/ParticleFieldFX.tsx";
import { FX_REGISTRY, getFxPass } from "../../src/engine/fx/registry.ts";
import { sampleTwitchOffset } from "../../src/engine/fx/TwitchFX.tsx";
import { applyEasing } from "../../src/engine/timing.ts";
import type { EasingName, EditTimeline, FxEventType } from "../../src/engine/types.ts";

describe("AE-parity FX & Flow easing upgrades", () => {
  it("evaluates all Flow-style easing curves cleanly at endpoints and midpoints", () => {
    const flowCurves: EasingName[] = [
      "flowFastIn",
      "flowSnapOut",
      "flowGraphS",
      "flowElastic",
      "flowOvershoot",
    ];
    for (const curve of flowCurves) {
      expect(applyEasing(0, curve)).toBeCloseTo(0, 4);
      expect(applyEasing(1, curve)).toBeCloseTo(1, 4);
      expect(Number.isFinite(applyEasing(0.5, curve))).toBe(true);
    }
    expect(applyEasing(0.3, "flowFastIn")).toBeGreaterThan(0.65);
    expect(applyEasing(0.3, "flowSnapOut")).toBeLessThan(0.15);
    expect(applyEasing(0.45, "flowOvershoot")).toBeGreaterThan(1.0);
  });

  it("registers all 5 new AE-parity FX passes in FX_REGISTRY", () => {
    const added: FxEventType[] = [
      "twitch",
      "lens-flare",
      "vhs-retro",
      "particles",
      "light-rays",
    ];
    for (const key of added) {
      expect(FX_REGISTRY[key]).toBeTypeOf("function");
      expect(getFxPass(key)).toBe(FX_REGISTRY[key]);
    }
  });

  it("samples Video Copilot Twitch deterministically with automatic overscan scale guard", () => {
    const a = sampleTwitchOffset(0, 12, { amount: 0.9, slidePx: 32, seed: 7 }, 1080);
    const b = sampleTwitchOffset(0, 12, { amount: 0.9, slidePx: 32, seed: 7 }, 1080);
    expect(a).toEqual(b);
    expect(a.active).toBe(true);
    expect(a.scaleBoost).toBeGreaterThan(1.03);

    const end = sampleTwitchOffset(12, 12, { amount: 0.9, slidePx: 32, seed: 7 }, 1080);
    expect(end.active).toBe(false);
    expect(end.scaleBoost).toBe(1);
  });

  it("computes Optical Flares iris ghosts symmetrically across frame center", () => {
    const ghosts = computeLensFlareGhosts(20, 30, "#64d8ff", "#c084fc", 0.9);
    expect(ghosts.length).toBe(5);
    expect(ghosts[ghosts.length - 1].xPct).toBeGreaterThan(50);
    expect(ghosts[ghosts.length - 1].yPct).toBeGreaterThan(50);
  });

  it("generates deterministic Particular particles across all presets", () => {
    const presets = ["embers", "dust", "snow", "sparks", "speed-lines"] as const;
    for (const preset of presets) {
      const p1 = generateParticles(preset, 15, 30, 24, 99, "#ff7b29", "#ffd166", 1);
      const p2 = generateParticles(preset, 15, 30, 24, 99, "#ff7b29", "#ffd166", 1);
      expect(p1).toEqual(p2);
      expect(p1.length).toBe(24);
    }
  });

  it("adds RSMB-style directional motion blur when camera.motionBlurAmount > 0", () => {
    const noMb = sampleBeatCamera({
      localFrame: 1,
      durationFrames: 30,
      fps: 30,
      seed: 12,
      width: 1080,
      camera: { punchOnStart: 0.14, shake: { intensity: 24, decayFrames: 8 } },
      transitionIn: { type: "hard-cut", durationFrames: 0 },
    });
    const withMb = sampleBeatCamera({
      localFrame: 1,
      durationFrames: 30,
      fps: 30,
      seed: 12,
      width: 1080,
      camera: {
        punchOnStart: 0.14,
        motionBlurAmount: 0.85,
        shake: { intensity: 24, decayFrames: 8 },
      },
      transitionIn: { type: "hard-cut", durationFrames: 0 },
    });
    expect(withMb.blurPx).toBeGreaterThan(noMb.blurPx);
  });

  it("enforces strobe safety when heavy twitch flashes exceed 3/sec in lintEditTimeline", () => {
    const baseTimeline: EditTimeline = {
      meta: {
        slug: "twitch-test",
        title: "Twitch Test",
        style: "hard-beat-impact",
        aspect: "9:16",
        width: 1080,
        height: 1920,
        fps: 30,
        durationFrames: 60,
        seed: 1,
      },
      audio: { src: "prepared/test.mp3", volume: 0.9, fadeInFrames: 0, fadeOutFrames: 0, sfx: [] },
      shots: [
        {
          id: "shot_001",
          clipId: "clip_001",
          startFrame: 0,
          endFrame: 60,
          source: { path: "clip.mp4", inSec: 0, outSec: 2 },
          preparedSrc: "prepared/clip.mp4",
          preparedFrames: 60,
          retime: { mode: "constant", rate: 1, interpolation: "none" },
          framing: { focalX: 0.5, focalY: 0.5, scale: 1.2 },
          transitionIn: { type: "hard-cut", durationFrames: 0 },
        },
      ],
      fxTrack: [
        { id: "tw1", startFrame: 0, endFrame: 4, type: "twitch", params: { lightAmount: 0.6 } },
        { id: "tw2", startFrame: 6, endFrame: 10, type: "twitch", params: { lightAmount: 0.6 } },
        { id: "tw3", startFrame: 12, endFrame: 16, type: "twitch", params: { lightAmount: 0.6 } },
        { id: "tw4", startFrame: 18, endFrame: 22, type: "twitch", params: { lightAmount: 0.6 } },
      ],
      textTrack: [],
    };
    const res = lintEditTimeline(baseTimeline, { skipFileChecks: true });
    expect(res.errors.some((e: { code: string }) => e.code === "STROBE_RATE_EXCEEDED")).toBe(true);
  });

  it("implements Magic Bullet Suite: 8 Looks, 3 Film stocks, Colorista matrix, and Denoiser filters", () => {
    expect(Object.keys(MAGIC_BULLET_LOOKS).length).toBe(8);
    expect(Object.keys(MAGIC_BULLET_FILM_STOCKS).length).toBe(3);

    const matrix = buildColoristaMatrix(0.5, -0.2, 0.3);
    expect(matrix.split(/\s+/).length).toBe(20);

    const resolved = resolveMagicBulletGrade({
      contrast: 1.1,
      saturation: 1.0,
      brightness: 1.0,
      vignette: 0.2,
      filmGrain: 0.05,
      letterbox: 0,
      filmLook: "cinestill-800t",
      filmStock: "16mm-gritty",
    });
    expect(resolved.halation).toBeGreaterThanOrEqual(0.42);
    expect(resolved.diffusion).toBeGreaterThanOrEqual(0.2);
    expect(resolved.grainOpacity).toBeGreaterThanOrEqual(0.22);
    expect(resolved.grainColor).toBe(true);

    expect(buildDenoiseFilter("none")).toBe("");
    expect(buildDenoiseFilter("light")).toContain("hqdn3d=");
    expect(buildDenoiseFilter("anime-clean")).toContain("deband=");
    expect(() => buildDenoiseFilter("invalid")).toThrow();
  });
});
