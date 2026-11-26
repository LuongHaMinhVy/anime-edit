import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  analyzeAepFile,
  formatAepMarkdownSummary,
  parseAepBuffer,
} from "../../scripts/analyze-aep.mjs";

function makeChunk(tag: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.write(tag, 0, 4, "latin1");
  header.writeUInt32BE(payload.length, 4);
  const pad = payload.length % 2 === 1 ? Buffer.from([0]) : Buffer.alloc(0);
  return Buffer.concat([header, payload, pad]);
}

function makeList(subType: string, children: Buffer[]): Buffer {
  return makeChunk("LIST", Buffer.concat([Buffer.from(subType, "latin1"), ...children]));
}

function buildSyntheticAepBuffer(): Buffer {
  // idta (20 bytes): type=4 (Comp), id=101
  const idta = Buffer.alloc(20);
  idta.writeUInt16BE(4, 0);
  idta.writeUInt32BE(101, 16);

  // cdta (148 bytes): 1080x1080, 30fps, 10s (307200 / 30720)
  const cdta = Buffer.alloc(148);
  cdta.writeUInt32BE(307200, 44);
  cdta.writeUInt32BE(30720, 48);
  cdta.writeUInt16BE(30, 120);
  cdta.writeUInt16BE(1080, 140);
  cdta.writeUInt16BE(1080, 142);

  // ldta (44 bytes): in=0, start=1.5s, out=10s, flags=0x201 (videoOn + adjustment), srcId=101
  const ldta = Buffer.alloc(44);
  ldta.writeInt32BE(0, 12);
  ldta.writeUInt32BE(1000, 16);
  ldta.writeInt32BE(1500, 20);
  ldta.writeUInt32BE(1000, 24);
  ldta.writeInt32BE(10000, 28);
  ldta.writeUInt32BE(1000, 32);
  ldta.writeUInt32BE(0x201, 36);
  ldta.writeUInt32BE(101, 40);

  const effectParade = makeList("tdgp", [
    makeChunk("tdmn", Buffer.from("S_TimeWarpRGB\0", "utf8")),
    makeList("tdgp", []),
    makeChunk("tdmn", Buffer.from("S_Flicker\0", "utf8")),
    makeList("tdgp", []),
    makeChunk("tdmn", Buffer.from("ADBE Group End\0", "utf8")),
  ]);

  const layerTdgp = makeList("tdgp", [
    makeChunk("tdmn", Buffer.from("ADBE Effect Parade\0", "utf8")),
    effectParade,
  ]);

  const layr = makeList("Layr", [
    makeChunk("ldta", ldta),
    makeChunk("Utf8", Buffer.from("Master FX", "utf8")),
    layerTdgp,
  ]);

  const compItem = makeList("Item", [
    makeChunk("idta", idta),
    makeChunk("Utf8", Buffer.from("Main Edit", "utf8")),
    makeChunk("cdta", cdta),
    layr,
  ]);

  const payload = Buffer.concat([Buffer.from("Egg!", "latin1"), compItem]);
  return makeChunk("RIFX", payload);
}

describe("analyze-aep RIFX binary parser", () => {
  it("parses synthetic RIFX/Egg! composition, adjustment layer, effects, and Remotion hints", () => {
    const buf = buildSyntheticAepBuffer();
    const report = parseAepBuffer(buf);

    expect(report.magic).toBe("RIFX/Egg!");
    expect(report.compositionCount).toBe(1);
    expect(report.compositions[0].name).toBe("Main Edit");
    expect(report.compositions[0].width).toBe(1080);
    expect(report.compositions[0].height).toBe(1080);
    expect(report.compositions[0].fps).toBe(30);
    expect(report.compositions[0].durationSec).toBe(10);
    expect(report.compositions[0].layers[0].isAdjustment).toBe(true);
    expect(report.compositions[0].layers[0].timelineInSec).toBe(1.5);
    expect(report.effectHistogram.S_TimeWarpRGB).toBe(1);
    expect(report.effectHistogram.S_Flicker).toBe(1);
    expect(report.remotionMappingHints.map((h) => h.aeEffect)).toContain("S_TimeWarpRGB");

    const md = formatAepMarkdownSummary(report, "synthetic.aep");
    expect(md).toContain("S_TimeWarpRGB");
    expect(md).toContain("Main Edit");
  });

  it("rejects non-AEP binary buffers with a clear error", () => {
    expect(() => parseAepBuffer(Buffer.from("NOT_AN_AEP_FILE"))).toThrow(/RIFX\/Egg!/);
  });

  it("prints CLI help cleanly", () => {
    const stdout = execFileSync(
      process.execPath,
      [path.resolve("scripts/analyze-aep.mjs"), "--help"],
      { encoding: "utf8" },
    );
    expect(stdout).toContain("pnpm run analyze:aep");
  });

  it("decodes references/1.aep when present in workspace", () => {
    const refAep = path.resolve("references/1.aep");
    if (!existsSync(refAep)) return;

    const report = analyzeAepFile(refAep);
    expect(report.compositionCount).toBeGreaterThanOrEqual(4);
    expect(report.effectHistogram.S_BlurMoCurves).toBeGreaterThanOrEqual(50);
    expect(report.effectHistogram.S_TimeSlice).toBeGreaterThanOrEqual(30);
    expect(report.effectHistogram.S_TimeWarpRGB).toBe(1);
    expect(report.effectHistogram.S_Flicker).toBe(1);

    const master = report.compositions.find((c) => c.name === "love potions");
    expect(master).toBeDefined();
    expect(master!.width).toBe(1080);
    expect(master!.height).toBe(1080);
    expect(master!.cutCadence.length).toBeGreaterThanOrEqual(40);
  });
});
