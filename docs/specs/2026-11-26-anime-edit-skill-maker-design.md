# Design Spec: Anime Edit Skill Maker (`anime-edit-skill-maker`)

- **Ngày lập:** 2026-11-26
- **Trạng thái:** Draft chờ duyệt
- **Repo mục tiêu:** `d:\code\anime-edit-skill-maker` (tách độc lập với `d:\code\kinetic-text-motion-graphic-skill-maker`)
- **Stack cốt lõi:** Node.js (v20+), `pnpm`, TypeScript, Remotion 4 (`@remotion/cli`, `remotion`, React 19), `ffmpeg` / `ffprobe`

---

## 1. Mục tiêu, Phạm vi & Tiêu chí Thành công

### 1.1 Mục tiêu
Xây dựng một engine dựng **anime edit tất định (deterministic)** bằng mã nguồn, phục vụ sử dụng cá nhân cùng AI agent (thông qua bộ `.agents/skills/` nội bộ). Trọng tâm là **TikTok anime edit** (dọc `9:16`, ngắn 10-45 giây, cắt theo nhịp beat/drop), hỗ trợ **đa thể loại** qua hệ thống style packs và tích hợp **kinetic text overlay** ở vai trò điểm nhấn (title card, punchline theo beat, quote, lyric ngắn).

### 1.2 Phạm vi v1
- Hỗ trợ 2 cửa vào footage: thư mục clip/scenepack cắt sẵn (`index:clips`) và tự tách cảnh từ video/tập anime dài (`detect:scenes`).
- Hỗ trợ đa tỷ lệ khung hình (`9:16`, `16:9`, `4:3`, `1:1`) và đa mức FPS (`24`, `30`, `60`).
- 3 style pack khởi đầu: `velocity-flow`, `hard-beat-impact`, `cinematic-typo`.
- Pipeline 2 tầng rõ ràng: FFmpeg chuẩn hóa & bake retime/speed-ramp -> Remotion render timeline + camera + transitions + FX + kinetic text overlay.
- Kiểm lỗi tự động (`lint:edit`) và vòng kiểm duyệt hình ảnh (Visual QA + Reference Analysis).

### 1.3 Ngoài phạm vi v1 (đã mở hợp đồng cho v2)
- Chưa đóng gói/phát hành plugin ra ngoài (như `dist-agensi/`).
- Chưa cài sẵn GPU optical flow (RIFE/Twixtor native) hoặc WebGL shader tùy chỉnh trong v1; kiến trúc tách sẵn adapter/registry để cắm thêm ở v2 mà không đổi schema `edit.json`.
- Chưa tự động tải nhạc/clip bản quyền từ internet; người dùng đặt file nguồn cục bộ trong `assets/`.

### 1.4 Tiêu chí thành công của v1
1. Từ 1 file nhạc + (thư mục clip hoặc 1 video dài), chạy trọn pipeline tạo ra video MP4 `9:16` (hoặc `16:9`/`4:3`/`1:1`) ở 30 hoặc 60fps với `pnpm run typecheck` và `pnpm run lint:edit` đạt 0 lỗi.
2. Không có viền đen hở khi camera shake/whip/rotate; không có frame chết/đơ cuối shot do thiếu footage; điểm cắt chính bám sát beat trong phạm vi ±2 frame (trừ `cinematic-typo`).
3. Có thể đổi `--fps 24 | 30 | 60` hoặc đổi tỷ lệ khung hình từ cùng một `edit.json` mà nhịp chuyển cảnh, độ mạnh shake và safe area tự chuẩn hóa đúng.
4. Sửa 1 shot trong `edit.json` chỉ cần re-bake đúng shot đó nhờ hash cache.

---

## 2. Kiến trúc Tổng thể & Cấu trúc Thư mục

Chọn **Hướng A: Dual-Stage Deterministic Pipeline (FFmpeg Media/Retime Prep + Remotion Timeline Engine)**.

```mermaid
flowchart LR
    A["Audio / Ref Video"] --> B["prep:audio"]
    B --> C["beats.json"]
    D1["Thư mục scenepack"] --> E1["index:clips"]
    D2["Tập anime dài"] --> E2["detect:scenes"]
    E1 --> F["clips.catalog.json + contact sheet"]
    E2 --> F
    C --> G["gen:edit hoặc Agent/Tay chỉnh"]
    F --> G
    G --> H["edit.json"]
    H --> I["prep:clips (FFmpeg bake + hash cache)"]
    I --> J["public/prepared/*.mp4 + edit.resolved.json"]
    J --> K["lint:edit (0 lỗi)"]
    K --> L["Remotion Render (stills / MP4)"]
    L --> M["Visual QA Loop (sheets + stats)"]
```

### Cấu trúc thư mục repo mới
```text
d:\code\anime-edit-skill-maker\
├── .agents/skills/
│   ├── anime-edit-maker/            # Pipeline dựng edit, hard rules, CLI
│   ├── anime-reference-analysis/    # Phân tích khung hình video mẫu TikTok
│   └── anime-qa-and-house-rules/    # House rules anime edit + vòng QA
├── assets/                          # Nguồn cục bộ (video nặng bị .gitignore)
│   ├── raw/                         # Tập anime dài hoặc thư mục scenepack
│   ├── audio/                       # File nhạc gốc
│   ├── sfx/                         # Whoosh, riser, hit, bass drop
│   ├── overlays/                    # Film grain, light leak, dust
│   └── references/                  # Video mẫu để học nhịp
├── docs/
│   └── specs/                       # Tài liệu thiết kế và motion specs
├── edits/
│   └── <slug>/                      # Toàn bộ dữ liệu của 1 bài edit
│       ├── beats.json
│       ├── clips.catalog.json
│       ├── align.json               # Tùy chọn (khi có câu thoại/lyric ngắn)
│       ├── edit.json                # Timeline gốc để người/agent sửa
│       └── edit.resolved.json       # Bản gắn đường dẫn preparedSrc cho Remotion
├── public/
│   └── prepared/                    # Clip proxy/retimed + audio đã bake (.gitignore)
├── out/                             # Video xuất + contact sheets QA (.gitignore)
├── scripts/
│   ├── lib/
│   │   ├── ffmpeg.mjs               # Wrapper kiểm tra & gọi ffmpeg/ffprobe
│   │   ├── hash.mjs                 # Hash tham số shot cho cache prep:clips
│   │   └── retime/
│   │       ├── index.mjs            # Registry RetimeAdapter
│   │       ├── ffmpeg-pts.mjs       # v1: constant & piecewise velocity setpts
│   │       └── ffmpeg-minterpolate.mjs # v1: slow-mo nội suy khung hình
│   ├── prep-audio.mjs
│   ├── index-clips.mjs
│   ├── detect-scenes.mjs
│   ├── align-lyrics.mjs             # Tùy chọn, có --dry-run
│   ├── gen-edit.mjs
│   ├── prep-clips.mjs
│   ├── lint-edit.mjs
│   ├── analyze-ref.mjs
│   └── qa/
│       ├── contact-sheet.mjs
│       ├── transition-sheet.mjs
│       ├── compare-frames.mjs
│       ├── frozen-time.mjs
│       ├── loudness.mjs
│       └── motion-profile.mjs
├── src/
│   ├── index.ts
│   ├── Root.tsx
│   ├── compositions/
│   │   └── AnimeEdit.tsx
│   ├── engine/
│   │   ├── types.ts
│   │   ├── timing.ts                # scaleFrames(baseAt30, fps), easing
│   │   ├── fonts.ts
│   │   ├── safeArea.ts              # Safe area theo 9:16 (TikTok), 16:9, 4:3, 1:1
│   │   ├── FocalCrop.tsx            # Crop + focalPoint + overshoot + cropBottomPct
│   │   ├── BeatCameraRig.tsx        # Zoom-punch, damped shake, whip, zoom transitions
│   │   ├── fx/
│   │   │   ├── registry.ts          # FX Pass Registry (mở cho WebGL v2)
│   │   │   ├── ColorGradeLayer.tsx
│   │   │   ├── ImpactFrameFX.tsx
│   │   │   ├── FlashFX.tsx
│   │   │   ├── RgbSplitFX.tsx
│   │   │   ├── GlitchSliceFX.tsx
│   │   │   └── VideoOverlayFX.tsx
│   │   └── text/
│   │       ├── TextOverlayLayer.tsx
│   │       ├── KineticAccentWord.tsx
│   │       └── HollowEchoAccent.tsx
│   └── styles/
│       ├── index.ts
│       ├── velocity-flow.ts
│       ├── hard-beat-impact.ts
│       └── cinematic-typo.ts
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── remotion.config.ts
└── tsconfig.json
```

---

## 3. Luồng CLI & Trách nhiệm Từng Script

Mọi lệnh chạy qua `pnpm run <script> -- ...`:

| Script | Đầu vào | Đầu ra | Trách nhiệm chính |
| --- | --- | --- | --- |
| `prep:audio` | Audio/video nguồn, `--fps`, `--start`, `--duration` | `public/prepared/<slug>.mp3`, `edits/<slug>/beats.json` | Tách audio chuẩn 48kHz stereo, tính RMS energy, dải trầm (bass), onset attacks, phân đoạn `intro`/`buildup`/`drop`/`outro`. |
| `index:clips` | Thư mục scenepack/clips | `edits/<slug>/clips.catalog.json`, `out/catalog/<slug>.png` | Quét clip có sẵn bằng `ffprobe`, đo độ dài, FPS, độ phân giải, motion score, brightness, xuất contact sheet để chọn cảnh. |
| `detect:scenes` | Video/tập anime dài, `--threshold` | `edits/<slug>/clips.catalog.json`, `out/catalog/<slug>.png` | Dùng `ffmpeg` filter `scdet` tách danh sách shot ứng viên (lọc bỏ shot quá ngắn < 0.4s hoặc quá tối), xuất contact sheet đánh số `clipId`. |
| `align:lyrics` | Audio + lyrics (tùy chọn) | `edits/<slug>/align.json`, `review.md` | Chỉ dùng khi edit cần sync câu thoại/lyric ngắn; bắt buộc `--dry-run` báo chi phí trước khi gọi API thật. |
| `gen:edit` | `beats.json`, `clips.catalog.json`, `--style`, `--aspect`, `--fps` | `edits/<slug>/edit.json` | Sinh timeline nháp khớp beat/sections theo tham số của style pack; deterministic qua `seed`. |
| `prep:clips` | `edits/<slug>/edit.json` | `public/prepared/<hash>.mp4`, `edits/<slug>/edit.resolved.json` | Cắt đúng `[inSec, outSec]`, xử lý `retime`, bỏ soft sub (`-sn`), ép H.264 8-bit `yuv420p` CFR theo `meta.fps`, dùng hash cache để tránh bake lặp. |
| `lint:edit` | `edits/<slug>/edit.resolved.json` (+ `beats.json`) | Exit code 0 hoặc danh sách lỗi/cảnh báo | Kiểm tra toàn vẹn timeline, đủ footage, overshoot chống viền đen, nhịp cắt, an toàn nhấp nháy, safe area chữ. |
| `analyze:ref` | Video TikTok tham khảo | `out/ref-analysis/<slug>/metrics.json`, `frames_*.png` | Trích contact sheet 60 frame/tờ để đọc chính xác số frame chuyển cảnh, tốc độ và FX của video mẫu. |

---

## 4. Hợp đồng Dữ liệu (Schemas)

### 4.1 `beats.json`
```ts
export interface BeatsData {
  slug: string;
  audioSrc: string; // đường dẫn tương đối trong public/, vd "prepared/gojo.mp3"
  fps: 24 | 30 | 60;
  durationSec: number;
  totalFrames: number;
  bpmEstimate: number;
  energy: number[]; // độ dài = totalFrames, chuẩn hóa 0..1
  bass: number[];   // năng lượng dải trầm (20-160Hz), chuẩn hóa 0..1
  beats: Array<{
    frame: number;
    timeSec: number;
    strength: number; // 0..1
    kind: "kick" | "snare" | "onset" | "drop";
  }>;
  sections: Array<{
    startFrame: number;
    endFrame: number;
    label: "intro" | "buildup" | "drop" | "outro";
    avgEnergy: number;
  }>;
}
```

### 4.2 `clips.catalog.json`
```ts
export interface ClipCatalog {
  slug: string;
  generatedAt: string;
  clips: Array<{
    id: string;
    sourcePath: string; // đường dẫn tương đối từ repo root
    inSec: number;
    outSec: number;
    durationSec: number;
    width: number;
    height: number;
    fps: number;
    motionScore: number; // 0..1
    brightness: number;  // 0..1
    focalPoint: { x: number; y: number }; // mặc định { x: 0.5, y: 0.4 }
    cropBottomPct?: number; // 0..0.25 để cắt hardcoded subtitle nếu có
    tags?: string[];
    thumbnailIndex: number;
  }>;
}
```

### 4.3 `edit.json` và `edit.resolved.json`
```ts
export type AspectPreset = "9:16" | "16:9" | "4:3" | "1:1";
export type StylePackId = "velocity-flow" | "hard-beat-impact" | "cinematic-typo";

export interface RetimeSpec {
  mode: "constant" | "velocity";
  rate?: number; // dùng khi mode = "constant", vd 0.5 hoặc 1.5
  curve?: Array<{ t: number; speed: number }>; // t trong [0..1], piecewise speed curve
  interpolation: "none" | "minterpolate" | "rife"; // "rife" dành cho adapter v2
}

export interface EditTimeline {
  meta: {
    slug: string;
    title: string;
    style: StylePackId;
    aspect: AspectPreset;
    width: number;  // 9:16 -> 1080x1920, 16:9 -> 1920x1080, 4:3 -> 1440x1080, 1:1 -> 1080x1080
    height: number;
    fps: 24 | 30 | 60;
    durationFrames: number;
    seed: number;
  };
  audio: {
    src: string;
    volume: number; // mặc định 0.92
    fadeInFrames: number;
    fadeOutFrames: number;
    sfx: Array<{
      id: string;
      src: string; // trong public/prepared/sfx/
      startFrame: number;
      volume: number;
    }>;
  };
  shots: Array<{
    id: string;
    clipId: string;
    startFrame: number;
    endFrame: number;
    source: { path: string; inSec: number; outSec: number };
    preparedSrc?: string; // được prep:clips điền vào edit.resolved.json
    preparedFrames?: number; // số frame thực tế sau khi bake
    holdLastFrame?: boolean; // mặc định false; chỉ true nếu chủ đích đóng băng
    retime: RetimeSpec;
    framing: {
      focalX: number; // 0..1
      focalY: number; // 0..1
      scale: number;  // >= 1.15 khi có shake/whip/rotate
      cropBottomPct?: number;
      zoom?: [number, number];
      panX?: [number, number]; // tỉ lệ % chiều rộng khung hình
      panY?: [number, number];
      rotateDeg?: [number, number];
    };
    camera?: {
      punchOnStart?: number; // vd 0.08 = giật zoom +8% rồi hồi lò xo
      shake?: {
        intensity: number;   // px tại chiều rộng 1080, tự scale theo độ phân giải
        decayFrames: number; // tính theo meta.fps hiện tại của edit.json
        axis?: "xy" | "x" | "y" | "rot";
      };
    };
    transitionIn: {
      type:
        | "hard-cut"
        | "whip-left"
        | "whip-right"
        | "whip-up"
        | "zoom-in"
        | "zoom-out"
        | "flash"
        | "crossfade";
      durationFrames: number; // 0 với hard-cut; luôn tính theo meta.fps của edit.json
    };
    gradeOverride?: Partial<ColorGradeTokens>;
  }>;
  fxTrack: Array<{
    id: string;
    startFrame: number;
    endFrame: number;
    type:
      | "impact-frame"
      | "flash"
      | "rgb-split"
      | "vignette-pulse"
      | "letterbox"
      | "glitch-slice"
      | "overlay-video";
    params: Record<string, number | string | boolean>;
  }>;
  textTrack: Array<{
    id: string;
    startFrame: number;
    endFrame: number;
    text: string;
    role: "title" | "punch" | "quote" | "caption" | "jp-accent";
    x: number; // tỉ lệ 0..1 trong safe area
    y: number; // tỉ lệ 0..1 trong safe area
    fontSize: number; // chuẩn tại chiều cao 1920, tự scale theo viewport
    entrance: "blur-slide" | "pop-beat" | "hollow-echo" | "type-snap";
    exit: "blur-out" | "cut";
    color?: string;
    align?: "left" | "center" | "right";
  }>;
}
```

---

## 5. Remotion Engine, Đa Khung Hình/FPS & 3 Style Packs

### 5.1 Compositions & chuẩn hóa đa tỷ lệ / đa FPS
`src/Root.tsx` khai báo 4 preset composition đều dùng chung `AnimeEdit.tsx` và `calculateMetadata` đọc `width`, `height`, `fps`, `durationFrames` từ `edit.resolved.json`:
- `AnimeEditVertical` (`1080x1920`, 9:16 — mặc định TikTok)
- `AnimeEditWide` (`1920x1080`, 16:9)
- `AnimeEditClassic` (`1440x1080`, 4:3 — hỗ trợ override `1200x900` qua props)
- `AnimeEditSquare` (`1080x1080`, 1:1)

Mọi hằng số thời gian trong style pack được quy đổi qua `scaleFrames(framesAt30, fps) = Math.max(1, Math.round(framesAt30 * (fps / 30)))` để giữ nguyên thời lượng vật lý khi render ở `24`, `30` hay `60` fps.

### 5.2 5 tầng render cố định trong `AnimeEdit.tsx`
1. **Audio & SFX Layer:** `<Audio>` nền (fade in/out) + các `<Sequence>` SFX đặt đúng frame.
2. **ShotLayer + FocalCrop:**
   - Render shot hiện tại (và shot trước đó trong cửa sổ overlap của transition).
   - Dùng `<OffthreadVideo src={staticFile(shot.preparedSrc)} />`.
   - `FocalCrop` tính toán vùng crop phủ kín khung đích dựa trên `focalX, focalY`, loại phần `cropBottomPct` nếu clip có hardcoded sub, và áp hệ số đệm `scale >= 1.15` (tăng thêm theo `shake.intensity` và `rotateDeg`) để không bao giờ lộ nền đen ở mép khung.
3. **BeatCameraRig:**
   - Zoom-punch bằng spring suy giảm khi vào shot/beat.
   - Camera shake tất định (seeded PRNG theo `meta.seed + shot.id + frame`) suy giảm mượt theo `decayFrames`.
   - Chuyển cảnh `whip-*`, `zoom-in/out`, `crossfade` kết hợp motion blur định hướng (CSS filter trong v1, sẵn sàng nâng cấp shader ở v2).
4. **FxStack:**
   - Lớp color grade mặc định của style pack (contrast, saturation, temperature, film grain, vignette, letterbox).
   - Lớp hiệu ứng động đọc từ `fxTrack[]` qua **FX Pass Registry**: `impact-frame` (`bw-high-contrast` / `invert` / `tint` trong 1-3 frame), `flash`, `rgb-split`, `glitch-slice`, `vignette-pulse`, `overlay-video` (`mix-blend-mode: screen`).
5. **TextOverlayLayer (trích gọn từ `kinetic-text-motion-graphic-skill-maker`):**
   - Dùng lại logic `easing`, `fonts`, bản rút gọn `KineticWord` và `HollowEchoTrail`.
   - Áp `safeArea.ts`: riêng `9:16` chừa vùng cấm của UI TikTok (trên 10%, dưới 22%, phải 15%, trái 6%); các tỷ lệ `16:9`/`4:3`/`1:1` dùng lề an toàn tiêu chuẩn 6-8%.
   - Bảo vệ độ tương phản trên nền video động bằng scrim/gradient mềm cục bộ hoặc đặt trong dải letterbox, **không vẽ viền outline/stroke thô lên chữ**.

### 5.3 3 Style Packs khởi đầu (`src/styles/`)

| Tham số | `velocity-flow` | `hard-beat-impact` | `cinematic-typo` |
| --- | --- | --- | --- |
| FPS mặc định | 60 (hoặc 30) | 30 (hoặc 60) | 24 (hoặc 30) |
| Độ dài shot điển hình | 0.4s - 1.2s theo beat chính | Build-up 1.2-2.0s; Drop 0.2s - 0.5s | 1.2s - 3.0s |
| Retime mặc định | Velocity curve (nhanh -> chậm -> giật) | Constant hoặc giật nhanh vào kick | Constant hoặc slow-mo nhẹ 0.75-0.85x |
| Chuyển cảnh chủ đạo | `whip-left/right/up`, `zoom-in`, `zoom-out` (6-9f @30fps) | `hard-cut`, `zoom-in` gắt (4-6f), `flash` | `crossfade` (8-12f), `hard-cut`, `zoom-in` chậm |
| Camera & FX | Zoom-punch vừa, glow nhẹ, `vignette-pulse` | Shake mạnh, `impact-frame` 1-2f, `rgb-split` | Grain phim, letterbox, vignette sâu, không flash gắt |
| Vai trò Text | Tối giản (`title`, `jp-accent`, `punch` ở drop) | `punch` to đậm 1-2 từ đúng kick/drop | Trọng tâm (`quote`, `caption`, `title` kiểu `blur-slide`/`hollow-echo`) |

---

## 6. Hợp đồng Mở rộng cho v2

1. **Retime Adapter (`scripts/lib/retime/`):**
   ```ts
   export interface RetimeAdapter {
     name: "ffmpeg-pts" | "ffmpeg-minterpolate" | "rife";
     isAvailable(): Promise<boolean>;
     buildClip(args: {
       inputPath: string;
       inSec: number;
       outSec: number;
       targetFps: 24 | 30 | 60;
       targetFrames: number;
       retime: RetimeSpec;
       outputPath: string;
     }): Promise<{ actualFrames: number }>;
   }
   ```
   Nếu `edit.json` yêu cầu `interpolation: "rife"` trong khi v1 chưa cài adapter, `prep:clips` báo lỗi rõ ràng (không tự âm thầm hạ cấp mà không báo cho người dùng).

2. **FX Pass Registry (`src/engine/fx/registry.ts`):**
   Mỗi hiệu ứng là 1 component đăng ký theo key `type`. Nâng cấp `rgb-split`, `directional-blur` hay `bloom` lên WebGL canvas/shader ở v2 chỉ cần thay component trong registry, giữ nguyên 100% schema `fxTrack[]`.

---

## 7. Xử lý Lỗi, `lint:edit`, Agent Skills & Vòng Visual QA

### 7.1 Xử lý lỗi đầu vào & footage anime
- Kiểm tra `ffmpeg`/`ffprobe` và sự tồn tại của file đầu vào ngay bước khởi động; trả thông báo lỗi kèm câu lệnh sửa cụ thể.
- `prep:clips` luôn ép chuẩn: bỏ soft subtitle (`-sn`), chuẩn hóa pixel format 8-bit `yuv420p`, ép CFR đúng `meta.fps`, dùng keyframe dày (`-g 15`) để `<OffthreadVideo>` seek chính xác từng frame.
- Nếu nguồn clip sau `retime` ngắn hơn độ dài shot (+ cửa sổ overlap transition) và `holdLastFrame !== true`, `prep:clips` fail rõ ràng thay vì để Remotion lặp/đứng khung cuối im lặng.

### 7.2 Quy tắc `pnpm run lint:edit` (0 lỗi mới được render)
- **Lỗi cứng (Error):**
  1. Khoảng trống đen giữa 2 shot không khai báo chủ đích.
  2. Thiếu file `preparedSrc` hoặc `preparedFrames < requiredFrames` (tính cả transition overlap).
  3. Thiếu file âm thanh chính hoặc file SFX.
  4. Shot có `shake`, `rotateDeg` hoặc `whip-*` nhưng `framing.scale` nhỏ hơn ngưỡng chống hở viền đen (`< 1.15`, hoặc thấp hơn công thức tính theo biên độ shake/rotate).
  5. Chữ trong `textTrack` vượt ra ngoài safe area (đặc biệt vùng nút/caption TikTok ở `9:16`) hoặc 2 text cùng `role` đè chồng khung tọa độ lên nhau.
  6. `flash` hoặc `impact-frame` kích hoạt quá 3 lần trong bất kỳ cửa sổ 1 giây nào (chống strobe gây khó chịu thị giác).
- **Cảnh báo (Warning):**
  1. Điểm cắt shot chính lệch quá ±2 frame so với beat gần nhất (bỏ qua cảnh báo này với `cinematic-typo`).
  2. Text thường (`quote`/`caption`) hiện dưới 0.35 giây.
  3. Text xuất hiện sớm hơn mốc thời gian trong `align.json` quá 4 frame (nếu có `align.json`).

### 7.3 Bộ 3 Agent Skills nội bộ (`.agents/skills/`)
1. **`anime-edit-maker`:** hướng dẫn pipeline 5 bước, dùng `pnpm` duy nhất, không emoji, chạy `lint:edit` = 0 lỗi, chạy Visual QA trước khi kết luận.
2. **`anime-reference-analysis`:** trích sheet 60 frame/tờ từ video TikTok mẫu (`analyze:ref`), đo bằng số liệu cụ thể (frame cắt, độ dài shot, độ mạnh shake/zoom, số frame flash/impact, vị trí text).
3. **`anime-qa-and-house-rules`:**
   - **House rules:** không hở viền đen; không crop mất mặt nhân vật khi sang `9:16`; không đơ frame cuối clip; cắt & SFX bám beat; text không bị UI TikTok che và không dùng outline thô; true peak âm thanh `<= -1 dBFS`.
   - **Vòng QA bắt buộc:** `pnpm run typecheck` + `pnpm run lint:edit` -> render video -> xuất `out/qa/<slug>-overview.png` (mỗi 0.5s) và `out/qa/<slug>-transitions.png` (sheet 1-frame quanh mỗi điểm cắt/impact) -> chạy `frozen-time.mjs`, `loudness.mjs`, `motion-profile.mjs` -> **đọc ảnh PNG trực tiếp** (kèm critic subagent cho bản full) rồi mới báo hoàn thành.

---

## 8. Bảng Tái sử dụng từ `kinetic-text-motion-graphic-skill-maker`

| Thành phần nguồn ở repo cũ | Cách đưa sang `anime-edit-skill-maker` |
| --- | --- |
| `scripts/prep-audio.mjs` | Kế thừa logic tách audio & onset attack; mở rộng thêm dải `bass[]` và phân đoạn `sections[]` (build-up / drop). |
| `scripts/analyze-ref.mjs` & `scripts/qa/*` | Copy và điều chỉnh; bổ sung `transition-sheet.mjs` chuyên chụp 1-frame quanh các điểm cắt trong `edit.json`. |
| `scripts/align-lyrics.mjs` | Giữ làm script tùy chọn (chỉ dùng khi cần sync câu thoại/lyric ngắn), giữ nguyên `--dry-run` và cache. |
| `src/engine/easing.ts`, `fonts.ts` | Copy trực tiếp làm lõi timing và font loading. |
| `src/engine/primitives/KineticWord.tsx`, `HollowEchoTrail.tsx` | Trích rút thành `KineticAccentWord.tsx` và `HollowEchoAccent.tsx` gọn nhẹ cho `TextOverlayLayer`. |
| 16 decor primitives, 5 MV style packs, `generate-storyboard.mjs` | **Không copy** — dành riêng cho MV chữ của repo cũ. |

---

## 9. Đánh đổi & Giới hạn Công khai của v1

- **Dung lượng đĩa tạm cho clip bake:** Hướng A lưu clip proxy/retimed trong `public/prepared/` (đã `.gitignore`). Đổi lại, Remotion render chính xác từng frame và không gặp lỗi seek trên file anime `.mkv`/10-bit.
- **Đổi tốc độ clip cần chạy lại `prep:clips`:** Nhờ hash cache theo tham số từng shot, chỉ shot bị đổi đường cong tốc độ mới phải re-bake (thường mất vài giây).
- **Giới hạn hiệu ứng v1 so với After Effects/Twixtor:** Slow-mo bằng `ffmpeg minterpolate` có thể tạo chút nhòe/artifact ở cảnh hành động cực nhanh (sẽ cải thiện mạnh khi cắm adapter RIFE ở v2), và directional motion blur / RGB split bằng CSS ở v1 chưa mềm sâu bằng WebGL shader của v2.
- **File copy sang tách biệt với repo cũ:** Các file trích từ `kinetic-text-motion-graphic-skill-maker` không tự đồng bộ nếu repo cũ sửa, đổi lại hai project hoàn toàn độc lập và không xung đột agent skills.
