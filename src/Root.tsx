import type React from "react";
import { Composition } from "remotion";
import { AnimeEdit } from "./compositions/AnimeEdit.tsx";
import { ASPECT_DIMENSIONS } from "./engine/timing.ts";
import type { AspectPreset, EditTimeline } from "./engine/types.ts";

function createDefaultTimeline(aspect: AspectPreset): EditTimeline {
  const { width, height } = ASPECT_DIMENSIONS[aspect];
  return {
    meta: {
      slug: "preview",
      title: "Anime Edit Preview",
      style: "hard-beat-impact",
      aspect,
      width,
      height,
      fps: 30,
      durationFrames: 90,
      seed: 1,
    },
    audio: {
      src: "",
      volume: 0.92,
      fadeInFrames: 0,
      fadeOutFrames: 0,
      sfx: [],
    },
    shots: [],
    fxTrack: [],
    textTrack: [],
  };
}

function resolveMetadata(fallbackAspect: AspectPreset) {
  return ({ props }: { props: EditTimeline }) => {
    const fallback = ASPECT_DIMENSIONS[fallbackAspect];
    return {
      width: props.meta?.width || fallback.width,
      height: props.meta?.height || fallback.height,
      fps: props.meta?.fps || 30,
      durationInFrames: Math.max(1, props.meta?.durationFrames || 90),
    };
  };
}

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="AnimeEditVertical"
        component={AnimeEdit as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={createDefaultTimeline("9:16") as unknown as Record<string, unknown>}
        calculateMetadata={resolveMetadata("9:16") as unknown as never}
      />
      <Composition
        id="AnimeEditWide"
        component={AnimeEdit as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={90}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={createDefaultTimeline("16:9") as unknown as Record<string, unknown>}
        calculateMetadata={resolveMetadata("16:9") as unknown as never}
      />
      <Composition
        id="AnimeEditClassic"
        component={AnimeEdit as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={90}
        fps={30}
        width={1440}
        height={1080}
        defaultProps={createDefaultTimeline("4:3") as unknown as Record<string, unknown>}
        calculateMetadata={resolveMetadata("4:3") as unknown as never}
      />
      <Composition
        id="AnimeEditSquare"
        component={AnimeEdit as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={createDefaultTimeline("1:1") as unknown as Record<string, unknown>}
        calculateMetadata={resolveMetadata("1:1") as unknown as never}
      />
      <Composition
        id="AnimeEditPortrait"
        component={AnimeEdit as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1350}
        defaultProps={createDefaultTimeline("4:5") as unknown as Record<string, unknown>}
        calculateMetadata={resolveMetadata("4:5") as unknown as never}
      />
      <Composition
        id="AnimeEditTallPortrait"
        component={AnimeEdit as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1440}
        defaultProps={createDefaultTimeline("3:4") as unknown as Record<string, unknown>}
        calculateMetadata={resolveMetadata("3:4") as unknown as never}
      />
    </>
  );
};
