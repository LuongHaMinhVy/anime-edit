import type React from "react";
import { OffthreadVideo, staticFile } from "remotion";
import type { FxPassProps } from "./registry.ts";

export const VideoOverlayFX: React.FC<FxPassProps> = ({ params }) => {
  const src = typeof params.src === "string" ? params.src : "";
  if (!src) {
    return null;
  }
  const opacity =
    typeof params.opacity === "number" ? Math.min(1, Math.max(0, params.opacity)) : 0.45;
  const blendMode =
    typeof params.blendMode === "string"
      ? (params.blendMode as React.CSSProperties["mixBlendMode"])
      : "screen";

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity,
        mixBlendMode: blendMode,
      }}
    >
      <OffthreadVideo
        src={staticFile(src)}
        muted
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    </div>
  );
};
