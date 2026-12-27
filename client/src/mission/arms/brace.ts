// The hands that take hold of an edge and push off it, in a climb and on a low ledge. The rules give the landing point
// and the progress, and the hands stay on that point as the camera turns.
import type { Projected } from '../render/g.ts';
import type { Player } from '../run.ts';
import type { Edges } from '../scene/screen.ts';
import { drawHands, showing, type Hands } from './hands.ts';
import { clamp } from './painter.ts';

/** How much of its arms a picture has under the foot of the screen, in texels. Raised by more, it would show where they
 *  end. */
const spare = 42;

export function brace(
  ctx: OffscreenCanvasRenderingContext2D,
  { kind, tick }: NonNullable<Player['motion']>,
  point: Projected,
  hands: Hands,
  edge: Edges,
) {
  if ((kind !== 'climb' && kind !== 'mantle') || point.depth <= 0.04) return;
  const i = showing(hands, kind, tick);
  // The edge can leave the screen before the hands let go of it, so they never follow it all the way out.
  const across = clamp((point.x - 384 - edge.x) / 4, -65, 65),
    held = clamp((point.y - edge.h + 216) / 4, -32, 31) - hands.table[kind].sill[i]!,
    down = Math.max(held, -spare);
  drawHands(ctx, hands, kind, i, 384 + edge.x + 4 * Math.round(across), edge.h - 216 + 4 * Math.round(down));
}
