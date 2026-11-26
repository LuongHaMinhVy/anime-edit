# Anime Edit Style Packs

All style packs live in `src/styles/` as pure data objects (`StylePackConfig`). Add a new style
by adding a theme object and registering it in `src/styles/index.ts` without forking `gen-edit.mjs`
or `AnimeEdit.tsx`.

| Style Pack ID | Default FPS | Shot Pacing (Build-up / Drop) | Retime Default | Transitions | Camera & FX | Text Role Focus |
| --- | ---: | --- | --- | --- | --- | --- |
| `velocity-flow` | 60 | `0.7-1.2s` / `0.4-0.8s` | Piecewise velocity curve (`1.6 -> 0.45 -> 0.5 -> 1.8`) | `whip-left/right/up`, `zoom-in`, `zoom-out` (6-8f @30fps) | Moderate zoom-punch, light shake, `vignette-pulse`, drop `flash` | Minimal (`title`, `jp-accent`, drop `punch`) |
| `hard-beat-impact` | 30 | `1.2-2.0s` / `0.2-0.5s` | Constant `1.0x` | `hard-cut`, `zoom-in` (4-5f), `flash` (4f) | Strong shake, `impact-frame` (1-2f B&W contrast), `rgb-split` on drop kicks | Bold `punch` words on drop hits |
| `cinematic-typo` | 24 | `1.5-3.0s` / `1.2-2.2s` | Constant `0.8x` (`minterpolate`) | `crossfade` (10f), `hard-cut`, slow `zoom-in` | Film grain, `letterbox`, deep vignette, no harsh flash | Heavy `quote`, `caption`, `title` (`blur-slide`, `hollow-echo`) |

## FPS & Aspect Normalization

- Every style pack specifies base frame durations at 30fps and converts them via
  `scaleFrames(framesAt30, meta.fps)` when generating `edit.json`.
- Switching `--fps 24 | 30 | 60` preserves physical timing across transitions, shake decay, and
  text entrances; re-run `prep:clips` so baked clips match the new CFR.
- Switching `--aspect 9:16 | 16:9 | 4:3 | 1:1` updates `meta.width` / `meta.height` and toggles
  TikTok UI safe-area margins automatically (asymmetric safe box on `9:16`, uniform 6-8% margins
  on `16:9`, `4:3`, and `1:1`).
