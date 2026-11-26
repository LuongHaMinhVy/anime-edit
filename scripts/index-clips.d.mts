import type { ClipCatalog } from "../src/engine/types.ts";

export function indexClips(options: {
  dir: string;
  slug: string;
  repoRoot?: string;
}): ClipCatalog;
