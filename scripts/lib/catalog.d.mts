import type {
  ClipCatalog,
  ClipCatalogEntry,
  ClipMood,
} from "../../src/engine/types.ts";

export function round4(value: number): number;

export function deriveClipMood(brightness: number): ClipMood;

export function toRepoRelativePosix(
  repoRoot: string,
  targetPath: string,
): string;

export function analyzeSegmentMotionAndBrightness(
  inputPath: string,
  inSec: number,
  outSec: number,
): { motionScore: number; brightness: number };

export function writeCatalogAndContactSheet(options: {
  slug: string;
  clips: ClipCatalogEntry[];
  repoRoot: string;
  resolveSourcePath: (sourcePath: string) => string;
}): ClipCatalog;
