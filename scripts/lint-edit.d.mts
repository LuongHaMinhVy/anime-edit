import type { BeatsData, EditTimeline } from "../src/engine/types.ts";

export interface LintIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  targetId?: string;
  frame?: number;
}

export interface LintEditContext {
  repoRoot?: string;
  beats?: BeatsData;
  align?: {
    fps?: number;
    words: Array<{ text: string; startFrame: number }>;
  };
  skipFileChecks?: boolean;
}

export function lintEditTimeline(
  edit: EditTimeline,
  ctx?: LintEditContext,
): { errors: LintIssue[]; warnings: LintIssue[] };
