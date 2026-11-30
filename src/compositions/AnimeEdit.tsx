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
import {
  computeTimeSliceBands,
  type TimeSliceOrientation,
} from "../engine/fx/TimeSliceFX.tsx";
import { resolveTimeWarpRgbParams } from "../engine/fx/TimeWarpRgbFX.tsx";
import { resolveMagicBulletGrade } from "../engine/fx/MagicBulletConfig.ts";
import { sampleTwitchOffset } from "../engine/fx/TwitchFX.tsx";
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

  const renderShotStackAtFrame = (
    rawSampleFrame: number,
    keyPrefix: string,
    isTemporalSample: boolean,
  ): React.ReactNode => {
    const sampleFrame = Math.max(
      0,
      Math.min(meta.durationFrames - 1, Math.round(rawSampleFrame)),
    );
    let idx = sortedShots.findIndex(
      (s) => sampleFrame >= s.startFrame && sampleFrame < s.endFrame,
    );
    let effectiveFrame = sampleFrame;
    if (idx < 0 && isTemporalSample && activeIndex >= 0) {
      // Never drop a temporal RGB/TimeSlice channel to black when stepping into an outro gap
      idx = activeIndex;
      effectiveFrame = frame;
    }
    const shot: EditShot | null = idx >= 0 ? sortedShots[idx] : null;
    const prev: EditShot | null = idx > 0 ? sortedShots[idx - 1] : null;
    const next: EditShot | null =
      idx >= 0 && idx + 1 < sortedShots.length ? sortedShots[idx + 1] : null;

    if (!shot) {
      return null;
    }

    const nextContiguousTransition =
      next && next.startFrame === shot.endFrame ? next.transitionIn : undefined;

    // Only keep prevShot underneath for transparent crossfades; whip/zoom use opaque S_BlurMoCurves handoff
    const inOverlap = Boolean(
      prev &&
        prev.endFrame === shot.startFrame &&
        shot.transitionIn.type === "crossfade" &&
        shot.transitionIn.durationFrames > 0 &&
        effectiveFrame - shot.startFrame < shot.transitionIn.durationFrames,
    );

    return (
      <>
        {inOverlap && prev ? (
          <Sequence
            key={`${keyPrefix}-out-${prev.id}`}
            from={isTemporalSample ? frame : prev.startFrame}
            durationInFrames={
              isTemporalSample
                ? 1
                : prev.endFrame -
                  prev.startFrame +
                  shot.transitionIn.durationFrames
            }
          >
            <BeatCameraRig
              zIndex={1}
              filterKey={`${keyPrefix}-out-${prev.id}-${effectiveFrame}`}
              sample={sampleBeatCamera({
                localFrame: effectiveFrame - prev.startFrame,
                durationFrames: prev.endFrame - prev.startFrame,
                fps: meta.fps,
                seed: shotSeed(meta.seed, prev.id),
                width: meta.width,
                camera: prev.camera,
                transitionIn: prev.transitionIn,
                outgoingTransition: shot.transitionIn,
                outgoingLocalFrame: effectiveFrame - shot.startFrame,
              })}
            >
              <FocalCrop
                shot={prev}
                localFrame={effectiveFrame - prev.startFrame}
                durationFrames={prev.endFrame - prev.startFrame}
                viewportWidth={meta.width}
                viewportHeight={meta.height}
                explicitClipFrame={
                  isTemporalSample ? effectiveFrame - prev.startFrame : undefined
                }
              />
            </BeatCameraRig>
          </Sequence>
        ) : null}

        <Sequence
          key={`${keyPrefix}-in-${shot.id}`}
          from={isTemporalSample ? frame : shot.startFrame}
          durationInFrames={
            isTemporalSample ? 1 : shot.endFrame - shot.startFrame
          }
        >
          <BeatCameraRig
            zIndex={2}
            filterKey={`${keyPrefix}-in-${shot.id}-${effectiveFrame}`}
            sample={sampleBeatCamera({
              localFrame: effectiveFrame - shot.startFrame,
              durationFrames: shot.endFrame - shot.startFrame,
              fps: meta.fps,
              seed: shotSeed(meta.seed, shot.id),
              width: meta.width,
              camera: shot.camera,
              transitionIn: shot.transitionIn,
              nextTransition: nextContiguousTransition,
            })}
          >
            <FocalCrop
              shot={shot}
              localFrame={effectiveFrame - shot.startFrame}
              durationFrames={shot.endFrame - shot.startFrame}
              viewportWidth={meta.width}
              viewportHeight={meta.height}
              explicitClipFrame={
                isTemporalSample ? effectiveFrame - shot.startFrame : undefined
              }
            />
          </BeatCameraRig>
        </Sequence>
      </>
    );
  };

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

  // Legacy spatial full-frame RGB split (when not superseded by time-warp-rgb)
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

  // Active S_TimeWarpRGB event (temporal RGB channel offset + optional BCC4Prism)
  const activeTimeWarpEvent = combinedFxTrack.find(
    (ev) =>
      ev.type === "time-warp-rgb" &&
      frame >= ev.startFrame &&
      frame < ev.endFrame,
  );
  const timeWarp = activeTimeWarpEvent
    ? resolveTimeWarpRgbParams(
        activeTimeWarpEvent.params,
        frame - activeTimeWarpEvent.startFrame,
        Math.max(1, activeTimeWarpEvent.endFrame - activeTimeWarpEvent.startFrame),
      )
    : null;
  const hasTimeWarpRgb = Boolean(timeWarp?.active && activeShot);

  // Active S_TimeSlice event (temporal split-screen bands)
  const activeTimeSliceEvent = combinedFxTrack.find(
    (ev) =>
      ev.type === "time-slice" &&
      frame >= ev.startFrame &&
      frame < ev.endFrame,
  );
  const timeSliceBands = activeTimeSliceEvent
    ? computeTimeSliceBands(
        (activeTimeSliceEvent.params?.orientation === "vertical"
          ? "vertical"
          : "horizontal") as TimeSliceOrientation,
        typeof activeTimeSliceEvent.params?.slices === "number"
          ? activeTimeSliceEvent.params.slices
          : 2,
        typeof activeTimeSliceEvent.params?.spatialShiftPx === "number"
          ? activeTimeSliceEvent.params.spatialShiftPx
          : 14,
        typeof activeTimeSliceEvent.params?.frameOffset === "number"
          ? activeTimeSliceEvent.params.frameOffset
          : -3,
        typeof activeTimeSliceEvent.params?.phase === "number"
          ? activeTimeSliceEvent.params.phase
          : 0,
      ).filter((b) => b.isDisplaced)
    : [];

  // Active Video Copilot Twitch event (overscan-safe geometric slide/scale/blur + chroma boost)
  const activeTwitchEvent = combinedFxTrack.find(
    (ev) =>
      ev.type === "twitch" &&
      frame >= ev.startFrame &&
      frame < ev.endFrame,
  );
  const twitchSample = activeTwitchEvent
    ? sampleTwitchOffset(
        frame - activeTwitchEvent.startFrame,
        Math.max(1, activeTwitchEvent.endFrame - activeTwitchEvent.startFrame),
        activeTwitchEvent.params ?? {},
        meta.width,
      )
    : null;

  // Unified optical Anime CC grade (Unsharp Mask -> Shadow Crush -> Grayscale -> Deep Glow 2 -> Halation -> optional spatial chroma)
  const mergedGrade: ColorGradeTokens = {
    ...stylePack.grade,
    ...(activeShot?.gradeOverride ?? {}),
  };
  const effectiveChromaX = Math.max(
    activeChroma.x,
    twitchSample?.active ? twitchSample.rgbShiftPx : 0,
  );
  const effectiveChromaY = activeChroma.y;
  const resolvedMb = resolveMagicBulletGrade(mergedGrade);
  const hasOpticalCC =
    (mergedGrade.sharpen ?? 0) + (mergedGrade.pop ?? 0) * 0.45 > 0.01 ||
    (mergedGrade.shadowCrush ?? 0) > 0.01 ||
    resolvedMb.grayscale > 0.01 ||
    (mergedGrade.glow ?? mergedGrade.glowIntensity ?? 0) > 0.02 ||
    resolvedMb.halation > 0.02 ||
    resolvedMb.diffusion > 0.02 ||
    Math.abs(mergedGrade.temperature ?? 0) > 0.01 ||
    Math.abs(mergedGrade.tint ?? 0) > 0.01 ||
    Math.abs(mergedGrade.exposure ?? 0) > 0.01 ||
    (!hasTimeWarpRgb && (effectiveChromaX > 0.3 || effectiveChromaY > 0.3));

  const ccFilterId = `anime-cc-${frame}`;
  const twRedId = `tw-r-${frame}`;
  const twGreenId = `tw-g-${frame}`;
  const twBlueId = `tw-b-${frame}`;

  const renderVideoComposite = (
    sampleFrame: number,
    prefix: string,
    isTemporalBase: boolean,
  ): React.ReactNode => {
    if (!hasTimeWarpRgb || !timeWarp) {
      return renderShotStackAtFrame(sampleFrame, prefix, isTemporalBase);
    }
    return (
      <AbsoluteFill
        style={{ backgroundColor: "#000000", isolation: "isolate" }}
      >
        <AbsoluteFill style={{ filter: `url(#${twGreenId})` }}>
          {renderShotStackAtFrame(sampleFrame, `${prefix}-g`, isTemporalBase)}
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            filter: `url(#${twRedId})`,
            mixBlendMode: "screen",
          }}
        >
          {renderShotStackAtFrame(
            sampleFrame + timeWarp.redOffsetFrames,
            `${prefix}-r`,
            true,
          )}
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            filter: `url(#${twBlueId})`,
            mixBlendMode: "screen",
          }}
        >
          {renderShotStackAtFrame(
            sampleFrame + timeWarp.blueOffsetFrames,
            `${prefix}-b`,
            true,
          )}
        </AbsoluteFill>
      </AbsoluteFill>
    );
  };

  return (
    <AbsoluteFill style={{ backgroundColor: "#000000", overflow: "hidden" }}>
      {hasOpticalCC ? (
        <AnimeCCSvgDefs
          filterId={ccFilterId}
          grade={mergedGrade}
          chromaX={hasTimeWarpRgb ? 0 : effectiveChromaX}
          chromaY={hasTimeWarpRgb ? 0 : effectiveChromaY}
        />
      ) : null}

      {hasTimeWarpRgb && timeWarp ? (
        <svg
          width="0"
          height="0"
          style={{ position: "absolute", pointerEvents: "none" }}
        >
          <defs>
            <filter
              id={twRedId}
              x="-6%"
              y="-6%"
              width="112%"
              height="112%"
              colorInterpolationFilters="sRGB"
            >
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="rOnly"
              />
              {Math.abs(timeWarp.prismPx) > 0.1 ||
              Math.abs(timeWarp.prismYPx) > 0.1 ? (
                <feOffset
                  in="rOnly"
                  dx={timeWarp.prismPx.toFixed(2)}
                  dy={timeWarp.prismYPx.toFixed(2)}
                />
              ) : null}
            </filter>
            <filter id={twGreenId} colorInterpolationFilters="sRGB">
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
              />
            </filter>
            <filter
              id={twBlueId}
              x="-6%"
              y="-6%"
              width="112%"
              height="112%"
              colorInterpolationFilters="sRGB"
            >
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="bOnly"
              />
              {Math.abs(timeWarp.prismPx) > 0.1 ||
              Math.abs(timeWarp.prismYPx) > 0.1 ? (
                <feOffset
                  in="bOnly"
                  dx={(-timeWarp.prismPx).toFixed(2)}
                  dy={(-timeWarp.prismYPx).toFixed(2)}
                />
              ) : null}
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

      {/* Layers 2 & 3: Video Shot Stack + BeatCameraRig + TimeWarpRGB + TimeSlice + Twitch + Optical CC */}
      <AbsoluteFill
        style={{
          zIndex: 10,
          filter: [
            hasOpticalCC ? `url(#${ccFilterId})` : "",
            twitchSample?.active && twitchSample.blurPx > 0.2
              ? `blur(${twitchSample.blurPx.toFixed(2)}px)`
              : "",
          ]
            .filter(Boolean)
            .join(" ") || undefined,
          transformOrigin: "50% 50%",
          transform: twitchSample?.active
            ? `translate3d(${twitchSample.translateX.toFixed(1)}px, ${twitchSample.translateY.toFixed(1)}px, 0) scale(${twitchSample.scaleBoost.toFixed(4)})`
            : undefined,
        }}
      >
        {renderVideoComposite(frame, "main", false)}

        {timeSliceBands.map((band) => (
          <AbsoluteFill
            key={`ts-${band.index}`}
            style={{
              zIndex: 4,
              clipPath: band.clipPath,
              overflow: "hidden",
            }}
          >
            <AbsoluteFill
              style={{
                transformOrigin: "50% 50%",
                transform: `translate3d(${band.offsetXPx.toFixed(1)}px, ${band.offsetYPx.toFixed(1)}px, 0) scale(1.045)`,
              }}
            >
              {renderVideoComposite(
                frame + band.frameOffset,
                `ts-${band.index}`,
                true,
              )}
            </AbsoluteFill>
          </AbsoluteFill>
        ))}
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
