// The probe's placeholder look and framing: not game design, and not art direction. The probe is the one body the
// rules move until the owner sets what is in the world and how things move; every player has one, moved by their
// input. Every colour and size the drawing uses is here, and how the view follows the player's own probe, each a
// placeholder until the owner sets how the game looks.
import type { Look } from '../gpu/renderer.ts';

/** Placeholder look, not art direction: a near-black ground, a light grey disc 8 CSS pixels across its radius, and a
 *  world unit of 32 CSS pixels, so a probe at its top speed crosses a screen in a few seconds. */
export const PLACEHOLDER_LOOK: Look = {
  ground: [0.02, 0.02, 0.04],
  marker: [0.85, 0.85, 0.85],
  markerRadius: 8,
  unit: 32,
};

/** Placeholder framing, not art direction: the view follows the player's own probe, closing all but 1/e of the way
 *  to it in this many seconds, so a probe that moves is seen to move before the view catches it up. */
export const PLACEHOLDER_FRAMING = { followSeconds: 0.5 } as const;
