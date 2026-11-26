# Reference 3 Dissection: Pop-Art 3D Spin & Beat-Bounce (`snaptik.vn_7643349318555995413.mp4`)

Quantitative analysis derived from 7 consecutive 60-frame contact sheets (`out/ref-analysis/ref3/frames_0000_0059.png .. frames_0360_0367.png`) and `ffprobe` stream inspection.

## 1. Video Metadata & Macro Structure

- **Resolution / Aspect:** `1080x1350` (`4:5` portrait feed format — added as `AnimeEditPortrait`)
- **FPS / Length:** `30fps`, `368` frames (`12.267s`)
- **Macro Acts:**
  - **Intro (`f=0..43`, `1.43s`):** Framed MS-Paint desktop reveal -> fast zoom-in (`f=33..43`) with white bloom pop at `f=43`.
  - **Cycle 1 (`f=43..193`, `150f` = `5.00s`):** 4 distinct character/palette vignettes separated by rotational spin transitions, beat-bounce zooms, and white bloom flashes:
    - Yellow palette (`f=43..79`): wide jump (`f=43..61`) -> beat zoom-out (`f=62..79`).
    - Orange palette (`f=79..118`): **360° clockwise spin-blur transition (`f=79..89`, 10f)** -> upright hold (`f=89..98`) -> beat zoom-in + playful tilt (`f=98..118`).
    - Pink comic palette (`f=118..157`): white comic flash (`f=118..122`) -> medium beat hold -> zoom-in closer (`f=145..157`).
    - Blue/orange sunburst (`f=157..193`): white flash pop (`f=156..158`) -> fade-in burst -> beat zoom-in (`f=172..185`) -> foreground character slide-in (`f=186..193`).
  - **Cycle 2 (`f=193..344`, `151f` = `5.03s`):** Clean rhythmic repeat of the 4-palette cycle (`f=229..239` spin transition, `f=268` comic flash, `f=308` white bloom pop, `f=337..343` slide-in).
  - **Outro (`f=344..368`, `24f` = `0.80s`):** White flash at `f=344` into smooth fade-to-black (`f=345..360`) + 8f black hold.

## 2. Signature Transitions & FX Grammar (`ref3` @30fps)

| Visual Technique | Measured Frame Spans (`ref3` @30fps) | Remotion Engine Mapping |
| --- | --- | --- |
| **Rotational Spin-Blur Cut** | `f=79..89` (10f), `f=229..239` (10f) | `transitionIn.type: "spin-cw"` / `"spin-ccw"` in `BeatCameraRig` (`±86°` pre-cut `expoIn` + post-cut `whipSnap` + `scale 1.44` overscan guard) |
| **Beat-Bounce Zoom Hop + Tilt** | `f=60..66`, `f=98..102`, `f=145..150`, `f=172..176`, `f=248..252` | `transitionIn.type: "zoom-in"` / `"zoom-out"` (5f) + alternating `rotateDeg` (`[-4.5, 4.5]`) |
| **Act-Separator White Bloom Pop** | `f=43`, `f=118`, `f=157`, `f=193`, `f=268`, `f=344` | `flash` / `bloom-swell` (3-4f, strobe-capped `<= 2/sec`) |
| **Comic Impact Accents** | `BOOM!`, `POW!`, `WOW!`, `!?` timed to downbeats | `textTrack` `role: "punch"`, `entrance: "pop-beat"`, `exit: "cut"` |

## 3. Color Correction & Framing Rules

- **CC Profile:** High-saturation punchy lineart (`saturation: 1.24`, `contrast: 1.14`, `sharpen: 0.52`, `vignette: 0.38`), clean highlights (`glowThreshold: 0.78`), zero muddy tint haze.
- **Framing:** Alternate upright medium/wide framing with tighter tilted beats so even single-subject phrases feel lively and kinetic.
- **Reusable Style Pack:** `src/styles/pop-spin-bounce.ts` (`--style pop-spin-bounce --aspect 4:5 --fps 30`).
