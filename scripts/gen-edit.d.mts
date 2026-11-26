import type {
  AspectPreset,
  BeatsData,
  ClipCatalog,
  EditTimeline,
  StylePackId,
  SupportedFps,
} from "../src/engine/types.ts";

export function generateEditTimeline(args: {
  beats: BeatsData;
  catalog: ClipCatalog;
  style: StylePackId;
  aspect?: AspectPreset;
  fps?: SupportedFps;
  title?: string;
  noText?: boolean;
  seed?: number;
  sfxMap?: Record<string, string>;
}): EditTimeline;

export function genEdit(options: {
  slug: string;
  style: StylePackId;
  aspect?: AspectPreset;
  fps?: SupportedFps;
  title?: string;
  noText?: boolean;
  seed?: number;
  sfxMap?: Record<string, string>;
  repoRoot?: string;
}): EditTimeline;
