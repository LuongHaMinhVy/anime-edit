# Anime Edit Skill Maker

Engine dựng video anime edit tất định (deterministic) và đồng bộ nhịp beat bằng mã nguồn, xây dựng trên [Remotion](https://www.remotion.dev/), React, TypeScript và `ffmpeg`. Trọng tâm là **TikTok anime edit** (`9:16`, nhịp cắt nhanh theo beat/drop), hỗ trợ đa thể loại qua 3 style pack, đa tỷ lệ khung hình (`9:16`, `16:9`, `4:3`, `1:1`), đa mức FPS (`24`, `30`, `60`) và lớp **kinetic text overlay** gọn nhẹ cho title/punchline/quote.

## Kiến trúc 2 tầng

1. **Tầng 1 — FFmpeg Media & Retime Prep (`scripts/`):**
   - Tách nhạc chuẩn hóa âm lượng (`loudnorm=I=-14:TP=-1.5:LRA=11`) và phân tích beat, dải bass, điểm drop, phân đoạn `intro`/`buildup`/`drop`/`outro` (`prep:audio`).
   - Hỗ trợ 2 cửa vào footage: quét thư mục clip/scenepack có sẵn (`index:clips`) hoặc tự động tách cảnh từ tập anime dài (`detect:scenes`), xuất chung chuẩn `clips.catalog.json` kèm contact sheet thumbnail.
   - Bake clip theo từng shot với `setpts` (constant hoặc đường cong velocity từng đoạn) và tùy chọn `minterpolate`, tự bỏ soft subtitle (`-sn`), ép H.264 8-bit `yuv420p` CFR đúng FPS mục tiêu, lưu cache theo hash tham số (`prep:clips`).
2. **Tầng 2 — Remotion 5-Layer Engine (`src/`):**
   - Render tất định từ `edits/<slug>/edit.resolved.json` qua 5 lớp z-index cố định: Audio/SFX, ShotLayer + `FocalCrop` (chống cắt mặt & cắt sub cứng đáy), `BeatCameraRig` (zoom-punch, camera shake tắt dần, whip/zoom/crossfade transitions), `FxStack` (registry mở cho v2 WebGL shaders), và `TextOverlayLayer` (tuân thủ vùng an toàn UI TikTok, không dùng viền outline thô).

## Yêu cầu môi trường

- **Node.js** v20 trở lên (khuyến nghị v24)
- **pnpm** (repo sử dụng `pnpm` và `pnpm-lock.yaml` duy nhất)
- **ffmpeg** và **ffprobe** có sẵn trong `PATH`
- **ElevenLabs API key** (tùy chọn, chỉ cần khi dùng `align:lyrics` để đồng bộ câu thoại/lyric ngắn): sao chép `.env.example` thành `.env.local` và điền `ELEVENLABS_API_KEY`.

## Bắt đầu nhanh

```powershell
# 1. Cài đặt thư viện
pnpm install

# 2. Kiểm tra kiểu TypeScript và chạy test
pnpm run typecheck
pnpm test

# 3. Mở Remotion Studio xem trước trực tiếp
pnpm run dev
```

## Các Style Pack v1 (`src/styles/`)

| Style Pack ID | FPS mặc định | Đặc trưng dựng hình |
| --- | ---: | --- |
| `velocity-flow` | 60 | Cắt theo beat chính (`0.4-1.2s`), velocity curve (nhanh -> slow-mo -> giật), chuyển cảnh `whip-*` / `zoom-in` / `zoom-out`, `vignette-pulse` |
| `hard-beat-impact` | 30 | Build-up chậm rồi cắt dồn theo drop (`0.2-0.5s`), `hard-cut` / `zoom-in` / `flash`, `camera shake` mạnh, `impact-frame` 1-2f, `rgb-split` theo kick, chữ `punch` đậm |
| `cinematic-typo` | 24 | Shot dài kể chuyện (`1.2-3.0s`), slow-mo nhẹ `0.8x`, film grain, `letterbox`, vignette sâu, nhấn mạnh `quote` / `caption` / `title` bằng `blur-slide` và `hollow-echo` |

## Các Remotion Composition (`src/Root.tsx`)

| Composition ID | Tỷ lệ | Độ phân giải mặc định |
| --- | --- | --- |
| `AnimeEditVertical` | `9:16` | `1080x1920` (mặc định TikTok/Reels/Shorts) |
| `AnimeEditWide` | `16:9` | `1920x1080` |
| `AnimeEditClassic` | `4:3` | `1440x1080` (override được qua `meta.width`/`meta.height`) |
| `AnimeEditSquare` | `1:1` | `1080x1080` |

Mọi composition tự đọc `width`, `height`, `fps` (`24` / `30` / `60`) và `durationFrames` từ file `--props` (`edit.resolved.json`).

## Quy trình tạo một video anime edit

```powershell
# 1. Tách nhạc và phân tích nhịp beat/bass/drop
pnpm run prep:audio -- --input assets/audio/song.mp3 --slug gojo --fps 30

# 2a. Nếu đã có thư mục clip / scenepack
pnpm run index:clips -- --dir assets/raw/gojo-clips --slug gojo

# 2b. Hoặc nếu đầu vào là tập anime dài cần tách cảnh tự động
pnpm run detect:scenes -- --input assets/raw/ep01.mkv --slug gojo --threshold 12 --min-sec 0.4

# 3. Sinh timeline nháp theo style (có thể chỉnh tay edits/gojo/edit.json sau bước này)
pnpm run gen:edit -- --slug gojo --style hard-beat-impact --aspect 9:16 --fps 30 --title "LIMITLESS" --seed 1

# 4. Bake clip chuẩn hóa CFR/retime (có cache theo hash) và kiểm lỗi
pnpm run prep:clips -- --edit edits/gojo/edit.json
pnpm run lint:edit -- --edit edits/gojo/edit.resolved.json --beats edits/gojo/beats.json

# 5. Xuất ảnh kiểm tra nhanh và render MP4 hoàn chỉnh
pnpm exec remotion still src/index.ts AnimeEditVertical out/gojo-f15.png --frame=15 --props=edits/gojo/edit.resolved.json
pnpm exec remotion render src/index.ts AnimeEditVertical out/gojo.mp4 --props=edits/gojo/edit.resolved.json

# 6. Chạy vòng Visual QA sau khi render
node scripts/qa/contact-sheet.mjs out/gojo.mp4 out/qa/gojo-overview.png --every 0.5 --cols 6 --rows 5 --width 270
node scripts/qa/transition-sheet.mjs edits/gojo/edit.resolved.json out/gojo.mp4 out/qa/gojo-transitions.png --radius 2 --width 220
node scripts/qa/frozen-time.mjs out/gojo.mp4
node scripts/qa/loudness.mjs out/gojo.mp4
```

## Điểm mở rộng cho v2

- **Retime Adapter (`scripts/lib/retime/index.mjs`):** v1 cung cấp `ffmpeg-pts` (`"none"`) và `ffmpeg-minterpolate` (`"minterpolate"`). `interpolation: "rife"` báo lỗi rõ ràng ở v1 để sẵn sàng cắm adapter RIFE optical flow ở v2 mà không thay đổi schema `edit.json`.
- **FX Pass Registry (`src/engine/fx/registry.ts`):** dùng `registerFxPass(type, Component)` để nâng cấp từng hiệu ứng (`rgb-split`, `glitch-slice`, motion blur, glow) sang WebGL shader mà giữ nguyên toàn bộ `fxTrack[]`.

## Cấu trúc thư mục

```text
.
├── .agents/skills/          # Bộ 3 agent skills nội bộ (maker, reference analysis, QA/house rules)
├── assets/                  # Nguồn cục bộ: raw/, audio/, sfx/, overlays/, references/ (.gitignore video nặng)
├── docs/specs/              # Tài liệu thiết kế kiến trúc
├── edits/<slug>/            # beats.json, clips.catalog.json, edit.json, edit.resolved.json
├── public/prepared/         # Clip đã bake và audio chuẩn hóa (.gitignore)
├── out/                     # Video xuất và contact sheet QA (.gitignore)
├── scripts/                 # CLI pipeline (prep-audio, index-clips, detect-scenes, gen-edit, prep-clips, lint-edit, qa/)
├── src/                     # Remotion Root, AnimeEdit 5 lớp, engine (FocalCrop, BeatCameraRig, fx/, text/), 3 style packs
└── tests/                   # Unit, integration và E2E synthetic render tests (Vitest)
```
