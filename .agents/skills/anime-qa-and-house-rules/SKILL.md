---
name: anime-qa-and-house-rules
description: >-
  Use before reporting any anime edit render as complete, and whenever black edges appear during
  shake/whip/time-slice transitions, faces get cropped off in 9:16 or 1:1, wrong characters appear,
  clips freeze at the tail, cuts drift off beat, CC shadows turn muddy, flashes strobe too
  aggressively, or text collides with TikTok UI. Holds anime-edit house rules, battle-tested
  pitfalls, the independent critic loop, and the mandatory Visual QA verification loop.
---

# Anime Edit QA and House Rules

## Reference docs

- Real project failure modes & fixes: [references/pitfalls.md](./references/pitfalls.md)
- Independent Critic Loop (builder != judge) & prompt templates: [references/critic-loop.md](./references/critic-loop.md)

## House rules

1. **Zero black borders on motion.** Any shot with `camera.shake`, non-zero `rotateDeg`, `time-slice`,
   or an incoming/outgoing `whip-*` transition must keep `framing.scale >= 1.15` (and satisfy
   `computeMinSafeScale`). Verify all 4 corners on `transitions.png`.
2. **Keep target character faces framed and verified.** Anime footage is usually 16:9; never blindly
   leave `focalPoint` centered when a face sits off-center, and verify character identity visually on
   contact sheets. Adjust `focalX` / `focalY` (and `cropBottomPct` if hardcoded subtitles appear at
   the bottom).
3. **No boring loops of static talking headshots.** Mix macro details (hands, instruments, eyes),
   medium action, and wide/atmospheric shots, and evolve scenes across acts unless a strict visual
   loop was explicitly requested.
4. **Glossy anime CC without muddy darks.** Apply Unsharp Mask (`sharpen`) before Deep Glow and
   `shadowCrush` S-curve gamma so lineart stays crisp and shadows remain deep ink. Avoid opaque color
   washes that cloud dark regions.
5. **Clean temporal FX.** Use `time-warp-rgb` for motion-driven RGB trails (keeping still backgrounds
   sharp), keep `flicker` amplitude subtle (`<= 0.08`), and ensure `time-slice` bands stay
   overscan-safe.
6. **No accidental frozen tail frames.** Baked clips must cover the full shot duration plus any
   outgoing transition overlap (`prep:clips` and `lint:edit` enforce this). Only freeze a frame
   deliberately with `holdLastFrame: true`.
7. **Cuts and SFX lock to the beat (or decoded `.aep` cadence).** In `velocity-flow` and
   `hard-beat-impact`, main cuts stay within `+-2` frames (at 30fps, scaled by FPS) of the target
   beat/kick unless faithfully matching an `.aep` reference cut map (disclose warnings explicitly).
8. **Visual strobe safety.** Never trigger more than 3 `flash` / `impact-frame` events in any
   rolling 1-second window.
9. **Readable text without ugly outlines.** Keep all `textTrack` items inside TikTok `9:16` safe
   area (left 6%, right 85%, top 10%, bottom 78% — standard 6-8% margins on other ratios). Never
   add hard text outlines/strokes; use soft local scrims or letterbox bars.
10. **Clean audio ceiling.** Mixed music + SFX true peak must stay `<= -1.0 dBFS` with zero audio
    dropouts.

## Verification loop

Run after every meaningful change; never claim success from a build log alone.

1. **Typecheck, tests, and lint (0 errors):**
   ```powershell
   pnpm run typecheck
   pnpm run lint:edit -- --edit edits/<slug>/edit.resolved.json --beats edits/<slug>/beats.json
   ```
2. **Fast spot-check stills before full MP4 render:**
   Render 3-4 representative frames (one per act / FX transition / temporal RGB / time-slice) via
   `pnpm exec remotion still` and inspect them visually before launching a full MP4 render.
3. **Generate overview, transition, and reference-comparison sheets, then inspect every PNG:**
   ```powershell
   node scripts/qa/contact-sheet.mjs out/<slug>.mp4 out/qa/<slug>-overview.png --every 0.5 --cols 6 --rows 7 --width 240
   node scripts/qa/transition-sheet.mjs edits/<slug>/edit.resolved.json out/<slug>.mp4 out/qa/<slug>-transitions.png --radius 2 --width 220
   node scripts/qa/compare-frames.mjs references/<ref>.mp4 out/<slug>.mp4 out/qa/<slug>-vs-ref.png 15 45 64 98 225 320 440 529
   ```
   Open and inspect every cell:
   - Zero black borders at shake/whip/time-slice peaks.
   - Faces clearly framed, correct character, no stray chibis or bottom subtitles leaking in.
   - Crisp lineart, deep shadows, clean Deep Glow, temporal RGB trailing motion cleanly.
   - Kinetic text (if used) stays readable and clear of TikTok right/bottom UI zones.
4. **Run numeric diagnostics (supporting evidence, never a substitute for viewing frames):**
   ```powershell
   node scripts/qa/frozen-time.mjs out/<slug>.mp4
   node scripts/qa/loudness.mjs out/<slug>.mp4
   node scripts/qa/motion-profile.mjs OUT out/<slug>.mp4 30 30
   ```
   Confirm `True Peak <= -1.0 dBFS`, no unexpected frozen tail stretches, and expected frame count +
   audio stream via `ffprobe`.
5. **Run Independent Critic Loop** ([references/critic-loop.md](./references/critic-loop.md)) on major
   deliverables before declaring `SHIP`.
6. **Honest reporting:** List exact files checked, scripts run, metrics observed, what was NOT
   checked (e.g., live playback in a media player), and any remaining gaps against a reference.
