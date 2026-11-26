import type React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { BeatCameraRig, sampleBeatCamera } from "../engine/BeatCameraRig.tsx";
import { FocalCrop } from "../engine/FocalCrop.tsx";
import { AnimeCCSvgDefs } from "../engine/fx/AnimeCCFilter.tsx";
import { FxStack } from "../engine/fx/FxStack.tsx";
import { TextOverlayLayer } from "../engine/text/TextOverlayLayer.tsx";
import { applyEasing } from "../engine/timing.ts";
import type {
  ColorGradeTokens,
  EditShot,
  EditTimeline,
  FxEvent,
} from "../engine/types.ts";
import { getStylePack } from "../styles/index.ts";

function shotSeed(baseSeed: number, shotId: string): number {
  let acc = baseSeed >>> 0;
  for (let i = 0; i < shotId.length; i++) {
    acc = (Math.imul(acc, 31) + shotId.charCodeAt(i)) >>> 0;
  }
  return acc;
}

export const AnimeEdit: React.FC<EditTimeline> = (timeline) => {
  const frame = useCurrentFrame();
  const { meta, audio, shots, fxTrack, textTrack } = timeline;
  const stylePack = getStylePack(meta.style);
  const sortedShots = [...shots].sort((a, b) => a.startFrame - b.startFrame);

  const audioVolume = (f: number): number => {
    const base = audio.volume ?? 0.92;
    let factor = 1;
    if (audio.fadeInFrames > 0 && f < audio.fadeInFrames) {
      factor *= Math.max(0, f / audio.fadeInFrames);
    }
    if (
      audio.fadeOutFrames > 0 &&
      f > meta.durationFrames - audio.fadeOutFrames
    ) {
      const remaining = Math.max(0, meta.durationFrames - f);
      factor *= Math.min(1, remaining / audio.fadeOutFrames);
    }
    return base * factor;
  };

  const activeIndex = sortedShots.findIndex(
    (s) => frame >= s.startFrame && frame < s.endFrame,
  );
  const activeShot: EditShot | null =
    activeIndex >= 0 ? sortedShots[activeIndex] : null;
  const prevShot: EditShot | null =
    activeIndex > 0 ? sortedShots[activeIndex - 1] : null;

  const isInOverlapTransition = Boolean(
    activeShot &&
      prevShot &&
      prevShot.endFrame === activeShot.startFrame &&
      activeShot.transitionIn.type !== "hard-cut" &&
      activeShot.transitionIn.durationFrames > 0 &&
      frame - activeShot.startFrame < activeShot.transitionIn.durationFrames,
  );

  // Include implicit flash FX for shots whose transitionIn.type === "flash"
  const transitionFlashEvents: FxEvent[] = sortedShots
    .filter(
      (s) => s.transitionIn.type === "flash" && s.transitionIn.durationFrames > 0,
    )
    .map((s) => ({
      id: `tr-flash-${s.id}`,
      startFrame: s.startFrame,
      endFrame: s.startFrame + s.transitionIn.durationFrames,
      type: "flash",
      params: { opacity: 0.78, color: "#ffffff" },
    }));

  const combinedFxTrack = [...(fxTrack ?? []), ...transitionFlashEvents];

  // Full-frame SVG RGB chromatic aberration when any active rgb-split event requests it
  const activeChroma = combinedFxTrack
    .filter(
      (ev) =>
        ev.type === "rgb-split" &&
        frame >= ev.startFrame &&
        frame < ev.endFrame &&
        ev.params?.fullFrame !== false,
    )
    .reduce(
      (acc, ev) => {
        const dur = Math.max(1, ev.endFrame - ev.startFrame);
        const local = frame - ev.startFrame;
        const maxOffset =
          typeof ev.params?.offsetPx === "number" ? ev.params.offsetPx : 8;
        const isPersistent = ev.params?.mode === "persistent";
        const strength = isPersistent
          ? 1
          : 1 - applyEasing(dur > 1 ? local / (dur - 1) : 0, "expoOut");
        const shiftX = maxOffset * strength;
        const shiftY =
          (typeof ev.params?.offsetYPx === "number" ? ev.params.offsetYPx : 0) *
          strength;
        return {
          x: Math.max(acc.x, shiftX),
          y: Math.max(acc.y, shiftY),
        };
      },
      { x: 0, y: 0 },
    );
  const hasFullChroma = activeChroma.x > 0.3 || activeChroma.y > 0.3;
  const chromaFilterId = `chroma-split-${frame}`;

  const activeGrayscale = activeShot?.gradeOverride?.grayscale ?? 0;
  const activeGlow = Math.min(
    1,
    Math.max(0, activeShot?.gradeOverride?.glow ?? stylePack.grade.glow ?? 0),
  );
  const activeShadowCrush = Math.min(
    0.7,
    Math.max(0, activeShot?.gradeOverride?.shadowCrush ?? stylePack.grade.shadowCrush ?? 0),
  );
  const hasOpticalCC = activeGlow > 0.02 || activeShadowCrush > 0.02;
  const glowFilterId = `deep-glow-${frame}`;
  const shotLayerFilters = [
    ...(hasOpticalCC ? [`url(#${glowFilterId})`] : []),
    ...(hasFullChroma ? [`url(#${chromaFilterId})`] : []),
    ...(activeGrayscale > 0
      ? [`grayscale(${Math.min(1, activeGrayscale).toFixed(2)})`]
      : []),
  ];

  const gammaExp = (1 + activeShadowCrush * 0.72).toFixed(3);
  const ccAmp = (1 + activeShadowCrush * 0.14).toFixed(3);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000000", overflow: "hidden" }}>
      {hasOpticalCC ? (
        <svg
          width="0"
          height="0"
          style={{ position: "absolute", pointerEvents: "none" }}
        >
          <defs>
            <filter
              id={glowFilterId}
              x="-12%"
              y="-12%"
              width="124%"
              height="124%"
              colorInterpolationFilters="sRGB"
            >
              {/* Glossy S-curve shadow crush so washed-out anime blacks turn deep ink */}
              <feComponentTransfer in="SourceGraphic" result="graded">
                <feFuncR type="gamma" amplitude={ccAmp} exponent={gammaExp} offset="0" />
                <feFuncG type="gamma" amplitude={ccAmp} exponent={gammaExp} offset="0" />
                <feFuncB type="gamma" amplitude={ccAmp} exponent={gammaExp} offset="0" />
              </feComponentTransfer>
              {activeGlow > 0.02 ? (
                <>
                  {/* Extract luminous highlights for optical Deep Glow */}
                  <feComponentTransfer in="graded" result="highlights">
                    <feFuncR
                      type="linear"
                      slope={(1.35 + activeGlow * 0.5).toFixed(2)}
                      intercept={(-0.44).toFixed(2)}
                    />
                    <feFuncG
                      type="linear"
                      slope={(1.35 + activeGlow * 0.5).toFixed(2)}
                      intercept={(-0.44).toFixed(2)}
                    />
                    <feFuncB
                      type="linear"
                      slope={(1.35 + activeGlow * 0.5).toFixed(2)}
                      intercept={(-0.44).toFixed(2)}
                    />
                  </feComponentTransfer>
                  <feGaussianBlur
                    in="highlights"
                    stdDeviation={(10 + activeGlow * 14).toFixed(1)}
                    result="softHalo"
                  />
                  <feComponentTransfer in="softHalo" result="scaledHalo">
                    <feFuncR type="linear" slope={(0.35 + activeGlow * 0.55).toFixed(2)} />
                    <feFuncG type="linear" slope={(0.32 + activeGlow * 0.5).toFixed(2)} />
                    <feFuncB type="linear" slope={(0.38 + activeGlow * 0.58).toFixed(2)} />
                  </feComponentTransfer>
                  <feBlend in="graded" in2="scaledHalo" mode="screen" />
                </>
              ) : null}
            </filter>
          </defs>
        </svg>
      ) : null}
      {hasFullChroma ? (
        <svg
          width="0"
          height="0"
          style={{ position: "absolute", pointerEvents: "none" }}
        >
          <defs>
            <filter
              id={chromaFilterId}
              x="-10%"
              y="-10%"
              width="120%"
              height="120%"
              colorInterpolationFilters="sRGB"
            >
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="rChan"
              />
              <feOffset
                in="rChan"
                dx={activeChroma.x.toFixed(2)}
                dy={activeChroma.y.toFixed(2)}
                result="rShift"
              />
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="gChan"
              />
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="bChan"
              />
              <feOffset
                in="bChan"
                dx={(-activeChroma.x).toFixed(2)}
                dy={(-activeChroma.y).toFixed(2)}
                result="bShift"
              />
              <feBlend in="rShift" in2="gChan" mode="screen" result="rg" />
              <feBlend in="rg" in2="bShift" mode="screen" />
            </filter>
          </defs>
        </svg>
      ) : null}

      {/* Layer 1: Audio & SFX */}
      {audio.src ? (
        <Audio src={staticFile(audio.src)} volume={audioVolume} />
      ) : null}
      {(audio.sfx ?? []).map((sfxItem) => (
        <Sequence
          key={sfxItem.id}
          from={sfxItem.startFrame}
          durationInFrames={Math.max(1, meta.durationFrames - sfxItem.startFrame)}
        >
          <Audio src={staticFile(sfxItem.src)} volume={sfxItem.volume} />
        </Sequence>
      ))}

      {/* Layers 2 & 3: Video Shot Stack + BeatCameraRig */}
      <AbsoluteFill
        style={{
          zIndex: 10,
          filter: shotLayerFilters.length > 0 ? shotLayerFilters.join(" ") : undefined,
        }}
      >
        {isInOverlapTransition && prevShot && activeShot ? (
          <Sequence
            key={`out-${prevShot.id}`}
            from={prevShot.startFrame}
            durationInFrames={
              prevShot.endFrame -
              prevShot.startFrame +
              activeShot.transitionIn.durationFrames
            }
          >
            <BeatCameraRig
              zIndex={1}
              filterKey={`out-${prevShot.id}-${frame}`}
              sample={sampleBeatCamera({
                localFrame: frame - prevShot.startFrame,
                durationFrames: prevShot.endFrame - prevShot.startFrame,
                fps: meta.fps,
                seed: shotSeed(meta.seed, prevShot.id),
                width: meta.width,
                camera: prevShot.camera,
                transitionIn: prevShot.transitionIn,
                outgoingTransition: activeShot.transitionIn,
                outgoingLocalFrame: frame - activeShot.startFrame,
              })}
            >
              <FocalCrop
                shot={prevShot}
                localFrame={frame - prevShot.startFrame}
                durationFrames={prevShot.endFrame - prevShot.startFrame}
                viewportWidth={meta.width}
                viewportHeight={meta.height}
              />
            </BeatCameraRig>
          </Sequence>
        ) : null}

        {activeShot ? (
          <Sequence
            key={activeShot.id}
            from={activeShot.startFrame}
            durationInFrames={activeShot.endFrame - activeShot.startFrame}
          >
            <BeatCameraRig
              zIndex={2}
              filterKey={`in-${activeShot.id}-${frame}`}
              sample={sampleBeatCamera({
                localFrame: frame - activeShot.startFrame,
                durationFrames: activeShot.endFrame - activeShot.startFrame,
                fps: meta.fps,
                seed: shotSeed(meta.seed, activeShot.id),
                width: meta.width,
                camera: activeShot.camera,
                transitionIn: activeShot.transitionIn,
              })}
            >
              <FocalCrop
                shot={activeShot}
                localFrame={frame - activeShot.startFrame}
                durationFrames={activeShot.endFrame - activeShot.startFrame}
                viewportWidth={meta.width}
                viewportHeight={meta.height}
              />
            </BeatCameraRig>
          </Sequence>
        ) : null}
      </AbsoluteFill>

      {/* Layer 4: FX & Color Grade */}
      <FxStack
        frame={frame}
        fps={meta.fps}
        style={stylePack}
        fxTrack={combinedFxTrack}
        activeGradeOverride={activeShot?.gradeOverride}
      />

      {/* Layer 5: Kinetic Text Overlay */}
      <TextOverlayLayer
        frame={frame}
        fps={meta.fps}
        aspect={meta.aspect}
        width={meta.width}
        height={meta.height}
        style={stylePack}
        textTrack={textTrack ?? []}
      />
    </AbsoluteFill>
  );
};
