import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

const REQUIRED_SCRIPTS = [
  "dev",
  "typecheck",
  "test",
  "prep:audio",
  "index:clips",
  "detect:scenes",
  "align:lyrics",
  "gen:edit",
  "prep:clips",
  "lint:edit",
  "analyze:ref",
] as const;

describe("repository scaffold smoke checks", () => {
  it("has a valid ESM package.json with all required pnpm-compatible scripts", () => {
    const pkgPath = resolve(ROOT, "package.json");
    expect(existsSync(pkgPath)).toBe(true);

    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
      type?: string;
      scripts?: Record<string, string>;
    };

    expect(pkg.type).toBe("module");
    expect(pkg.scripts).toBeDefined();

    for (const scriptName of REQUIRED_SCRIPTS) {
      expect(pkg.scripts?.[scriptName]).toBeTruthy();
    }

    for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
      expect(cmd, `script "${name}" must not invoke npm or npx`).not.toMatch(
        /\b(?:npm|npx)\s/,
      );
    }
  });

  it("includes the imported design spec document", () => {
    const specPath = resolve(
      ROOT,
      "docs/specs/2026-11-26-anime-edit-skill-maker-design.md",
    );
    expect(existsSync(specPath)).toBe(true);
    expect(statSync(specPath).size).toBeGreaterThan(0);
  });

  it("uses pnpm-lock.yaml and has no package-lock.json", () => {
    expect(existsSync(resolve(ROOT, "pnpm-lock.yaml"))).toBe(true);
    expect(existsSync(resolve(ROOT, "package-lock.json"))).toBe(false);
  });
});
