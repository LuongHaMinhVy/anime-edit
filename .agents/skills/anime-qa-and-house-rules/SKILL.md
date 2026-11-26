---
name: anime-qa-and-house-rules
description: >-
  Use before reporting any anime edit render as complete, and whenever black edges appear during
  shake/whip transitions, faces get cropped off in 9:16, clips freeze at the tail, cuts drift off
  beat, flashes strobe too aggressively, or text collides with TikTok UI. Holds anime-edit house
  rules and the mandatory Visual QA verification loop.
---

# Anime Edit QA and House Rules

## House rules

1. **Zero black borders on motion.** Any shot with `camera.shake`, non-zero `rotateDeg`, or an
   incoming/outgoing `whip-*` transition must keep `framing.scale >= 1.15` (and satisfy
   `computeMinSafeScale`). Verify corners on `transitions.png`.
2. **Keep character faces framed in 9:16.** Anime footage is usually 16:9; never blindly leave
   `focalPoint` centered when a face sits off-center. Inspect `out/catalog/<slug>.png` and adjust
   `focalX` / `focalY` (and `cropBottomPct` if hardcoded subtitles appear at the bottom).
3. **No accidental frozen tail frames.** Baked clips must cover the full shot duration plus any
   outgoing transition overlap (`prep:clips` and `lint:edit` enforce this). Only freeze a frame
   deliberately with `holdLastFrame: true`.
4. **Cuts and SFX lock to the beat.** In `velocity-flow` and `hard-beat-impact`, main cuts stay
   within `+-2` frames (at 30fps, scaled by FPS) of the target beat/kick.
5. **Visual strobe safety.** Never trigger more than 3 `flash` / `impact-frame` events in any
   rolling 1-second window.
6. **Readable text without ugly outlines.** Keep all `textTrack` items inside TikTok `9:16` safe
   area (left 6%, right 85%, top 10%, bottom 78% — standard 6-8% margins on other ratios). Never
   add hard text outlines/strokes; use soft local scrims or letterbox bars.
7. **Clean audio ceiling.** Mixed music + SFX true peak must stay `<= -1.0 dBFS` with zero audio
   dropouts.

## Verification loop

Run after every meaningful change; never claim success from a build log alone.

1. **Typecheck and lint (0 errors):**
   ```powershell
   pnpm run typecheck
   pnpm run lint:edit -- --edit edits/<slug>/edit.resolved.json --beats edits/<slug>/beats.json
   ```
2. **Generate overview and 1-frame transition sheets, then inspect both PNGs:**
   ```powershell
   node scripts/qa/contact-sheet.mjs out/<slug>.mp4 out/qa/<slug>-overview.png --every 0.5 --cols 6 --rows 5 --width 270
   node scripts/qa/transition-sheet.mjs edits/<slug>/edit.resolved.json out/<slug>.mp4 out/qa/<slug>-transitions.png --radius 2 --width 220
   ```
   Open both PNGs and inspect every cell:
   - Zero black borders at shake/whip peaks.
   - Faces clearly framed, no bottom hardcoded subtitles leaking in.
   - Impact frames and flashes land cleanly on cuts without muddying adjacent shots.
   - Kinetic text stays readable and clear of TikTok right/bottom UI zones.
3. **Run numeric diagnostics (supporting evidence, never a substitute for viewing frames):**
   ```powershell
   node scripts/qa/frozen-time.mjs out/<slug>.mp4
   node scripts/qa/loudness.mjs out/<slug>.mp4
   node scripts/qa/motion-profile.mjs OUT out/<slug>.mp4 30 30
   ```
   Confirm `True Peak <= -1.0 dBFS`, no unexpected frozen tail stretches, and expected frame count +
   audio stream via `ffprobe`.
4. **Honest reporting:** List exact files checked, scripts run, metrics observed, what was NOT
   checked (e.g., live playback in a media player), and any remaining gaps against a reference.
