// The hands that throw a frag or a beacon. The rules own the timing, and once a hand lets go the world draws what it
// threw.
import { callClock } from '../ordnance/clock.ts';
import type { Edges } from '../scene/screen.ts';
import { fragClock } from '../../platform/itemFacts.ts';
import { ease, mix } from '../scene/shared.ts';
import type { Lean } from './bladeAtlas.ts';
import { drawHands, showing, type Hands, type Throw } from './hands.ts';

/** How the picture `age` seconds into the throw `thrown` leans the view. */
export const throwLean = (hands: Hands, thrown: Throw, age: number): Lean | undefined =>
  hands.table[thrown].lean[showing(hands, thrown, age * 1000)];

/** Draws the hands `age` seconds into the throw `thrown`. */
export function drawThrow(
  ctx: OffscreenCanvasRenderingContext2D,
  e: Edges,
  hands: Hands,
  thrown: Throw,
  age: number,
): void {
  // On a taller screen the hands come up from its foot, and are level with the eye as they let go, where the rules
  // have the throw leave them.
  const since = age - (thrown === 'frag' ? fragClock : callClock).release;
  const level = ease((since + 0.24) / 0.14) * (1 - ease((since - 0.1) / 0.16));
  const y = Math.round(mix(e.h - 216, 216 + e.y, level));
  drawHands(ctx, hands, thrown, showing(hands, thrown, age * 1000), 384 + e.x, y);
}
