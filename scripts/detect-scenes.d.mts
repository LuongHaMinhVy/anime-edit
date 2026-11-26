import type { ClipCatalog } from "../src/engine/types.ts";

export function detectScenes(options: {
  input: string;
  slug: string;
  threshold?: number;
  minSec?: number;
  repoRoot?: string;
}): ClipCatalog;
