# Reference 2 Dissection: Soft Glaze 60fps Flow (`aab08cf1-e57e-4387-8c05-7033783316fc.mp4`)

Quantitative analysis derived from 15 consecutive 60-frame contact sheets (`out/ref-analysis/ref2/frames_0000_0059.png .. frames_0840_0867.png`) and `ffprobe` stream inspection.

## 1. Video Metadata & Macro Structure

- **Resolution / Aspect:** `1080x1080` (`1:1`)
- **FPS / Length:** `60fps`, `868` frames (`14.467s`)
- **Macro Acts:**
  - **Intro (`f=0..174`, `2.90s`):** Soft fade-in from black (`f=0..25`), long dreamy atmospheric establishing shot + diagonal reveal (`f=96..135`), zero frantic cuts.
  - **Cycle 1 (`f=174..485`, `311f` = `5.18s`):** Alternating wide/medium beach & portrait shots with staggered half-screen curtains, silver-mono beat blinks, glowing white 35mm film-strip slides, defocus rack-focus reveals, and soft double-exposure crossfades.
  - **Cycle 2 (`f=485..796`, `311f` = `5.18s`):** Exact rhythmic mirror of Cycle 1 at the same 60fps flow cadence.
  - **Outro (`f=796..868`, `72f` = `1.20s`):** Full white bloom hit at `f=796` decaying gracefully through cool slate-blue (`#8e98ad` -> `#243147`) to near-black (`#0b111e`).

## 2. Signature Transitions & FX Grammar (60fps -> 30fps Equivalent)

| Visual Technique | Measured Frame Spans (`ref2` @60fps) | Duration (@30fps eq.) | Remotion Engine Mapping |
| --- | --- | --- | --- |
| **Half-Screen Split Curtain** | `f=227..239` (dark `#05070c`), `f=383..393` (bright `#ffffff`), `f=538..550` (dark) | `5-6f` | `fxTrack` type `"split-curtain"` (`color`, `orientation: "vertical"`, `opacity`) |
| **Silver-Mono Desat Beat Blink** | `f=251..252`, `f=263..264`, `f=562..563`, `f=574..575` | `1-2f` | `fxTrack` type `"desat-pulse"` (`amount: 0.9`, `tint: "#c8d6e8"`) |
| **35mm Glowing White Film-Strip Slide** | `f=286..294`, `f=442..449`, `f=461..468`, `f=607..615`, `f=753..760`, `f=772..779` | `4-5f` | `transitionIn.type: "film-strip"` in `BeatCameraRig` |
| **Defocus-to-Crisp Focus Rack** | `f=270..277`, `f=426..432`, `f=581..588`, `f=737..743` | `3-4f` | `transitionIn.type: "focus-rack"` in `BeatCameraRig` |
| **Soft Double-Exposure Dissolve** | `f=246..261`, `f=405..425`, `f=556..571` | `8-10f` | `transitionIn.type: "crossfade"` (`durationFrames` 8-10 @30fps / 16-20 @60fps) |

## 3. Color Correction & Framing Rules

- **CC Profile:** Velvety rosy highlight bloom (`glow: 0.28`, `glowRadius: 14`, `glowThreshold: 0.72`, `highlightTintColor: "#ffd4e5"` via `soft-light`), rich dark hair anchor (`shadowCrush: 1.12`, `blackCrushOffset: 0.07`), low grain (`0.03`), zero harsh B&W strobe flashes.
- **Framing:** Breathing-room medium & full-body shots paired with selective expressive eye close-ups; zero auto-text overlays (tiny creator watermark only).
- **Reusable Style Pack:** `src/styles/soft-glaze-flow.ts` (`--style soft-glaze-flow --aspect 1:1 --fps 60`).
