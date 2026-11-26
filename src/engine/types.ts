export type SupportedFps = 24 | 30 | 60;

export type AspectPreset = "9:16" | "16:9" | "4:3" | "1:1" | "4:5";

export type StylePackId =
  | "velocity-flow"
  | "hard-beat-impact"
  | "cinematic-typo"
  | "ae-flow-overdrive"
  | "soft-glaze-flow"
  | "pop-spin-bounce";

export type ShotSize = "wide" | "medium" | "closeup" | "detail";

export type ClipMood = "bright" | "dark";

export type EasingName =
  | "linear"
  | "expoIn"
  | "expoOut"
  | "expoInOut"
  | "backOut"
  | "cubicOut"
  | "whipSnap"
  | "hold";

export interface RetimeSpec {
  mode: "constant" | "velocity";
  rate?: number;
  curve?: Array<{ t: number; speed: number }>;
  interpolation: "none" | "minterpolate" | "rife";
}

export interface BeatMarker {
  frame: number;
  timeSec: number;
  strength: number;
  kind: "kick" | "snare" | "onset" | "drop";
}

export interface AudioSection {
  startFrame: number;
  endFrame: number;
  label: "intro" | "buildup" | "drop" | "outro";
  avgEnergy: number;
}

export interface BeatsData {
  slug: string;
  audioSrc: string;
  fps: SupportedFps;
  durationSec: number;
  totalFrames: number;
  bpmEstimate: number;
  energy: number[];
  bass: number[];
  beats: BeatMarker[];
  sections: AudioSection[];
}

export interface ClipCatalogEntry {
  id: string;
  sourcePath: string;
  inSec: number;
  outSec: number;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  motionScore: number;
  brightness: number;
  focalPoint: { x: number; y: number };
  cropBottomPct?: number;
  shotSize?: ShotSize;
  mood?: ClipMood;
  tags?: string[];
  thumbnailIndex: number;
}

export interface ClipCatalog {
  slug: string;
  generatedAt: string;
  clips: ClipCatalogEntry[];
}

export interface ColorGradeTokens {
  contrast: number;
  saturation: number;
  brightness: number;
  vignette: number;
  filmGrain: number;
  letterbox: number;
  grayscale?: number;
  glow?: number;
  glowIntensity?: number;
  glowRadius?: number;
  glowThreshold?: number;
  shadowCrush?: number;
  blackCrushOffset?: number;
  sharpen?: number;
  unsharpRadius?: number;
  shadowTintColor?: string;
  shadowTintOpacity?: number;
  tintColor?: string;
  tintOpacity?: number;
  highlightTintColor?: string;
  highlightTintOpacity?: number;
}

export type TransitionType =
  | "hard-cut"
  | "whip-left"
  | "whip-right"
  | "whip-up"
  | "zoom-in"
  | "zoom-out"
  | "flash"
  | "crossfade"
  | "spin-cw"
  | "spin-ccw"
  | "film-strip"
  | "focus-rack";

export interface ShotTransition {
  type: TransitionType;
  durationFrames: number;
}

export interface EditShot {
  id: string;
  clipId: string;
  startFrame: number;
  endFrame: number;
  source: { path: string; inSec: number; outSec: number };
  preparedSrc?: string;
  preparedFrames?: number;
  holdLastFrame?: boolean;
  gap?: "black";
  retime: RetimeSpec;
  framing: {
    focalX: number;
    focalY: number;
    scale: number;
    cropBottomPct?: number;
    zoom?: [number, number];
    panX?: [number, number];
    panY?: [number, number];
    rotateDeg?: [number, number];
  };
  camera?: {
    punchOnStart?: number;
    shake?: {
      intensity: number;
      decayFrames: number;
      axis?: "xy" | "x" | "y" | "rot";
    };
  };
  transitionIn: ShotTransition;
  gradeOverride?: Partial<ColorGradeTokens>;
}

export type FxEventType =
  | "impact-frame"
  | "flash"
  | "rgb-split"
  | "vignette-pulse"
  | "letterbox"
  | "glitch-slice"
  | "overlay-video"
  | "shutter-wipe"
  | "bloom-swell"
  | "flicker"
  | "time-warp-rgb"
  | "time-slice"
  | "desat-pulse"
  | "split-curtain";

export interface FxEvent {
  id: string;
  startFrame: number;
  endFrame: number;
  type: FxEventType;
  params: Record<string, number | string | boolean>;
}

export type TextRole = "title" | "punch" | "quote" | "caption" | "jp-accent";
export type TextEntrance =
  | "blur-slide"
  | "pop-beat"
  | "hollow-echo"
  | "type-snap";
export type TextExit = "blur-out" | "cut";

export interface TextOverlayItem {
  id: string;
  startFrame: number;
  endFrame: number;
  text: string;
  role: TextRole;
  x: number;
  y: number;
  fontSize: number;
  entrance: TextEntrance;
  exit: TextExit;
  color?: string;
  align?: "left" | "center" | "right";
}

export interface EditTimeline {
  meta: {
    slug: string;
    title: string;
    style: StylePackId;
    aspect: AspectPreset;
    width: number;
    height: number;
    fps: SupportedFps;
    durationFrames: number;
    seed: number;
  };
  audio: {
    src: string;
    volume: number;
    fadeInFrames: number;
    fadeOutFrames: number;
    sfx: Array<{
      id: string;
      src: string;
      startFrame: number;
      volume: number;
    }>;
  };
  shots: EditShot[];
  fxTrack: FxEvent[];
  textTrack: TextOverlayItem[];
}

export interface StylePackConfig {
  id: StylePackId;
  name: string;
  defaultFps: SupportedFps;
  shotDurationSec: {
    buildup: [number, number];
    drop: [number, number];
  };
  defaultRetime: RetimeSpec;
  transitions: Array<{
    type: ShotTransition["type"];
    durationAt30: number;
  }>;
  camera: {
    punchOnStart: number;
    shakeIntensity: number;
    shakeDecayAt30: number;
    zoomRange?: [number, number];
    rotateRangeDeg?: [number, number];
  };
  grade: ColorGradeTokens;
  fx: {
    impactFrameEnabled: boolean;
    impactFramesAt30: number;
    impactVariant: "bw-high-contrast" | "invert" | "tint";
    rgbSplitOnKick: boolean;
    flashOnDrop: boolean;
    vignettePulse: boolean;
    flickerAmplitude?: number;
    bloomSwellOnIntro?: boolean;
    timeWarpRgbOnLateDrop?: boolean;
    timeSliceOnDrop?: boolean;
    desatPulseOnBeat?: boolean;
    splitCurtainOnDrop?: boolean;
  };
  text: {
    defaultRoles: Array<TextOverlayItem["role"]>;
    defaultEntrance: TextOverlayItem["entrance"];
    defaultExit: TextOverlayItem["exit"];
    accentColor: string;
    textColor: string;
    noAutoText?: boolean;
  };
  beatSyncToleranceFramesAt30: number | null;
}
