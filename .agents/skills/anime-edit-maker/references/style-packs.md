# Anime Edit Style Packs

All style packs live in `src/styles/` as pure data objects (`StylePackConfig`). Add a new style
by adding a theme object and registering it in `src/styles/index.ts` without forking `gen-edit.mjs`
or `AnimeEdit.tsx`.

| Style Pack ID | Default FPS | Shot Pacing (Build-up / Drop) | Retime Default | Transitions | Camera & FX | Text Role Focus |
| --- | ---: | --- | --- | --- | --- | --- |
| `velocity-flow` | 60 | `0.7-1.2s` / `0.4-0.8s` | Piecewise velocity curve (`1.6 -> 0.45 -> 0.5 -> 1.8`) | `whip-left/right/up`, `zoom-in`, `zoom-out` (6-8f @30fps) | Moderate zoom-punch, gentle `zoom`/`rotateDeg`, light shake, `bloom-swell` intro, `vignette-pulse`, drop `flash` | Minimal (`title`, `jp-accent`, drop `punch`) |
| `hard-beat-impact` | 30 | `1.2-2.0s` / `0.2-0.5s` | Constant `1.0x` | `hard-cut`, `zoom-in` (4-5f), `flash` (4f) | Strong shake, punchy `zoom`/`rotateDeg`, `impact-frame` (1-2f B&W contrast), `rgb-split` on drop kicks | Bold `punch` words on drop hits |
| `cinematic-typo` | 24 | `1.5-3.0s` / `1.2-2.2s` | Constant `0.8x` (`minterpolate`) | `crossfade` (10f), `hard-cut`, slow `zoom-in` | Slow zoom `[1.0, 1.05]`, film grain, `letterbox`, deep vignette, no harsh flash | Heavy `quote`, `caption`, `title` (`blur-slide`, `hollow-echo`) |
| `ae-flow-overdrive` | 30 | `0.45-0.75s` / `0.22-0.52s` (accelerating drop) | Piecewise velocity flow (`1.45 -> 0.62 -> 0.68 -> 1.55`) | `whip-left/right/up`, `zoom-in`, `zoom-out` (5f), `hard-cut` | Glossy AE CC (`sharpen: 0.58`, `blackCrushOffset: 0.08`, `glowThreshold: 0.75`), continuous `flicker`, `bloom-swell` intro, `time-slice` on drop cuts, late-drop `time-warp-rgb`, `vignette-pulse` | Pure visual by default (`noAutoText: true`); pass `--title` to opt in |
| `soft-glaze-flow` | 60 | `1.3-2.2s` / `0.48-0.95s` | Constant `0.85x` (`minterpolate`) | `film-strip` (5f), `focus-rack` (5f), `crossfade` (9f), `zoom-out` | Velvety rosy Deep Glow CC (`glow: 0.28`, `glowThreshold: 0.72`), `bloom-swell` intro, `split-curtain` staggered half-screen wipes, `desat-pulse` silver-mono off-beat blinks, zero harsh strobes | Pure visual by default (`noAutoText: true`); pass `--title` to opt in |
| `pop-spin-bounce` | 30 | `0.7-1.25s` / `0.35-0.72s` | Constant `1.0x` | `spin-cw` (8f), `spin-ccw` (8f), `zoom-in` (5f), `zoom-out` (5f), `flash` (4f) | Vibrant crisp saturation CC (`saturation: 1.24`), playful tilt `rotateDeg` (`[-4.5, 4.5]`), beat-bounce zoom, `bloom-swell` intro, drop `flash`, `vignette-pulse` | Punchy comic `punch` & `title` (`pop-beat` / `cut`) |

## Non-Milky Optical CC Defaults

All 6 style packs ship with optical Unsharp Mask (`sharpen`, `unsharpRadius`), deep-ink shadow
anchoring (`shadowCrush`, `blackCrushOffset`), and high-threshold Deep Glow (`glowThreshold >= 0.72`)
so pastel anime footage never washes out into milky haze.

## Shot-Size & Mood-Aware Auto-Selection

`index:clips` and `detect:scenes` automatically populate `mood` (`"dark"` when `brightness < 0.42`,
else `"bright"`) in `clips.catalog.json`. You may optionally tag `shotSize`
(`"wide" | "medium" | "closeup" | "detail"`) per clip in `clips.catalog.json`. `gen:edit` uses
these tags to:

- Never place two `"closeup"` clips back-to-back when wider/medium clips exist.
- Alternate shot size and bright/dark mood while spreading usage evenly across the whole pack.
- Keep breathing-room overscan (`scale` typically `1.15-1.28` derived from exact shake/rotate/whip/spin
  bounds) so `16:9 -> 1:1/4:5/9:16` crops never turn into suffocating mugshots.

## FPS, Aspect & Text Flags

- Every style pack specifies base frame durations at 30fps and converts them via
  `scaleFrames(framesAt30, meta.fps)` when generating `edit.json`.
- Switching `--fps 24 | 30 | 60` preserves physical timing across transitions, shake decay, and
  text entrances; re-run `prep:clips` so baked clips match the new CFR.
- Supported aspects: `9:16` (`1080x1920`, `AnimeEditVertical`), `3:4` (`1080x1440`, `AnimeEditTallPortrait`),
  `4:5` (`1080x1350`, `AnimeEditPortrait`), `1:1` (`1080x1080`, `AnimeEditSquare`), `4:3` (`1440x1080`,
  `AnimeEditClassic`), and `16:9` (`1920x1080`, `AnimeEditWide`).
- Pass `--no-text` to `gen:edit` on any style pack to generate a pure visual anime edit with an
  empty `textTrack`.
