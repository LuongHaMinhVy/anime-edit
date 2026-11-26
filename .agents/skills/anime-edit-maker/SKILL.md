---
name: anime-edit-maker
description: >-
  Use when creating a beat-synced anime edit video in Remotion from audio and anime footage
  (either a folder of pre-cut clips/scenepacks or a full anime episode): extracting audio beats,
  bass, and drops, indexing clips or detecting scenes, generating or editing `edit.json` in one of
  the style packs (`velocity-flow`, `hard-beat-impact`, `cinematic-typo`), baking retimed proxy
  clips, linting, and rendering stills/MP4 across 9:16, 16:9, 4:3, or 1:1 and 24/30/60 fps. Read
  `anime-qa-and-house-rules` before judging any render and `anime-reference-analysis` when
  matching a TikTok reference edit.
---

# Anime Edit Maker

Deterministic, beat-synced TikTok-oriented anime edit engine combining an FFmpeg media/retime
prep stage with a 5-layer Remotion timeline renderer and lightweight kinetic text overlays.

## Hard rules

- Use `pnpm` exclusively (`pnpm run`, `pnpm exec`, `pnpm install`). Never use `npm` or `npx`.
- Never open, print, or commit `.env.local`. `align:lyrics` reads `ELEVENLABS_API_KEY` via
  `node --env-file=.env.local`. Always run `--dry-run` first before any live ElevenLabs call.
- Zero emojis, emoticons, or decorative Unicode symbols in code, docs, timelines, logs, or replies.
- Supported FPS: `24`, `30`, `60` only. Supported aspect presets: `9:16` (`1080x1920`), `16:9`
  (`1920x1080`), `4:3` (`1440x1080`), `1:1` (`1080x1080`).
- `pnpm run lint:edit` must report 0 errors before rendering.
- Never silently downgrade `interpolation: "rife"` (not installed in v1); use `"none"` or
  `"minterpolate"`.
- Always inspect rendered contact sheets (`overview.png` and `transitions.png`) before reporting a
  video as done (see `anime-qa-and-house-rules`).

## What exists

| Component | Path |
| --- | --- |
| Core types, timing, safe areas | `src/engine/types.ts`, `timing.ts`, `safeArea.ts` |
| Video framing & camera/transitions | `src/engine/FocalCrop.tsx`, `BeatCameraRig.tsx` |
| Extensible FX registry & v1 passes | `src/engine/fx/` |
| Lightweight kinetic text overlays | `src/engine/text/`, `src/engine/fonts.ts` |
| 5-layer composition & 4 aspect roots | `src/compositions/AnimeEdit.tsx`, `src/Root.tsx` |
| Style packs (`velocity-flow`, `hard-beat-impact`, `cinematic-typo`) | `src/styles/` |
| FFmpeg media/retime & CLI scripts | `scripts/` |
| Per-edit project data (`beats`, `catalog`, `edit`, `resolved`) | `edits/<slug>/` |
| Baked proxy clips & normalized audio (git-ignored) | `public/prepared/` |

Full style pack defaults: [references/style-packs.md](./references/style-packs.md).

## Pipeline

1. **Extract audio, beats, bass, and sections:**
   ```powershell
   pnpm run prep:audio -- --input assets/audio/<track>.mp3 --slug <slug> --fps 30
   ```
   Supports `--start <sec>` and `--duration <sec>` for cutting the exact TikTok hook/drop window.
   Audio is normalized via `loudnorm=I=-14:TP=-1.5:LRA=11` so mixed true peak stays `<= -1 dBFS`.

2. **Ingest footage (choose the matching path):**
   - From a folder of pre-cut clips / scenepack:
     ```powershell
     pnpm run index:clips -- --dir assets/raw/<folder> --slug <slug>
     ```
   - From a full anime episode or long video:
     ```powershell
     pnpm run detect:scenes -- --input assets/raw/<episode>.mkv --slug <slug> --threshold 12 --min-sec 0.4
     ```
   Inspect `out/catalog/<slug>.png`. Remove bad shots (credits, static dialogue, blurry frames)
   and adjust `focalPoint` or `cropBottomPct` (to crop hardcoded subtitles) in
   `edits/<slug>/clips.catalog.json`.

3. **Optional lyric/dialogue alignment (only when syncing quotes or captions):**
   ```powershell
   pnpm run align:lyrics -- --audio public/prepared/<slug>.mp3 --text-file lyrics.txt --slug <slug> --fps 30 --dry-run
   ```
   Wait for user confirmation on cost before omitting `--dry-run`.

4. **Generate or refine `edits/<slug>/edit.json`:**
   ```powershell
   pnpm run gen:edit -- --slug <slug> --style hard-beat-impact --aspect 9:16 --fps 30 --title "TITLE" --seed 1
   ```
   Edit `edits/<slug>/edit.json` directly to fine-tune cut frames, velocity curves, focal points,
   camera shake, impact frames, SFX, or kinetic text overlays.

5. **Bake clips & validate (`prep:clips` -> `lint:edit`):**
   ```powershell
   pnpm run prep:clips -- --edit edits/<slug>/edit.json
   pnpm run lint:edit -- --edit edits/<slug>/edit.resolved.json --beats edits/<slug>/beats.json
   ```
   `prep:clips` caches baked shots by parameter hash in `public/prepared/<hash>.mp4`, so editing
   one shot only re-bakes that shot. `lint:edit` must exit 0 (0 errors).

6. **Render stills and MP4:**
   ```powershell
   pnpm exec remotion still src/index.ts AnimeEditVertical out/<slug>-f15.png --frame=15 --props=edits/<slug>/edit.resolved.json
   pnpm exec remotion render src/index.ts AnimeEditVertical out/<slug>.mp4 --props=edits/<slug>/edit.resolved.json
   ```
   Use `AnimeEditVertical` (`9:16`), `AnimeEditWide` (`16:9`), `AnimeEditClassic` (`4:3`), or
   `AnimeEditSquare` (`1:1`).

7. **Verify with Visual QA** (`anime-qa-and-house-rules`) before reporting done.

## Known v1 limits (disclose plainly to the user)

- Optical flow uses `ffmpeg minterpolate` in v1 (may soften or artifact fast sword/fight motion);
  `interpolation: "rife"` is reserved for a v2 RIFE adapter.
- Directional blur, RGB split, and glitch slices use CSS/SVG passes in v1; WebGL shaders can be
  swapped into `src/engine/fx/registry.ts` in v2 without modifying `edit.json`.
- Only rendered frames and numeric QA stats are checked by scripts, not live player playback.
