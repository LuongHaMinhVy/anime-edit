# Quantitative Reference Study Brief Template

Copy and fill in the bracketed fields when dissecting a reference TikTok anime edit (from `.mp4` 60-frame sheets and/or a decoded `.aep` report).

```text
You are dissecting how a reference anime edit MOVES and LOOKS so an engineer can faithfully rebuild its rhythm, FX escalation, and color pipeline in Remotion (`edit.json`). Work strictly from the rendered contact sheets and decoded `.aep` numbers — never guess from memory.

Inputs:
- 60-frame contact sheets: <out/ref-analysis/<slug>/frames_0000_0059.png ...>
- Video metrics: <out/ref-analysis/<slug>/metrics.json> (<WxH>, <fps> fps, <totalFrames> frames)
- Decoded AEP report (if available): <out/aep-analysis/<slug>.json> and <.md>

Measure and record with exact numbers (frames, seconds, px at 1080 width, hex colors):
1. Macro structure: intro span, repeating cycle length (frames/sec), number of cycles/acts, outro fade or black tail.
2. Exact cut cadence: frame number and duration of every real scene cut (ignore automated cutEvents spikes caused by whip-blur or shake). Flag accelerating bursts (e.g., 16f -> 22f -> ... -> 8f -> 6f -> 4f -> 4f).
3. Transitions: exact type per cut (`hard-cut`, `whip-left/right/up`, `zoom-in/out`, `crossfade`, `flash`, `bloom-swell`) and duration in frames from onset to settle.
4. Camera & Retime: zoom-in/out curve, roll degrees, shake peak px & decay frames, velocity ramp or slow-mo spans (`Twixtor` / `minterpolate`).
5. AE FX Layer Stack:
   - Master continuous FX (`S_Flicker`, `S_Vignette`, `S_DissolveShake`) and exact active frame ranges.
   - Chromatic FX (`S_TimeWarpRGB` temporal offset + `BCC4Prism` vs static `rgb-split`) and exact frame where it turns ON.
   - Spatial/temporal slices (`S_TimeSlice` orientation/bands/lag vs opaque `shutter-wipe` color & duration).
   - Impact frames (frame index, 1-2f count, B&W contrast vs invert).
6. Color Correction Stack: sharpening (`ADBE Sharpen`/`Unsharp Mask2`), shadow crush (`Curves`), highlight bloom (`S_Glow`/`MB LookSuite3`), monochrome B&W inserts, vignette strength, tint colors.
7. Framing & Typography: aspect ratio, focal composition of subjects, text roles/frames/positions (or confirm `0` text overlays).

Deliverable: write `docs/specs/ref-<slug>-analysis.md` containing:
(a) Macro & per-cycle cut table with exact frame spans,
(b) FX escalation matrix across acts/cycles,
(c) AE -> Remotion parameter mapping ready for `edits/<slug>/build.mjs` or `edit.json`.
```
