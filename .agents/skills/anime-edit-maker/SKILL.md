---
name: anime-edit-maker
description: >-
  Use when creating a beat-synced anime edit video in Remotion from audio and anime footage
  (either a folder of pre-cut clips/scenepacks or a full anime episode): extracting audio beats,
  bass, and drops, indexing clips or detecting scenes, dissecting reference MP4s or After Effects
  `.aep` projects, curating dynamic scenes, generating or editing `edit.json` in one of the style
  packs (`velocity-flow`, `hard-beat-impact`, `cinematic-typo`, `ae-flow-overdrive`,
  `soft-glaze-flow`, `pop-spin-bounce`), baking retimed proxy clips, applying AE-grade FX
  (`time-warp-rgb`, `flicker`, `time-slice`, `shutter-wipe`, `split-curtain`, `desat-pulse`,
  `bloom-swell`, `spin-cw`/`spin-ccw`, `film-strip`, `focus-rack`, Unsharp Mask + Deep Glow CC),
  linting, and rendering stills/MP4 across 9:16, 16:9, 4:3, 1:1, or 4:5 and 24/30/60 fps. Read
  `anime-qa-and-house-rules` before judging any render and `anime-reference-analysis` when
  matching a TikTok or `.aep` reference edit.
---

# Anime Edit Maker

Deterministic, beat-synced TikTok-oriented anime edit engine combining an FFmpeg media/retime
prep stage with a 5-layer Remotion timeline renderer, AE-parity optical CC & temporal FX passes,
and lightweight kinetic text overlays.

## Hard rules

- Use `pnpm` exclusively (`pnpm run`, `pnpm exec`, `pnpm install`). Never use `npm` or `npx`.
- Never open, print, or commit `.env.local`. `align:lyrics` reads `ELEVENLABS_API_KEY` via
  `node --env-file=.env.local`. Always run `--dry-run` first before any live ElevenLabs call.
- Zero emojis, emoticons, or decorative Unicode symbols in code, docs, timelines, logs, or replies.
- Supported FPS: `24`, `30`, `60` only. Supported aspect presets: `9:16` (`1080x1920`), `16:9`
  (`1920x1080`), `4:3` (`1440x1080`), `1:1` (`1080x1080`), `4:5` (`1080x1350`).
- `pnpm run lint:edit` must report 0 errors before rendering.
- Never silently downgrade `interpolation: "rife"` (not installed in v1); use `"none"` or
  `"minterpolate"`.
- Always curate across the entire footage pack and inspect rendered contact sheets (`overview.png`
  and `transitions.png`) before reporting a video as done (see `anime-qa-and-house-rules`).

## Reference docs (read when relevant)

- Style pack defaults: [references/style-packs.md](./references/style-packs.md)
- Clip curation & anti-monotony storyboard rules: [references/clip-curation.md](./references/clip-curation.md)
- After Effects FX & Anime CC formulas: [references/ae-fx-and-cc.md](./references/ae-fx-and-cc.md)

## What exists

| Component | Path |
| --- | --- |
| Core types, timing, safe areas | `src/engine/types.ts`, `timing.ts`, `safeArea.ts` |
| Video framing & camera/transitions | `src/engine/FocalCrop.tsx`, `BeatCameraRig.tsx` |
| Optical CC (Unsharp Mask, Shadow Crush, Deep Glow) | `src/engine/fx/AnimeCCFilter.tsx`, `ColorGradeLayer.tsx` |
| Extensible FX registry & AE-parity passes (`time-warp-rgb`, `flicker`, `time-slice`, `shutter-wipe`, `split-curtain`, `desat-pulse`, `bloom-swell`, `impact-frame`, `flash`, `rgb-split`, `glitch-slice`, `vignette-pulse`, `letterbox`, `overlay-video`) | `src/engine/fx/` |
| Lightweight kinetic text overlays | `src/engine/text/`, `src/engine/fonts.ts` |
| 5-layer composition & 5 aspect roots | `src/compositions/AnimeEdit.tsx`, `src/Root.tsx` |
| Style packs (`velocity-flow`, `hard-beat-impact`, `cinematic-typo`, `ae-flow-overdrive`, `soft-glaze-flow`, `pop-spin-bounce`) | `src/styles/` |
| FFmpeg prep, `.aep` analyzer, ref analyzer & QA scripts | `scripts/` |
| Per-edit project data (`beats`, `catalog`, `edit`, `resolved`) | `edits/<slug>/` |
| Baked proxy clips & normalized audio (git-ignored) | `public/prepared/` |

## Pipeline

1. **Optional reference dissection (MP4 and/or After Effects `.aep`):**
   ```powershell
   pnpm run analyze:ref -- --input references/<ref>.mp4 --out-dir out/ref-analysis/<slug>
   pnpm run analyze:aep -- --input references/<project>.aep --out out/aep-analysis/<slug>.json
   ```
   See `anime-reference-analysis` to extract exact cut cadence, FX stacks, and CC order.

2. **Extract audio, beats, bass, and sections:**
   ```powershell
   pnpm run prep:audio -- --input assets/audio/<track>.mp3 --slug <slug> --fps 30
   ```
   Supports `--start <sec>` and `--duration <sec>` for cutting the exact TikTok hook/drop window.
   Audio is normalized via `loudnorm=I=-14:TP=-1.5:LRA=11` so mixed true peak stays `<= -1 dBFS`.

3. **Ingest and curate footage (choose the matching path):**
   - From a folder of pre-cut clips / scenepack:
     ```powershell
     pnpm run index:clips -- --dir assets/raw/<folder> --slug <slug>
     ```
   - From a full anime episode or long video:
     ```powershell
     pnpm run detect:scenes -- --input assets/raw/<episode>.mkv --slug <slug> --threshold 12 --min-sec 0.4
     ```
   Follow [references/clip-curation.md](./references/clip-curation.md): inspect the full pack,
   verify character identity, strip gag/text frames, mix shot sizes, and tune `focalX`, `focalY`,
   `scale`, and `cropBottomPct`.

4. **Optional lyric/dialogue alignment (only when syncing quotes or captions):**
   ```powershell
   pnpm run align:lyrics -- --audio public/prepared/<slug>.mp3 --text-file lyrics.txt --slug <slug> --fps 30 --dry-run
   ```
   Wait for user confirmation on cost before omitting `--dry-run`.

5. **Generate or refine `edits/<slug>/edit.json`:**
   ```powershell
   pnpm run gen:edit -- --slug <slug> --style ae-flow-overdrive --aspect 1:1 --fps 30 --seed 1
   pnpm run gen:edit -- --slug <slug> --style hard-beat-impact --aspect 9:16 --fps 30 --title "TITLE" --seed 1
   ```
   Pass `--no-text` to suppress starter text on any pack (`ae-flow-overdrive` already defaults to
   pure visual with no text unless `--title` is explicitly passed). Optionally tag `shotSize`
   (`"wide" | "medium" | "closeup" | "detail"`) and `mood` (`"bright" | "dark"`, auto-derived on
   ingest) in `clips.catalog.json` so `gen:edit` alternates framing and lighting cleanly.
   For bespoke `.aep`-matched choreographies, author a deterministic `edits/<slug>/build.mjs` using
   the FX and CC formulas in [references/ae-fx-and-cc.md](./references/ae-fx-and-cc.md).

6. **Bake clips & validate (`prep:clips` -> `lint:edit`):**
   ```powershell
   pnpm run prep:clips -- --edit edits/<slug>/edit.json
   pnpm run lint:edit -- --edit edits/<slug>/edit.resolved.json --beats edits/<slug>/beats.json
   ```
   `prep:clips` caches baked shots by parameter hash in `public/prepared/<hash>.mp4`, so editing
   one shot only re-bakes that shot. `lint:edit` must exit 0 (0 errors).

7. **Render spot-check stills, then full MP4:**
   ```powershell
   pnpm exec remotion still src/index.ts AnimeEditSquare out/<slug>-spot.png --frame=15 --props=edits/<slug>/edit.resolved.json
   pnpm exec remotion render src/index.ts AnimeEditSquare out/<slug>.mp4 --props=edits/<slug>/edit.resolved.json
   ```
   Use `AnimeEditVertical` (`9:16`), `AnimeEditWide` (`16:9`), `AnimeEditClassic` (`4:3`),
   `AnimeEditSquare` (`1:1`), or `AnimeEditPortrait` (`4:5`).

8. **Verify with Visual QA and Critic Loop** (`anime-qa-and-house-rules`) before reporting done.

## Known v1 limits (disclose plainly to the user)

- Optical flow uses `ffmpeg minterpolate` in v1 (may soften or artifact fast sword/fight motion);
  `interpolation: "rife"` is reserved for a v2 RIFE adapter.
- Unsharp Mask, Deep Glow, temporal RGB (`time-warp-rgb`), directional blur, and `time-slice` use
  SVG/CSS + Remotion frame-sampling passes in v1; WebGL shaders can be swapped into
  `src/engine/fx/registry.ts` in v2 without modifying `edit.json`.
- Only rendered frames and numeric QA stats are checked by scripts, not live player playback.
