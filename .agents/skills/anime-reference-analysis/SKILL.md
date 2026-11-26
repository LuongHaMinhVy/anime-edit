---
name: anime-reference-analysis
description: >-
  Use when studying or replicating the pacing, cuts, velocity curves, camera shake, flashes,
  transitions, or text accents of a reference TikTok anime edit: extracting 60-frame contact sheets
  with `analyze:ref`, reading frame-by-frame motion numbers, and translating them into an
  `edit.json` spec.
---

# Anime Reference Analysis

Never guess an anime edit's rhythm from a few random screenshots or raw cut-event counts alone.
Extract consecutive 60-frame sheets and measure cuts, holds, transitions, and impacts with numbers.

## Workflow

1. **Extract 60-frame contact sheets:**
   ```powershell
   pnpm run analyze:ref -- --input assets/references/<ref>.mp4 --out-dir out/ref-analysis/<slug>
   ```
   Review `frames_NNNN_MMMM.png` in order. Re-run with `--window start:end` to inspect tight drop
   sequences at full clarity.

2. **Record numbers, not adjectives:**
   - **Cuts & pacing:** exact frame number of every real scene cut, shot length in frames during
     build-up vs drop, and whether cuts land on the kick, snare, or 1-2 frames early.
   - **Velocity / speed ramp:** frames where motion accelerates rapidly vs holds in slow-mo.
   - **Transitions:** exact type (`hard-cut`, `whip-left/right/up`, `zoom-in/out`, `flash`,
     `crossfade`) and duration in frames from onset to full settle.
   - **Camera & impact:** shake peak displacement (approx px at 1080 width), decay frames,
     `impact-frame` count (1-3 frames) and variant (`bw-high-contrast` vs `invert`), flash decay
     frames, RGB split duration.
   - **Color & framing:** letterbox bar ratio, grain/vignette strength, focal crop position of
     character faces (`focalX`, `focalY`).
   - **Text overlays:** role (`title`, `punch`, `quote`, `caption`, `jp-accent`), exact start/end
     frames, screen position (`x`, `y`), entrance/exit frames, font scale.

3. **Distrust noisy metrics:**
   Fast whip transitions, camera shake, and flashes trigger false spikes in automated `cutEvents`.
   Count actual shot cuts by eye on the contact sheets.

4. **Translate to `edits/<slug>/edit.json`:**
   Use measured frame spans, transition types, shake decay, and impact counts to pick the closest
   style pack (`velocity-flow`, `hard-beat-impact`, `cinematic-typo`) and tune `edit.json` directly
   before running `prep:clips` and `lint:edit`.
