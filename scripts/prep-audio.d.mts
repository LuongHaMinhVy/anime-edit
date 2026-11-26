import type {
  AudioSection,
  BeatMarker,
  BeatsData,
  SupportedFps,
} from "../src/engine/types.ts";

export interface AudioAnalysisResult {
  bpmEstimate: number;
  energy: number[];
  bass: number[];
  beats: BeatMarker[];
  sections: AudioSection[];
}

export function analyzeAudioSamples(
  bassSamples: Float32Array,
  fullSamples: Float32Array,
  fps: SupportedFps,
  totalFrames: number,
  sampleRate?: number,
): AudioAnalysisResult;

export function prepAudio(options: {
  input: string;
  slug: string;
  fps?: SupportedFps;
  startSec?: number;
  durationSec?: number;
  repoRoot?: string;
}): BeatsData;
