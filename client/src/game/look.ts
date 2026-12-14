// The game page's placeholder look and framing: not game design, and not art direction. Each player's body is drawn
// from above as a disc where its feet stand, north up, until the owner sets how the game looks. Every colour and size
// the drawing uses is here, and how the view follows the player's own body, each a placeholder.
import type { Look } from '../gpu/renderer.ts';

/** Placeholder look, not art direction: a near-black ground, a light grey disc 8 CSS pixels across its radius, and a
 *  metre of 32 CSS pixels. */
export const PLACEHOLDER_LOOK: Look = {
  ground: [0.02, 0.02, 0.04],
  marker: [0.85, 0.85, 0.85],
  markerRadius: 8,
  unit: 32,
};

/** Placeholder framing, not art direction: the view follows the player's own body, closing all but 1/e of the way
 *  to it in this many seconds, so a body that moves is seen to move before the view catches it up. */
export const PLACEHOLDER_FRAMING = { followSeconds: 0.5 } as const;
