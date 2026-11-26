# Anime Clip Curation and Storyboarding Rules

Poor clip selection kills an edit faster than weak FX. Follow these rules before writing `edit.json`.

## 1. Mandatory Full-Pack Scan

- Never pick shots only from the first 3-5 files of a scenepack or episode.
- Run `pnpm run index:clips` (or `detect:scenes` for full episodes), then visually inspect **every** batch sheet at `0.5-2.0 fps` sampling before choosing hero windows.
- For final hero clips, generate a dense timestamp sheet (`1.5-3.0 fps` with `fontfile` set explicitly on Windows) so `inSec`/`outSec` start right on the eye-open, strum, head-turn, or lighting flash rather than a dead lead-in.

## 2. Character Identity Verification

- Confirm the target character's visual markers (hair color/style, hair accessories, eye color, outfit) on the contact sheets before assigning any clip to a solo-character edit.
- Never assume a centered figure in an ensemble episode is the main character. Verify every single candidate window visually.
- When cropping a 16:9 shot to `1:1` or `9:16` for a solo edit, check all four edges of the cropped preview to confirm side characters, speech bubbles, or chibis are cleanly excluded.

## 3. Anti-Monotony, Breathing Room, and Shot-Size Ratio

Studied directly from real viral anime edits (`references/1.mp4` and `references/aab08cf1...mp4`):

- **Never over-zoom into giant mugshots:** Cropping `16:9` to `1:1` already zooms horizontally by `1.78x` (`9:16` by `3.16x`). Stacking `scale: 1.55+` turns medium shots into suffocating edge-to-edge eyeballs/nose. Keep `scale` in **`1.16-1.28`** (and `zoom` gentle `1.00-1.10`) on medium and wide shots so shoulders, hands, pose, outfit, and background environment breathe cleanly around the character.
- **Target shot-size distribution (`25% / 55% / 20%`):**
  1. **~25% Wide / Full-Body (`scale 1.16-1.22`):** Full character silhouette, stage lights, sky, sakuga leaps/spins, or environmental establishing space.
  2. **~55% Medium Waist-Up / Chest-Up (`scale 1.16-1.28` — the workhorse):** Face occupies only **15-30% of the frame**, showing shoulders, arms/hands/instrument, pose, and backdrop.
  3. **~20% Tight Face / Eye Close-Ups:** Use ONLY as short dramatic contrast hits right after a wide or medium shot — never stack 3+ tight faces in a row.
- **Ban repetitive talking headshots:** Never loop 6-9 static front-facing dialogue close-ups across multiple cycles. Alternate `Wide -> Medium -> Dark Contrast -> Wide Sakuga -> Tight Eye CU -> Medium` across consecutive cuts.
- **Progress across acts:** Even when replicating a repeating FX structure (such as 4 escalating cycles), evolve the scene pool across acts unless the user explicitly asks to loop the exact same shots.

## 4. Tone and Gag Filtering

- Exclude frames that break the target mood: comedy chibi distortions, 3D meme gags, drooling/slapstick faces, phone UI screens, hardcoded Japanese/English subtitles, or episode credits.
- If a source clip has burned-in bottom subtitles, set `framing.cropBottomPct` (typically `0.10-0.16`) and verify zero text fragments leak in at the bottom edge.

## 5. Framing and Overscan Hygiene

- Tune `focalX`, `focalY`, and `scale` per shot (`FocalCrop` translates `(focalX, focalY)` to viewport center while clamping safely to prevent black borders).
- Keep `scale >= 1.18` on any shot with `rotateDeg`, `camera.shake`, or `whip-*` transitions (`>= 1.24` when `focalX` or `focalY` sits far off-center).
- For short burst cuts (`4-8f` at 30fps, such as an 11-cut accelerating cycle finale), pick high-contrast silhouettes, macro hands/eyes, or bold lighting angles that read instantly in 0.13-0.27 seconds.
