// The probe and its placeholder look: not game design, and not art direction. The probe is the one body the game holds
// until the owner sets what is in the world; it stands at the world's centre so the drawing can be seen end to end,
// and the part that brings the room and prediction moves it by the player's input. Every colour and size the drawing
// uses is here, each a placeholder until the owner sets how the game looks.
import type { Body, Look } from '../gpu/renderer.ts';

/** A new probe, at the world's centre. */
export const newProbe = (): Body => ({ x: 0, y: 0 });

/** Placeholder look, not art direction: a near-black ground, a light grey disc 8 CSS pixels across its radius, and a
 *  world unit of one CSS pixel. */
export const PLACEHOLDER_LOOK: Look = {
  ground: [0.02, 0.02, 0.04],
  marker: [0.85, 0.85, 0.85],
  markerRadius: 8,
  unit: 1,
};
