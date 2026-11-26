import type { EditTimeline } from "../src/engine/types.ts";

export function prepareEditClips(
  editPath: string,
  opts?: {
    force?: boolean;
    repoRoot?: string;
  },
): Promise<EditTimeline>;
