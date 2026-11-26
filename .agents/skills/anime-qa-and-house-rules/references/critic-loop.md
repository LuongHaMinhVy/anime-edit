# Independent Critic Loop and Quality Bar for Anime Edits

Adapted from the Gauntlet Loop pattern (builder != judge) for beat-synced anime edits. Run this before calling any full render final, or after fixing visual/pacing defects reported by the user.

## Core rules

1. **Builder does not grade its own work.** Spawn a fresh critic subagent (`invoke_subagent`) that has seen none of the implementation or debugging history.
2. **Give only artifacts, never your narrative.** Pass:
   - the rendered MP4 path and generated QA PNGs (`overview.png`, `transitions.png`, and `compare-frames` PNG if matching a reference);
   - the brief (style pack, target character/mood, aspect ratio, FPS, user feedback verbatim);
   - `edits/<slug>/edit.resolved.json` and reference `.mp4` / `.aep` summary (if any);
   - the previous critic report (only on verification rounds).
   Never explain what you think you fixed or rationalize compromises.
3. **Judge pixels and measurements, not intentions.** Critics inspect contact sheets, 1-frame transition windows, side-by-side reference comparisons, `frozen-time.mjs`, and `loudness.mjs`.
4. **Fix the biggest defect first.** Never average away a black whip border, wrong character, muddy shadow crush, or clipped face with good frames elsewhere.
5. **Verify every fix with a new critic.** Fixes often create regressions (zooming in to hide a side character can clip the chin or reduce whip overscan). The next critic marks each prior item `FIXED` / `PARTLY` / `STILL PRESENT` and hunts for regressions.
6. **Keep a concise round ledger:**

| Round | Artifact | Top critic findings | Changes made | Measured before -> after |
| --- | --- | --- | --- | --- |
| 1 | `out/<slug>-v1.mp4` | ... | ... | peak/frozen/visual defects |

## Measured quality bar

| Check | Target | Script |
| --- | --- | --- |
| Timeline lint | `0` errors (`INSUFFICIENT_OVERSCAN_SCALE`, `CLIP_TOO_SHORT`, `STROBE_RATE_EXCEEDED`, `TEXT_OUTSIDE_SAFE_AREA`, `TIMELINE_GAP`) | `pnpm run lint:edit -- --edit edits/<slug>/edit.resolved.json --beats edits/<slug>/beats.json` |
| Frozen stretches | Zero unintended frozen holds `> 0.6s` during active edit (deliberate black outro excluded) | `node scripts/qa/frozen-time.mjs out/<slug>.mp4` |
| Audio ceiling | Audio stream present; True Peak `<= -1.0 dBFS`; Integrated near `-14 LUFS`; no unintended dropouts | `node scripts/qa/loudness.mjs out/<slug>.mp4` |
| Visual framing & borders | Zero black corners during shake/whip/rotate; faces centered cleanly; zero leaked hardcoded subtitles or stray chibis | `node scripts/qa/contact-sheet.mjs` + `node scripts/qa/transition-sheet.mjs` |
| Reference parity (when matching a ref) | Cut cadence, FX escalation (shutters/time-slice -> whips -> temporal RGB), contrast/glow density match reference intent | `node scripts/qa/compare-frames.mjs <ref.mp4> <out.mp4> <out.png> <frames...>` |

## Checks critics commonly miss (include every time)

- **Mid-whip and peak-shake corners:** Inspect frames `cut-1`, `cut`, `cut+1`, `cut+2` for dark slivers at all 4 edges.
- **Clip variety and motion energy:** Flag consecutive static talking headshots or repeated shots across acts when variety was requested.
- **Temporal RGB (`time-warp-rgb`) sharpness:** Confirm static areas remain crisp while moving elements and cuts carry clean R/G/B trails (no permanent blurry halo on still frames).
- **TimeSlice seam integrity:** Confirm displaced `time-slice` bands do not expose black side margins.
- **Shadow density & highlight bloom:** Confirm blacks stay deep ink (not milky pink/grey fog) and lineart stays crisp (Unsharp Mask active before Deep Glow).
- **Frame 0 and final outro:** Confirm intro fade-in and ending cut/blackout are clean and intentional.

## Critic prompt templates

### Full-render anime edit critic

```text
You are an independent visual critic for an anime edit. You did NOT build this video; judge only rendered pixels and measured outputs.

Artifact: <path to MP4> (<duration>s, <width>x<height>, <fps>fps).
Brief / Style: <style pack, target character/anime, aspect, user goal>.
User feedback (verbatim, if any): <paste verbatim or "none">.
Reference video / AEP notes (if any): <path or "none">.

House rules to enforce:
1. Zero black borders or exposed corners during shake, rotation, whip-pans, or time-slice offsets.
2. Target character identity and framing are clean (no cropped faces, no leaked side characters/chibis, no hardcoded subtitles).
3. Strong shot-size variety and motion energy (no boring loop of static talking headshots).
4. Glossy anime CC: deep ink shadows, crisp lineart (not muddy/washed-out), controlled Deep Glow halos.
5. AE-parity FX read cleanly: subtle flicker, temporal RGB trails on motion/cuts (still pixels stay sharp), clean time-slice / shutter hits.
6. Zero accidental frozen tail frames during active edit; audio true peak <= -1.0 dBFS.
7. Text overlays (if any) stay inside safe area with zero hard strokes/outlines.

Method:
1. Inspect the provided overview contact sheet, transition sheet, and reference comparison sheet (or generate them with scripts/qa/* if you have command tools).
2. Check frozen-time.mjs and loudness.mjs metrics.

Report (under 600 words):
- Verdict: SHIP / ONE MORE PASS / REJECT.
- Measured numbers (frozen stretches, loudness/peak, lint errors).
- Defects ranked by severity, each with exact frame/timestamp and screen region.
- Top 3 to 5 highest-impact fixes.
Be blunt; no filler.
```

### Verification critic

```text
You are an independent verification critic for an anime edit. You did NOT build this video.

New artifact: <path to new MP4 and QA PNGs>.
Previous critic report: <pasted report>.

Method:
1. Inspect the updated overview, transition, and comparison PNGs at every timestamp flagged previously plus adjacent cuts.
2. Confirm frozen-time.mjs and loudness.mjs numbers.

Report (under 400 words):
1. For every item in the previous report: mark FIXED, PARTLY, or STILL PRESENT with exact frames.
2. List any NEW regressions (framing clips, black edges, muddy CC, frozen tails, audio issues).
3. End with SHIP or ONE MORE PASS (at most 3 remaining fixes).
```
