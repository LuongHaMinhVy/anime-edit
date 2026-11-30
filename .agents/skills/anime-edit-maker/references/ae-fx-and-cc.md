# After Effects FX and Anime CC Translation Guide

Derived from reverse-engineering real After Effects anime edit projects (`references/1.aep` via `pnpm run analyze:aep`) and mapped directly onto the Remotion engine.

## 1. AE Plugin to Remotion Engine Mapping

| After Effects Plugin / Layer | Role in AE Edit | Remotion Equivalent | Notes / Trade-offs |
| --- | --- | --- | --- |
| `ADBE Sharpen` + `ADBE Unsharp Mask2` | Crisp anime lineart before glow | `gradeOverride.sharpen` (`0.35-0.65`) + `unsharpRadius` (`1.0-1.5`) | True SVG arithmetic Unsharp Mask in `AnimeCCFilter.tsx` (`orig + k*(orig - blur)`). |
| `MB LookSuite3` (Curves/Exposure/Glow) + `S_Glow` + `ADBE CurvesCustom` + `ADBE Lumetri` | Glossy ink blacks + selective highlight bloom + rich color | `shadowCrush` (`0.45-0.62`), `blackCrushOffset` (`0.08-0.12`), `glow` (`0.45-0.68`), `glowThreshold` (`0.72-0.78`), `glowRadius` (`13-16`), `contrast`, `saturation`, `vignette` | High-threshold (`>= 0.72`) 2-stage Deep Glow + black-point anchor keeps darks `#050508` and prevents pastel anime from turning milky. |
| `ADBE SelectiveColor` / split-tone | Push neon pink/violet highlights & cool darks | `tintColor` (`soft-light`, opacity `0.06-0.12`) + `highlightTintColor` (`soft-light`, opacity `0.03-0.06`) + `shadowTintColor` (`multiply`) | Never use `screen` tint overlays over the whole frame (they lift pure blacks into lavender haze). |
| `S_TimeWarpRGB` + `BCC4Prism` | Temporal R/G/B frame offset + subtle edge prism | `fxTrack` type `"time-warp-rgb"` (`redOffset`, `blueOffset`, `prismPx`, `prismYPx`, `mode`) | Renders R at `frame + redOffset`, G at `frame`, B at `frame + blueOffset` via lossless `screen` channel sum. Static pixels stay crisp; motion and cuts emit rainbow RGB trails. |
| `S_Flicker` + `S_Vignette` | Organic continuous micro-exposure pulse + edge frame | `fxTrack` type `"flicker"` (`amplitude: 0.05-0.08`, `frequency: 1.0`) + `grade.vignette` | Bounded deterministically within safe exposure limits; never triggers harsh strobe flashes. |
| `S_TimeSlice` | Split-screen bands shifted in time | `fxTrack` type `"time-slice"` (`orientation`, `slices`, `frameOffset`, `spatialShiftPx`, `phase`, `tintColor`, `tintOpacity`) | Displaced alternating bands sample `frame + frameOffset` with `scale(1.045)` overscan guard so zero black edges appear. |
| `ADBE Fill` (1-2f black/purple blink) | Crisp 1-2 frame shutter blink between cuts | `fxTrack` type `"shutter-wipe"` (`mode: "full"|"top"|"bottom"|"left"|"right"`, `color`, `coverage`) | Combine with `"time-slice"` for authentic Cycle 1 (`#000000`) and Cycle 3 (`#1C0830`) texture. |
| `S_BlurMoCurves` + `BCC_DIRECTIONALBLUR` | Elastic directional whip-blur & zoom curves | `BeatCameraRig` (`whip-left`, `whip-right`, `whip-up`, `zoom-in`, `zoom-out`, `punchOnStart`, `nextTransition` pre-cut `expoIn` tail -> opaque `expoOut`/`whipSnap` snap-in) + SVG `feGaussianBlur stdDeviation="X Y"` | Never fade opacity on `whip-*` or `zoom-*`; accelerate outgoing tail into a crisp opaque cut for genuine AE flow. |
| `ADBE Tile` (Mirror Edges) | Eliminate black corners on heavy zoom/whip/rotate | `FocalCrop` unclipped aspect cover + `computeMinSafeScale` + `BeatCameraRig` whip overscan scale | Enforced by `lint:edit` (`INSUFFICIENT_OVERSCAN_SCALE`). |
| `ADBE Tint` (monochrome shot) | Glowing B&W dramatic contrast beat | `gradeOverride.grayscale: 1`, `contrast: 1.85`, `glow: 0.85-0.95` | Pair with `"bloom-swell"` (`mode: "bell"`) on transition into B&W. |
| `S_DissolveShake` | Beat-synced damped camera shake | `shot.camera.shake` (`intensity`, `decayFrames`, `axis`) | Deterministic seeded shake scaled by viewport width. |
| `35mm Film-Roll / Slide Border` (from `ref2`) | Glowing white vertical film border sliding across cuts | `transitionIn.type: "film-strip"` in `BeatCameraRig` | Opaque horizontal directional blur + sweeping luminous white 35mm sprocket divider bar. |
| `Camera Lens Blur` rack-focus (from `ref2`) | Soft defocus + bloom snapping sharply into focus | `transitionIn.type: "focus-rack"` in `BeatCameraRig` | `blur(16px) -> 0` + subtle `brightness(1.20 -> 1.0)` highlight settle. |
| `Half-Screen Staggered Wipe` (from `ref2`) | 2-stage split dark/light curtain reveal | `fxTrack` type `"split-curtain"` (`color`, `orientation`, `opacity`) | Staggers right/left (or bottom/top) halves for smooth aesthetic beat reveals. |
| `Off-Beat Desat Blink` (from `ref2`) | 1-2f cool silver-monochrome flash on snares | `fxTrack` type `"desat-pulse"` (`amount`, `tint`) | Non-strobe `backdropFilter: grayscale(...)` blink; preserves sharp eyes without harsh white flash. |
| `Rotational Spin-Blur` (from `ref3`) | 360-degree whip spin between palettes/scenes | `transitionIn.type: "spin-cw"` / `"spin-ccw"` in `BeatCameraRig` | Pre-cut `expoIn` wind-up -> post-cut `whipSnap` settle with `1.44x` overscan guard against black corners. |
| `Deep Glow 2` (4-octave inverse-square bloom) | Silky non-banding optical highlight glow | `gradeOverride.glowQuality: "deep2"` + `glow` (`0.45-0.8`) + `glowThreshold` (`0.72-0.78`) | 4-octave SVG Gaussian cascade (`0.25r`, `0.55r`, `1.1r`, `2.1r`) screen-blended above threshold. |
| `Magic Bullet Looks` + `Colorista` | 8 cinematic Looks + White Balance (`temperature`, `tint`, `exposure`) + Pro-Mist `diffusion` + `pop` clarity | `gradeOverride.filmLook` (`"kodak-2383" \| "fuji-velvia" \| "cyber-teal-orange" \| "midnight-violet" \| "cinestill-800t" \| "bleach-bypass" \| "warm-anime-gold" \| "noir-silver"`), `temperature`, `tint`, `exposure`, `diffusion`, `pop` | Implemented in `MagicBulletConfig.ts` + `AnimeCCFilter.tsx` + `ColorGradeLayer.tsx`; keeps pure blacks anchored. |
| `Magic Bullet Film` | 35mm/16mm/8mm film stocks, RGB dye-cloud grain, grain size, and red-orange halation | `gradeOverride.filmStock` (`"35mm-kodak" \| "16mm-gritty" \| "8mm-vintage"`), `filmGrainSize`, `filmGrainColor`, `halation`, `halationRadius` | Animates grain deterministically per frame via SVG turbulence; zero stock grain overlay needed. |
| `Magic Bullet Denoiser` | Spatial-temporal video noise reduction & anime debanding | `shot.denoise`: `"none" \| "light" \| "medium" \| "strong" \| "anime-clean"` (baked via FFmpeg `hqdn3d` + `deband` in `prep:clips`) | Cached in shot hash automatically; `"anime-clean"` removes 8-bit sky banding without smearing lineart. |
| `Video Copilot Twitch` | Beat-synced chaotic slide + scale + blur + light + RGB jitter | `fxTrack` type `"twitch"` (`amount`, `slidePx`, `blurPx`, `lightAmount`, `rgbShiftPx`, `colorTint`, `decayFrames`, `mode`, `seed`) | Applies overscan-safe scale boost automatically in `AnimeEdit.tsx`; `lightAmount >= 0.5` is checked by `lint:edit` strobe limiter (`<= 3/sec`). |
| `Video Copilot Optical Flares` / `S_LensFlare` | Anamorphic horizontal streak + polygonal iris ghosts | `fxTrack` type `"lens-flare"` (`x`, `y`, `endX`, `endY`, `color`, `secondaryColor`, `intensity`, `streakScale`, `mode`) | Pure procedural screen-blend flare sweeping along optical axis; zero stock PNGs required. |
| `Red Giant Universe` (VHS / Retro / CRT / HUD) | Analog tracking bar, CRT scanlines, phosphor fringe, REC/TC HUD | `fxTrack` type `"vhs-retro"` (`intensity`, `hud`, `hudLabel`) | Deterministic per-frame tracking wobble and live timecode overlay. |
| `Trapcode Particular` (2D/2.5D particles) | Floating embers, dust, snow, sparks, anime radial speed lines | `fxTrack` type `"particles"` (`preset: "embers" \| "dust" \| "snow" \| "sparks" \| "speed-lines"`, `count`, `color`, `secondaryColor`, `speed`, `opacity`, `seed`) | Stateless per-frame particle solver so parallel Remotion render workers produce identical frames. |
| `Trapcode Shine` & `Starglow` | Sweeping volumetric god-rays and 4/6-point highlight star glints | `fxTrack` type `"light-rays"` (`mode: "shine" \| "starglow"`, `originX`, `originY`, `rays`, `count`, `color`, `secondaryColor`, `intensity`) | Screen-blended procedural SVG rays and animated chromatic glints. |
| `RE:Vision RSMB` (ReelSmart Motion Blur) | Velocity-coupled directional motion blur on fast camera moves | `shot.camera.motionBlurAmount` (`0..1`) + `BeatCameraRig` SVG directional blur | Approximates camera-move shutter blur; does not estimate per-pixel internal character motion vectors. |
| `Flow` (Easing Graph Presets) | Snappy Graph Editor velocity/ease curves | `applyEasing(t, name)` in `src/engine/timing.ts`: `flowFastIn`, `flowSnapOut`, `flowGraphS`, `flowElastic`, `flowOvershoot` | Pure-TS cubic-bezier curves shared across CLI generators and Remotion components. |
| `RIFE 4.6 (8x-10x)` + `Twixtor 45` | Ultra-smooth optical flow speed ramp | `retime.interpolation: "minterpolate"` (`velocity` or slow-mo `constant`) | Disclose v1 limit: FFmpeg `minterpolate` is 100% free but can soften fast action; `interpolation: "rife"` is reserved for a v2 local `rife-ncnn-vulkan` adapter. |
| `Video Copilot Element 3D` / `Mocha Pro` | Full GPU 3D models / planar object removal | Out of scope in 2D SVG/FFmpeg engine (use 2.5D camera scale/rotate or pre-rendered transparent WebM overlays via `overlay-video`) | Disclose trade-off plainly when user asks for custom 3D `.obj`/`.glb` scenes or planar wire removal. |

## 2. Recommended Anime CC Order of Operations

Always apply optical CC in this order (handled automatically by `AnimeCCSvgDefs` + `ColorGradeLayer`):

1. **Unsharp Mask (`sharpen`, `unsharpRadius`):** Crisp lineart edges BEFORE glow so halos bloom off sharp highlights instead of mushy edges.
2. **S-Curve Shadow Crush (`shadowCrush`):** Pull flat daylight anime mid-lows into deep glossy ink blacks.
3. **Optional Monochrome (`grayscale`):** Strip chroma cleanly before bloom on dramatic B&W inserts.
4. **Optical Deep Glow (`glow`, `glowRadius`):** Threshold bright regions only, Gaussian blur, and `screen`-blend back so dark shadows remain rich.
5. **Split-Tone + Vignette (`ColorGradeLayer`):** Subtle `soft-light` tint, light `screen` highlight wash, radial vignette.
6. **Master Temporal & Atmospheric FX (`FxStack` + Video Stack):** Continuous `flicker`, Act 3-4 `time-warp-rgb`, rhythmic `time-slice` / `shutter-wipe`, and `bloom-swell` transitions.

## 3. Escalating 4-Cycle Recipe (From `references/1.aep`)

- **Master layer (`f=0..activeEnd`):** `flicker` (`amplitude: 0.06`, `frequency: 1.0`).
- **Cycle 1 (Crisp + Dark Shutters/Slices):** `sharpen: 0.45`, `shadowCrush: 0.36`, `glow: 0.55`; black `#000000` `shutter-wipe` + `time-slice` accents.
- **Cycle 2 (Smooth Whip-Blur Flow):** `sharpen: 0.48`, `shadowCrush: 0.42`, `glow: 0.62`; replace shutters with `whip-left/right/up` directional blur and `bloom-swell` cross-dissolves.
- **Cycle 3 (Temporal RGB + Purple `#1C0830` TimeSlice):** Enable `time-warp-rgb` (`redOffset: 1`, `blueOffset: -1`, `prismPx: 1.6`); `sharpen: 0.52`, `shadowCrush: 0.48`, `glow: 0.68`; purple `#1C0830` `time-slice` + `shutter-wipe`.
- **Cycle 4 (Maximum Climax Overdrive):** Boost `time-warp-rgb` (`redOffset: 2`, `blueOffset: -2`, `prismPx: 2.6`); `sharpen: 0.55`, `shadowCrush: 0.52`, `glow: 0.74`; heavy directional whips -> 1-frame `impact-frame` -> clean hard cut to black outro.

## 4. 11-Cut Accelerating Cycle Cadence (`118f` @ 30fps)

Measured directly from `references/1.aep` (`3.933s` per cycle):

`16f -> 22f -> 7f -> 15f -> 15f -> 11f -> 10f -> 8f -> 6f -> 4f -> 4f` (`sum = 118f`)

The final 4-cut burst (`8f -> 6f -> 4f -> 4f`) creates the signature kinetic rush into each cycle downbeat. Use bold, high-contrast, immediately readable shots in slots 8-11.
