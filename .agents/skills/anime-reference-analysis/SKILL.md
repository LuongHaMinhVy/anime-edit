---
name: anime-reference-analysis
description: >-
  Use when studying or replicating the pacing, loop structure, cuts, velocity curves, camera shake,
  transitions, color correction, or text accents of a reference TikTok anime edit or After Effects
  .aep project before building edit.json.
---

# Anime Reference Analysis

Never guess an anime edit's rhythm or FX recipe from a few random screenshots or raw cut-event
counts alone. Extract consecutive 60-frame sheets from `.mp4` — and whenever an After Effects
`.aep` project file is available, decode its binary RIFX tree directly with `analyze:aep`.

## Reference docs

- Quantitative brief & blueprint template: [references/spec-template.md](./references/spec-template.md)

## Workflow

1. **Decode After Effects `.aep` project directly (when available):**
   ```powershell
   pnpm run analyze:aep -- --input references/<project>.aep --out out/aep-analysis/<slug>.json
   ```
   Inspect the generated `.md` summary and `.json` report to capture:
   - **Exact composition hierarchy:** raw edit precomp vs CC adjustment comp vs master FX comp.
   - **Exact cut cadence:** named precomp/footage layer `timelineInSec` and frame spans (reveals
     fast micro-cuts like `8f -> 6f -> 4f -> 4f` bursts that visual inspection can easily merge).
   - **Exact CC stack order:** e.g. `ADBE SelectiveColor` -> `ADBE Sharpen` + `ADBE Unsharp Mask2`
     -> `MB LookSuite3` + `S_Glow` + `ADBE CurvesCustom` + `ADBE Lumetri` -> `S_EdgeAwareBlur` ->
     top `Haze/Glow`.
   - **Exact master FX activation times:** e.g. `S_Flicker` (`0.00s..end`), `S_TimeWarpRGB` +
     `BCC4Prism` (exact cycle onset frame), `S_TimeSlice` vs `ADBE Fill` blinks, `S_BlurMoCurves`.

2. **Audit loop periodicity & extract 60-frame contact sheets from the reference `.mp4`:**
   ```powershell
   pnpm run analyze:ref -- --input references/<ref>.mp4 --out-dir out/ref-analysis/<slug>
   ```
   First check macro structure for **loop periodicity** (`#loopvember` or multi-cycle TikTok uploads where an intro skit precedes a `6-8s` core loop repeated 2-4x, plus any **frame-within-frame match-cut** where a Polaroid/phone/panel image matches the incoming full-screen shot). Isolate one canonical loop cycle with `--window start:end` and review `frames_NNNN_MMMM.png` in order.

3. **Record numbers, not adjectives:**
   - **Cuts & pacing:** exact frame number of every real scene cut, shot length in frames during
     build-up vs drop, and whether cuts accelerate toward cycle boundaries.
   - **Velocity / speed ramp:** frames where motion accelerates rapidly vs holds in slow-mo.
   - **Transitions:** exact type (`hard-cut`, `whip-left/right/up`, `zoom-in/out`, `flash`,
     `crossfade`, `bloom-swell`) and duration in frames from onset to full settle.
   - **Camera & impact:** shake peak displacement (approx px at 1080 width), decay frames,
     `impact-frame` count (1-2 frames) and variant (`bw-high-contrast` vs `invert`), `time-slice`
     orientation & frame lag, `time-warp-rgb` frame offset & onset frame, `flicker` intensity.
   - **Color & framing:** shadow crush depth, pre-glow sharpen crispness, Deep Glow radius,
     letterbox bar ratio, vignette strength, focal crop position of subjects (`focalX`, `focalY`).
   - **Text overlays:** role (`title`, `punch`, `quote`, `caption`, `jp-accent`), exact start/end
     frames, screen position (`x`, `y`), entrance/exit frames, font scale (or confirm `0` text).

4. **Distrust noisy metrics:**
   Fast whip transitions, camera shake, flicker, and flashes trigger false spikes in automated
   `cutEvents`. Verify cut counts against `analyze:aep` layer timings and eye inspection on 60-frame
   contact sheets.

5. **Translate to `edits/<slug>/edit.json`:**
   Use [references/ae-fx-and-cc.md](../anime-edit-maker/references/ae-fx-and-cc.md) to map every
   decoded AE plugin and measured frame span into `edits/<slug>/edit.json` (or a deterministic
   `edits/<slug>/build.mjs`), then run `prep:clips` and `lint:edit`.
