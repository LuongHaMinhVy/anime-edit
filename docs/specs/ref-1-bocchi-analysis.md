# Reference Analysis & Curation Spec: Recreating `references/1.mp4` with Bocchi the Rock S1E11

- **Reference video:** `references/1.mp4` (`1080x1080` 1:1, `30fps`, `589 frames` / `19.63s`, active visuals `f=0..529`, black outro `f=530..588`)
- **Reference audio:** `references/1.mp3` (`19.67s`, `590 frames` @ 30fps, 51 onset beats detected in `edits/bocchi-ref1/beats.json`)
- **Footage source:** 29 files in `assets/1/Bocchi the Rock! - S1E11 (1..35).mp4` (`1920x1080`, `23.976fps`, `9s-36s` each; numbers 4-9 absent)
- **Other reference noted:** `references/aab08cf1-e57e-4387-8c05-7033783316fc.mp4` (`1080x1080`, `60fps`, `14.5s`) is a separate 3D character edit and not used for `1.mp4`.

---

## 1. Numeric Motion Spec of `references/1.mp4` (Measured from all 10 60-frame sheets)

- **Typography:** `0` text overlays. Pure visual flow + rhythm-loop edit.
- **Macro structure:** `1` Intro (`60f`) + **`4` consecutive loops of the same 9-shot choreography** (`~118f` / `3.93s` per cycle) with **escalating visual FX across cycles**, ending in a 1-frame symmetric hit at `f=529` and hard cut to black `f=530..588`.

### 1.1 Intro (`f=0..59`, 60 frames)
| Segment | Frames | Duration | Motion & FX measured |
| --- | --- | ---: | --- |
| `Intro-1` | `0..29` | 30f | Fade-in from black (`f=0..9`), wide spotlight stage shot; intense white bloom/overexposure swell (`f=14..29`) dissolving into `Intro-2`. |
| `Intro-2` | `30..59` | 30f | Full-body energetic stage dance (`f=31..55`), exiting via 4-5f horizontal motion-blur whip (`f=56..59`) into Cycle 1. |

### 1.2 The 9-Shot Repeating Choreography (`~118f` per cycle)
| Slot | Visual Role in `1.mp4` | Cycle 1 (`f=60..177`) | Cycle 2 (`f=178..296`) | Cycle 3 (`f=297..415`) | Cycle 4 (`f=416..529`) | Nominal Length |
| --- | --- | --- | --- | --- | --- | ---: |
| **A** | Bright hero wink + hand toward camera | `60..71` | `178..189` | `297..307` | `416..426` | 11-12f |
| **B** | Dark moody eerie front portrait (high tonal contrast) | `75..94` | `192..212` | `311..330` | `430..448` | 19-20f |
| **C** | Glowing monochrome B&W dramatic pose (bloom morph from B) | `95..102` | `213..220` | `331..338` | `449..456` | 8f |
| **D** | Vibrant colorful stage/action shot | `104..117` | `222..236` | `340..353` | `458..471` | 14f |
| **E** | Radiant hero close-up reaching/smiling | `119..131` | `238..250` | `355..367` | `473..485` | 13f |
| **F** | Warm pink close-up smile | `135..144` | `253..262` | `371..380` | `489..497` | 9-10f |
| **G** | Energetic bright open-mouth smile + pink bloom | `146..153` | `264..271` | `382..389` | `499..506` | 8f |
| **H** | Cute medium pose + mid-shot punch cut | `155..166` | `273..284` | `391..402` | `508..519` | 11-12f |
| **I** | Cool/swaggy pose (hat + sunglasses) | `169..176` | `286..294` | `405..412` | `521..529` | 8-9f |

### 1.3 Escalating FX Across the 4 Cycles
1. **Cycle 1 (`f=60..177`) — Crisp Color + Black Shutter Wipes:**
   - Full-black double blink (`f=72` black, `f=73` blurred peek, `f=74` black) between A and B.
   - Half-frame black split-shutter wipes (1-2f): horizontal top/bottom split (`f=102..103`, `161..162`, `171..172`) and vertical left/right split (`f=132..133`, `167..168`, `175..176`).
   - 2-3f directional blur settle on incoming shots + white/pink bloom flash at `f=95..98` and `f=145`.
2. **Cycle 2 (`f=178..296`) — Pure Smooth Whip-Blur Flow (No Shutters):**
   - Replaces all hard black shutters with 4-6f horizontal directional blur-swipes and bloom cross-dissolves (`f=181..185`, `213..215`, `220..223`, `236..239`, `250..253`, `260..263`, `271..273`, `279..281`, `285..287`, `291..294`).
   - Ramps RGB chromatic separation on the last transition (`f=293..299`) to announce Cycle 3.
3. **Cycle 3 (`f=297..415`) — Persistent RGB Chromatic Split + Deep-Purple (`#1C0830`) Shutter Wipes:**
   - Persistent red/cyan/green channel offset across every shot + boosted saturation/bloom.
   - Returns to split-shutter wipes tinted deep purple `#1C0830` (`f=308..310`, `338..339`, `368..369`, `398..399`, `403..404`, `407..408`, `412`).
4. **Cycle 4 (`f=416..529`) — Maximum RGB Chroma + Smooth Glitch Whip Finale:**
   - Removes shutters again; combines full-cycle RGB chromatic split with heavy RGB-smeared horizontal whip transitions (`f=426..431`, `448..451`, `456..460`, `471..476`, `485..490`, `497..500`, `507..509`, `515..517`, `521..523`, `525..527`).
   - 1-frame symmetric blur/mirror hit at `f=529`, then hard cut to black `f=530..588`.

---

## 2. Curated Footage Map from `assets/1/` (Bocchi the Rock! S1E11)

### 2.1 Rejected Clips / Segments (Excluded)
- Comedy gag / distortion / text-cluttered shots that clash with `1.mp4`'s sleek idol-edit vibe:
  - `clip_007` (buff men gag), `clip_008` (distorted Bocchi face), `clip_006` (~11s drooling gag), `clip_010` (~14-19s Japanese overlay text / phone UI), `clip_017` (chibi flat gag), `clip_020` (~15.9s 3D Blender cube gag), `clip_025` (~16.5s meme), `clip_013` (~9.6s omurice closeup), low-energy crowd establishing frames in `clip_001`/`clip_003` opening.

### 2.2 Selected 11 Solo-Bocchi Hero Shots (Final Rendered 1-to-1 Role Mapping)
All source files are `1920x1080` (`23.976fps`); `focalPoint` and `scale` are tuned per shot so **100% of active shots feature solo Bocchi (pink hair)** with side characters/chibis cropped cleanly in `1:1` (`1080x1080`).

| Slot | Clip ID & File | Exact Window (`inSec..outSec`) | Framing (`focalX, focalY, scale`) | Visual Role |
| --- | --- | --- | --- | --- |
| **Intro-1** | `clip_022` (`S1E11 (29).mp4`) | `4.20..5.80s` | `0.50, 0.45, 1.20` | Wide festival auditorium stage establishing shot + white bloom swell. |
| **Intro-2** | `clip_011` (`S1E11 (19).mp4`) | `3.20..5.05s` | `0.50, 0.24, 1.24` | Energetic Bocchi playing black electric guitar against bright sky. |
| **Shot A** | `clip_027` (`S1E11 (33).mp4`) | `25.40..27.00s` | `0.44, 0.45, 1.24` | Sparkling-eye stage close-up of Bocchi. |
| **Shot B** | `clip_002` (`S1E11 (10).mp4`) | `14.50..15.90s` | `0.80, 0.42, 1.58` | Dark crimson-lit maid Bocchi (high dark contrast vs Shot A). |
| **Shot C** | `clip_020` (`S1E11 (27).mp4`) | `11.88..12.30s` | `0.58, 0.44, 1.30` | Glowing backlit maid Bocchi (`0.55x minterpolate` + full B&W `grayscale: 1`). |
| **Shot D** | `clip_011` (`S1E11 (19).mp4`) | `3.90..5.50s` | `0.50, 0.36, 1.26` | High-energy guitar performance on bright sky. |
| **Shot E** | `clip_003` (`S1E11 (11).mp4`) | `11.15..12.60s` | `0.43, 0.46, 1.42` | Clean solo close-up of Bocchi opening bright cyan/yellow eyes. |
| **Shot F** | `clip_020` (`S1E11 (27).mp4`) | `10.40..11.65s` | `0.60, 0.44, 1.30` | Bright window-lit solo maid Bocchi portrait. |
| **Shot G** | `clip_009` (`S1E11 (17).mp4`) | `4.20..5.50s` | `0.50, 0.26, 1.46` | Maid Bocchi on golden-pink sparkle backdrop (side chibis cropped out). |
| **Shot H** | `clip_009` (`S1E11 (17).mp4`) | `6.40..8.00s` | `0.50, 0.34, 1.48` | Smiling maid Bocchi on pure golden-pink sparkle backdrop. |
| **Shot I** | `clip_029` (`S1E11 (35).mp4`) | `7.30..8.65s` | `0.54, 0.44, 1.24` | Clean centered solo Bocchi portrait closing each cycle. |

---

## 3. Engine Upgrades Implemented (Including Direct `references/1.aep` Decode)

Decoding `references/1.aep` via `pnpm run analyze:aep -- --input references/1.aep` revealed the exact 2-stage AE pipeline (`raw love potions_prob3` 5-layer CC comp + `love potions` 381-layer master comp) and the true **11-cut accelerating cycle cadence** (`118f` per cycle starting at `f=57`, `175`, `293`, `411`):

`16f -> 22f -> 7f -> 15f -> 15f -> 11f -> 10f -> 8f -> 6f -> 4f -> 4f` (`sum = 118f`).

Implemented in the Remotion engine:

1. **True `S_TimeWarpRGB` + `BCC4Prism` (`time-warp-rgb`)**: renders R at `frame + redOffset`, G at `frame`, B at `frame + blueOffset` via lossless `screen` channel sum so static pixels remain razor-sharp while movement, whips, and cuts emit RGB trails (activates at `f=293 = 9.77s`, matching `1.aep` `L162` & `L17`).
2. **Continuous `S_Flicker` (`flicker`)**: deterministic bounded micro-exposure pulse across `f=0..529` (`L2`).
3. **True SVG Arithmetic Unsharp Mask (`sharpen`, `unsharpRadius`) + S-curve Shadow Crush + Optical Deep Glow** (`AnimeCCFilter.tsx`): crisps anime lineart BEFORE Deep Glow, matching `ADBE Sharpen + ADBE Unsharp Mask2 -> Curves/Lumetri -> S_Glow`.
4. **Real Temporal `S_TimeSlice` (`time-slice`) + `shutter-wipe` (`ADBE Fill`)**: alternating horizontal/vertical bands sampling `frame - 2..-3` with overscan-safe lateral slip and optional `#000000` / `#1C0830` tint.
5. **Directional Blur + Bloom Swell + Overscan Safety (`BeatCameraRig` / `FocalCrop`)**: `whip-*` directional `feGaussianBlur` with vertical overscan boost and `bloom-swell` transitions.
