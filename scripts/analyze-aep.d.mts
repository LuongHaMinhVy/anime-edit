export interface AepEffectParam {
  matchName: string;
  keyframes: number;
  values: number[];
}

export interface AepLayerEffect {
  matchName: string;
  displayName?: string;
  params: AepEffectParam[];
}

export interface AepLayerInfo {
  index: number;
  name: string;
  sourceName: string;
  sourceId: number;
  inSec: number;
  startSec: number;
  outSec: number;
  timelineInSec: number;
  flagsHex: string;
  videoOn: boolean;
  isAdjustment: boolean;
  effects: AepLayerEffect[];
  mbLooksTools?: string[];
}

export interface AepCutPoint {
  timeSec: number;
  frameAtFps: number;
  sourceName: string;
  layerIndex: number;
  spanSec: number | null;
  spanFrames: number | null;
}

export interface AepCompositionSummary {
  name: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  layerCount: number;
  effectHistogram: Record<string, number>;
  ccLayers: Array<{
    index: number;
    name: string;
    timelineInSec: number;
    outSec: number;
    videoOn: boolean;
    effects: string[];
    mbLooksTools?: string[];
  }>;
  masterFxLayers: Array<{
    index: number;
    name: string;
    timelineInSec: number;
    outSec: number;
    effects: string[];
  }>;
  cutCadence: AepCutPoint[];
  layers: AepLayerInfo[];
}

export interface AepAnalysisReport {
  input?: string;
  magic: string;
  bytes: number;
  totalItems: number;
  compositionCount: number;
  effectHistogram: Record<string, number>;
  remotionMappingHints: Array<{
    aeEffect: string;
    count: number;
    remotionTarget: string;
  }>;
  compositions: AepCompositionSummary[];
}

export function parseAepBuffer(
  buf: Buffer,
  opts?: { compName?: string },
): AepAnalysisReport;

export function analyzeAepFile(
  inputPath: string,
  opts?: { compName?: string },
): AepAnalysisReport;

export function formatAepMarkdownSummary(
  analysis: AepAnalysisReport,
  inputLabel?: string,
): string;
