import type { StylePackConfig, StylePackId } from "../engine/types.ts";
import { AE_FLOW_OVERDRIVE_STYLE } from "./ae-flow-overdrive.ts";
import { CINEMATIC_TYPO_STYLE } from "./cinematic-typo.ts";
import { HARD_BEAT_IMPACT_STYLE } from "./hard-beat-impact.ts";
import { POP_SPIN_BOUNCE_STYLE } from "./pop-spin-bounce.ts";
import { SOFT_GLAZE_FLOW_STYLE } from "./soft-glaze-flow.ts";
import { VELOCITY_FLOW_STYLE } from "./velocity-flow.ts";

export const STYLE_PACKS: Record<StylePackId, StylePackConfig> = {
  "velocity-flow": VELOCITY_FLOW_STYLE,
  "hard-beat-impact": HARD_BEAT_IMPACT_STYLE,
  "cinematic-typo": CINEMATIC_TYPO_STYLE,
  "ae-flow-overdrive": AE_FLOW_OVERDRIVE_STYLE,
  "soft-glaze-flow": SOFT_GLAZE_FLOW_STYLE,
  "pop-spin-bounce": POP_SPIN_BOUNCE_STYLE,
};

/**
 * Resolves a registered style pack by id, throwing an explicit error if unknown.
 */
export function getStylePack(id: StylePackId): StylePackConfig {
  const pack = STYLE_PACKS[id];
  if (!pack) {
    throw new Error(
      `Unknown style pack "${String(id)}". Available packs: ${Object.keys(STYLE_PACKS).join(", ")}`,
    );
  }
  return pack;
}

export {
  VELOCITY_FLOW_STYLE,
  HARD_BEAT_IMPACT_STYLE,
  CINEMATIC_TYPO_STYLE,
  AE_FLOW_OVERDRIVE_STYLE,
  SOFT_GLAZE_FLOW_STYLE,
  POP_SPIN_BOUNCE_STYLE,
};
