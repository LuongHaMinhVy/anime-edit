import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CONTAINER_TAGS = new Set(["RIFX", "LIST", "CAT ", "FORM"]);

const CC_MATCH_PATTERNS = [
  /LookSuite/i,
  /Glow/i,
  /Curves/i,
  /Lumetri/i,
  /Sharpen/i,
  /Unsharp/i,
  /SelectiveColor/i,
  /EdgeAwareBlur/i,
  /Cartoon/i,
  /Vignette/i,
  /Brightness/i,
  /Tint/i,
];

const MASTER_FX_MAP = {
  S_TimeWarpRGB: "time-warp-rgb",
  BCC4Prism: "time-warp-rgb (prismPx)",
  S_Flicker: "flicker",
  S_TimeSlice: "time-slice",
  "ADBE Fill": "shutter-wipe",
  "ADBE Tint": "gradeOverride.grayscale",
  S_BlurMoCurves: "BeatCameraRig (whip-*/zoom-in)",
  BCC_DIRECTIONALBLUR: "BeatCameraRig (blurX/blurY)",
  "ADBE Tile": "FocalCrop (overscan / mirrorEdges)",
  "ADBE Sharpen": "gradeOverride.sharpen",
  "ADBE Unsharp Mask2": "gradeOverride.sharpen + unsharpRadius",
  S_Glow: "gradeOverride.glow + glowRadius",
  MB_LookSuite3: "gradeOverride (shadowCrush + glow + vignette)",
  "MB LookSuite3": "gradeOverride (shadowCrush + glow + vignette)",
  "ADBE CurvesCustom": "gradeOverride.shadowCrush + contrast",
  "ADBE Lumetri": "gradeOverride.saturation + contrast",
  S_DissolveShake: "camera.shake",
  "Twixtor 45": "retime (velocity / minterpolate)",
};

function parseChunks(buf, start, end) {
  const nodes = [];
  let pos = start;
  while (pos + 8 <= end) {
    const tag = buf.subarray(pos, pos + 4).toString("latin1");
    const size = buf.readUInt32BE(pos + 4);
    const dataStart = pos + 8;
    const dataEnd = Math.min(dataStart + size, end);

    if (CONTAINER_TAGS.has(tag) && dataStart + 4 <= dataEnd) {
      const subType = buf.subarray(dataStart, dataStart + 4).toString("latin1");
      nodes.push({
        tag,
        subType,
        size,
        offset: pos,
        children: parseChunks(buf, dataStart + 4, dataEnd),
      });
    } else {
      nodes.push({ tag, size, offset: pos, dataStart, dataEnd });
    }

    pos = dataStart + size;
    if (size % 2 === 1) pos += 1;
    if (size === 0 && tag === "\0\0\0\0") break;
  }
  return nodes;
}

function readStr(buf, node) {
  let raw = buf.subarray(node.dataStart, node.dataEnd);
  const zeroIdx = raw.indexOf(0);
  if (zeroIdx !== -1 && node.tag !== "Utf8") {
    raw = raw.subarray(0, zeroIdx);
  }
  return raw.toString("utf8").replace(/\0+$/g, "").trim();
}

function findAll(nodes, pred, out = []) {
  for (const n of nodes) {
    if (pred(n)) out.push(n);
    if (n.children) findAll(n.children, pred, out);
  }
  return out;
}

function decodeCompHeader(buf, cdta) {
  let width = 0;
  let height = 0;
  let fps = 30;
  let durationSec = 0;

  if (!cdta || cdta.size < 52) {
    return { width, height, fps, durationSec };
  }

  const d = cdta.dataStart;
  if (cdta.size >= 148) {
    const w140 = buf.readUInt16BE(d + 140);
    const h142 = buf.readUInt16BE(d + 142);
    const w144 = buf.readUInt16BE(d + 144);
    const h146 = buf.readUInt16BE(d + 146);
    if (w140 >= 16 && w140 <= 8192 && h142 >= 16 && h142 <= 8192) {
      width = w140;
      height = h142;
    } else if (w144 >= 16 && w144 <= 8192 && h146 >= 16 && h146 <= 8192) {
      width = w144;
      height = h146;
    }
  }

  const durNum = buf.readUInt32BE(d + 44);
  const durDen = buf.readUInt32BE(d + 48);
  if (durDen > 0) {
    durationSec = Number((durNum / durDen).toFixed(3));
  }

  if (cdta.size >= 124) {
    const fpsInt = buf.readUInt16BE(d + 120);
    const fpsFrac = buf.readUInt16BE(d + 122);
    if (fpsInt > 0 && fpsInt <= 240) {
      fps = Number((fpsInt + fpsFrac / 65536).toFixed(3));
    }
  }

  return { width, height, fps, durationSec };
}

function extractLayerInfo(buf, layr, itemById, idx) {
  const ldta = layr.children.find((c) => c.tag === "ldta");
  const utf8 = layr.children.find((c) => c.tag === "Utf8");
  const explicitName = utf8 ? readStr(buf, utf8) : "";

  let inSec = 0;
  let startSec = 0;
  let outSec = 0;
  let timelineInSec = 0;
  let flags = 0;
  let sourceId = 0;
  let sourceName = "";
  let videoOn = true;
  let isAdjustment = false;

  if (ldta && ldta.size >= 44) {
    const d = ldta.dataStart;
    const inNum = buf.readInt32BE(d + 12);
    const inDen = buf.readUInt32BE(d + 16) || 1;
    const stNum = buf.readInt32BE(d + 20);
    const stDen = buf.readUInt32BE(d + 24) || 1;
    const outNum = buf.readInt32BE(d + 28);
    const outDen = buf.readUInt32BE(d + 32) || 1;
    flags = buf.readUInt32BE(d + 36);
    sourceId = buf.readUInt32BE(d + 40);

    inSec = Number((inNum / inDen).toFixed(3));
    startSec = Number((stNum / stDen).toFixed(3));
    outSec = Number((outNum / outDen).toFixed(3));
    timelineInSec = Number((startSec + inSec).toFixed(3));
    sourceName = itemById.get(sourceId)?.name || `#${sourceId}`;
    videoOn = Boolean(flags & 0x01);
    isAdjustment =
      Boolean(flags & 0x200) ||
      Boolean(flags & 0x800) ||
      /adjustment/i.test(sourceName) ||
      /adjustment/i.test(explicitName);
  }

  const effects = [];
  const allTdgps = findAll(
    layr.children,
    (c) => c.tag === "LIST" && c.subType === "tdgp",
  );

  for (const grp of allTdgps) {
    const ch = grp.children;
    for (let i = 0; i < ch.length - 1; i++) {
      if (ch[i].tag === "tdmn" && readStr(buf, ch[i]) === "ADBE Effect Parade") {
        const parade = ch[i + 1];
        if (!parade || parade.tag !== "LIST" || parade.subType !== "tdgp") {
          continue;
        }
        const pch = parade.children;
        for (let j = 0; j < pch.length; j++) {
          if (pch[j].tag !== "tdmn") continue;
          const fxMn = readStr(buf, pch[j]);
          if (!fxMn || fxMn === "ADBE Group End") continue;
          const fxNode = pch[j + 1];
          let displayName;
          const params = [];

          if (fxNode?.children) {
            const tdsn = fxNode.children.find(
              (x) => x.tag === "LIST" && x.subType === "tdsn",
            );
            if (tdsn) {
              const u = tdsn.children.find((x) => x.tag === "Utf8");
              if (u) {
                const candidate = readStr(buf, u);
                if (candidate && candidate !== fxMn) displayName = candidate;
              }
            }

            const fch = fxNode.children;
            for (let k = 0; k < fch.length - 1; k++) {
              if (fch[k].tag !== "tdmn") continue;
              const pMn = readStr(buf, fch[k]);
              const pNode = fch[k + 1];
              if (pNode?.tag === "LIST" && pNode.subType === "tdbs") {
                const lhd3 = pNode.children.find((x) => x.tag === "lhd3");
                const cdat = pNode.children.find((x) => x.tag === "cdat");
                const keyframes =
                  lhd3 && lhd3.size >= 12
                    ? buf.readUInt16BE(lhd3.dataStart + 10)
                    : 0;
                const values = [];
                if (cdat && cdat.size >= 8 && cdat.size <= 32) {
                  for (let o = 0; o + 8 <= cdat.size; o += 8) {
                    const v = buf.readDoubleBE(cdat.dataStart + o);
                    if (Number.isFinite(v)) values.push(Number(v.toFixed(3)));
                  }
                }
                if (keyframes > 0 || values.some((v) => v !== 0)) {
                  params.push({
                    matchName: pMn,
                    keyframes,
                    values,
                  });
                }
              }
            }
          }

          effects.push({
            matchName: fxMn,
            ...(displayName ? { displayName } : {}),
            params: params.slice(0, 12),
          });
        }
      }
    }
  }

  let mbLooksTools;
  if (effects.some((e) => e.matchName.includes("LookSuite"))) {
    const rawStr = buf
      .subarray(layr.offset, Math.min(buf.length, layr.offset + layr.size + 8))
      .toString("latin1");
    const matches = rawStr.match(
      /Diffusion|Mojo|Curves|Contrast|S-Curve|Haze|Chromatic|Vignette|Pop|Spot|Exposure|Bloom|Glow|Cosmo|Colorista|4-Way|3-Way|Renoiser|Film Negative|Optical/gi,
    );
    if (matches && matches.length > 0) {
      mbLooksTools = [...new Set(matches.map((m) => m.trim()))].slice(0, 20);
    }
  }

  return {
    index: idx + 1,
    name: explicitName || sourceName,
    sourceName,
    sourceId,
    inSec,
    startSec,
    outSec,
    timelineInSec,
    flagsHex: `0x${flags.toString(16)}`,
    videoOn,
    isAdjustment,
    effects,
    ...(mbLooksTools ? { mbLooksTools } : {}),
  };
}

function detectCutCadence(layers, fps = 30) {
  const namedClips = layers
    .filter((l) => !l.sourceName.startsWith("#") && !l.isAdjustment && l.timelineInSec >= 0)
    .sort((a, b) => a.timelineInSec - b.timelineInSec);

  const uniqueCuts = [];
  for (const layer of namedClips) {
    const last = uniqueCuts[uniqueCuts.length - 1];
    if (!last || Math.abs(layer.timelineInSec - last.timeSec) >= 0.04) {
      uniqueCuts.push({
        timeSec: layer.timelineInSec,
        frameAtFps: Math.round(layer.timelineInSec * fps),
        sourceName: layer.sourceName,
        layerIndex: layer.index,
      });
    }
  }

  const cutsWithSpans = uniqueCuts.map((cut, i) => {
    const next = uniqueCuts[i + 1];
    const spanSec = next ? Number((next.timeSec - cut.timeSec).toFixed(3)) : null;
    const spanFrames =
      next !== undefined ? Math.max(1, next.frameAtFps - cut.frameAtFps) : null;
    return {
      ...cut,
      spanSec,
      spanFrames,
    };
  });

  return cutsWithSpans;
}

function summarizeRemotionHints(effectHistogram) {
  const hints = [];
  for (const [matchName, count] of Object.entries(effectHistogram)) {
    const target = MASTER_FX_MAP[matchName];
    if (target) {
      hints.push({ aeEffect: matchName, count, remotionTarget: target });
    }
  }
  return hints.sort((a, b) => b.count - a.count);
}

/**
 * Parses an After Effects binary `.aep` (RIFX/Egg!) buffer into structured
 * compositions, layers, effects, cut cadence, CC stacks, and Remotion mapping hints.
 */
export function parseAepBuffer(buf, opts = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) {
    throw new Error("Invalid AEP buffer: file is too small.");
  }
  const magic = buf.subarray(0, 4).toString("ascii");
  const formType = buf.subarray(8, 12).toString("ascii");
  if (magic !== "RIFX" || formType !== "Egg!") {
    throw new Error(
      `Unsupported file header "${magic}/${formType}". Expected After Effects binary RIFX/Egg! (.aep).`,
    );
  }

  const tree = parseChunks(buf, 0, buf.length);
  const items = findAll(tree, (n) => n.tag === "LIST" && n.subType === "Item");

  const itemById = new Map();
  for (const item of items) {
    const idta = item.children.find((c) => c.tag === "idta");
    const utf8 = item.children.find((c) => c.tag === "Utf8");
    const name = utf8 ? readStr(buf, utf8) : "(unnamed)";
    if (idta && idta.size >= 20) {
      const type = buf.readUInt16BE(idta.dataStart);
      const id = buf.readUInt32BE(idta.dataStart + 16);
      itemById.set(id, { id, type, name });
    }
  }

  const effectHistogram = {};
  const compositions = [];

  for (const item of items) {
    const idta = item.children.find((c) => c.tag === "idta");
    const cdta = item.children.find((c) => c.tag === "cdta");
    const utf8 = item.children.find((c) => c.tag === "Utf8");
    const name = utf8 ? readStr(buf, utf8) : "(unnamed)";
    const itemType = idta && idta.size >= 2 ? buf.readUInt16BE(idta.dataStart) : -1;

    if (itemType !== 4 && !cdta) continue;
    if (opts.compName && name.toLowerCase() !== opts.compName.toLowerCase()) {
      continue;
    }

    const header = decodeCompHeader(buf, cdta);
    const layerNodes = item.children.filter(
      (c) => c.tag === "LIST" && c.subType === "Layr",
    );
    const layers = layerNodes.map((layr, idx) =>
      extractLayerInfo(buf, layr, itemById, idx),
    );

    const compEffects = {};
    for (const layer of layers) {
      for (const fx of layer.effects) {
        compEffects[fx.matchName] = (compEffects[fx.matchName] || 0) + 1;
        effectHistogram[fx.matchName] = (effectHistogram[fx.matchName] || 0) + 1;
      }
    }

    const ccLayers = layers.filter(
      (l) =>
        l.isAdjustment ||
        l.effects.some((fx) => CC_MATCH_PATTERNS.some((re) => re.test(fx.matchName))),
    );

    const masterFxLayers = layers.filter(
      (l) =>
        l.videoOn &&
        l.effects.some((fx) =>
          [
            "S_Flicker",
            "S_Vignette",
            "S_TimeWarpRGB",
            "BCC4Prism",
            "S_DissolveShake",
            "S_TimeSlice",
          ].includes(fx.matchName),
        ),
    );

    const cutCadence = detectCutCadence(layers, header.fps || 30);

    compositions.push({
      name,
      width: header.width,
      height: header.height,
      fps: header.fps,
      durationSec: header.durationSec,
      layerCount: layers.length,
      effectHistogram: compEffects,
      ccLayers: ccLayers.map((l) => ({
        index: l.index,
        name: l.name,
        timelineInSec: l.timelineInSec,
        outSec: l.outSec,
        videoOn: l.videoOn,
        effects: l.effects.map((e) => e.matchName),
        ...(l.mbLooksTools ? { mbLooksTools: l.mbLooksTools } : {}),
      })),
      masterFxLayers: masterFxLayers.map((l) => ({
        index: l.index,
        name: l.name,
        timelineInSec: l.timelineInSec,
        outSec: l.outSec,
        effects: l.effects.map((e) => e.matchName),
      })),
      cutCadence,
      layers,
    });
  }

  compositions.sort((a, b) => b.layerCount - a.layerCount);

  return {
    magic: `${magic}/${formType}`,
    bytes: buf.length,
    totalItems: items.length,
    compositionCount: compositions.length,
    effectHistogram,
    remotionMappingHints: summarizeRemotionHints(effectHistogram),
    compositions,
  };
}

export function formatAepMarkdownSummary(analysis, inputLabel = "project.aep") {
  const lines = [
    `# AEP Analysis Report: \`${inputLabel}\``,
    "",
    `- **Format:** \`${analysis.magic}\` (${analysis.bytes} bytes)`,
    `- **Items:** ${analysis.totalItems} | **Compositions:** ${analysis.compositionCount}`,
    "",
    "## Top Effects and Remotion Mapping",
    "",
    "| AE Effect | Count | Remotion Equivalent |",
    "| --- | ---: | --- |",
  ];

  const sortedEffects = Object.entries(analysis.effectHistogram)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25);

  for (const [fx, cnt] of sortedEffects) {
    lines.push(`| \`${fx}\` | ${cnt} | ${MASTER_FX_MAP[fx] ?? "-"} |`);
  }

  lines.push("", "## Key Compositions", "");
  for (const comp of analysis.compositions.slice(0, 6)) {
    lines.push(
      `### \`${comp.name}\` (${comp.width}x${comp.height} @ ${comp.fps}fps, ${comp.durationSec}s, ${comp.layerCount} layers)`,
    );
    if (comp.ccLayers.length > 0 && comp.layerCount <= 20) {
      lines.push("", "**CC / Adjustment Stack:**");
      for (const l of comp.ccLayers) {
        const mb = l.mbLooksTools ? ` [MB Looks: ${l.mbLooksTools.join(", ")}]` : "";
        lines.push(
          `- L${l.index} [${l.timelineInSec}s..${l.outSec}s] vid=${l.videoOn ? "ON" : "OFF"}: ${l.effects.join(" + ")}${mb}`,
        );
      }
    }
    if (comp.masterFxLayers.length > 0) {
      lines.push("", "**Master FX Layers (video=ON):**");
      for (const l of comp.masterFxLayers.slice(0, 12)) {
        lines.push(
          `- L${l.index} [${l.timelineInSec}s..${l.outSec}s]: ${l.effects.join(" + ")}`,
        );
      }
    }
    if (comp.cutCadence.length > 1) {
      lines.push("", `**Detected Cut Cadence (${comp.cutCadence.length} named cuts, first 24):**`);
      const sample = comp.cutCadence
        .slice(0, 24)
        .map((c) => `${c.timeSec}s(${c.spanFrames ?? "?"}f)`)
        .join(" -> ");
      lines.push(`- ${sample}`);
    }
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
}

export function analyzeAepFile(inputPath, opts = {}) {
  const resolved = path.resolve(inputPath);
  if (!existsSync(resolved)) {
    throw new Error(`AEP file not found: ${resolved}`);
  }
  const buf = readFileSync(resolved);
  const analysis = parseAepBuffer(buf, opts);
  return {
    input: path.relative(process.cwd(), resolved).replace(/\\/g, "/"),
    ...analysis,
  };
}

function printUsage() {
  console.log(`Usage:
  pnpm run analyze:aep -- --input <references/project.aep> [options]

Options:
  --input <path>        After Effects .aep project file (required)
  --comp <name>         Filter output to a single composition name
  --out <path>          Output JSON file path (default: out/aep-analysis/<slug>.json)
  --no-md               Skip writing sibling Markdown summary (.md)
  -h, --help            Show this help message`);
}

function parseCliArgs(rawArgs) {
  const argv = [...rawArgs];
  if (argv[0] === "--") argv.shift();

  const opts = {
    input: undefined,
    compName: undefined,
    out: undefined,
    writeMd: true,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for flag ${arg}`);
      }
      i += 1;
      return argv[i];
    };

    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--no-md") opts.writeMd = false;
    else if (arg === "--input") opts.input = nextValue();
    else if (arg === "--comp") opts.compName = nextValue();
    else if (arg === "--out") opts.out = nextValue();
    else throw new Error(`Unknown argument: ${arg}`);
  }

  return opts;
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      printUsage();
      process.exit(0);
    }
    if (!opts.input) {
      printUsage();
      throw new Error("--input <path> is required.");
    }

    const analysis = analyzeAepFile(opts.input, { compName: opts.compName });
    const slug = path
      .basename(opts.input, path.extname(opts.input))
      .replace(/[^a-zA-Z0-9_-]+/g, "_");
    const outJson = path.resolve(
      opts.out ?? path.join("out", "aep-analysis", `${slug}.json`),
    );
    mkdirSync(path.dirname(outJson), { recursive: true });
    writeFileSync(outJson, `${JSON.stringify(analysis, null, 2)}\n`, "utf8");

    let outMd = null;
    if (opts.writeMd) {
      outMd = outJson.replace(/\.json$/i, ".md");
      if (outMd === outJson) outMd = `${outJson}.md`;
      writeFileSync(outMd, formatAepMarkdownSummary(analysis, analysis.input), "utf8");
    }

    console.log(
      `Analyzed ${analysis.input} (${analysis.compositionCount} comps, ${analysis.totalItems} items)`,
    );
    for (const comp of analysis.compositions.slice(0, 5)) {
      console.log(
        `  - "${comp.name}": ${comp.width}x${comp.height} @ ${comp.fps}fps, ${comp.durationSec}s, ${comp.layerCount} layers, ${comp.cutCadence.length} named cuts`,
      );
    }
    console.log(`- json: ${outJson}`);
    if (outMd) console.log(`- md:   ${outMd}`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
