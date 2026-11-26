import type React from "react";
import { AbsoluteFill } from "remotion";
import type {
  ColorGradeTokens,
  FxEvent,
  StylePackConfig,
  SupportedFps,
} from "../types.ts";
import { ColorGradeLayer } from "./ColorGradeLayer.tsx";
import { getFxPass } from "./registry.ts";

export interface FxStackProps {
  frame: number;
  fps: SupportedFps;
  style: StylePackConfig;
  fxTrack: FxEvent[];
  activeGradeOverride?: Partial<ColorGradeTokens>;
}

export const FxStack: React.FC<FxStackProps> = ({
  frame,
  fps,
  style,
  fxTrack,
  activeGradeOverride,
}) => {
  const activeEvents = fxTrack.filter(
    (ev) => frame >= ev.startFrame && frame < ev.endFrame,
  );

  return (
    <AbsoluteFill style={{ zIndex: 20, pointerEvents: "none" }}>
      <ColorGradeLayer
        grade={style.grade}
        override={activeGradeOverride}
        frame={frame}
      />
      {activeEvents.map((ev) => {
        const PassComponent = getFxPass(ev.type);
        if (!PassComponent) {
          return null;
        }
        return (
          <PassComponent
            key={ev.id}
            frame={frame}
            localFrame={frame - ev.startFrame}
            durationFrames={Math.max(1, ev.endFrame - ev.startFrame)}
            fps={fps}
            params={ev.params ?? {}}
            style={style}
          />
        );
      })}
    </AbsoluteFill>
  );
};
