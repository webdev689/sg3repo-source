// A reach, grip and push from the same skin or mechanical hand as the throw. The room supplies the
// landing point and progress. Projection follows the camera, even during a turn away from the sill.
import type { Projected } from '../render/g.ts';
import type { Player } from '../run.ts';
import type { Edges } from '../scene/screen.ts';
import { clamp } from './painter.ts';
import { page } from './sheets.ts';
import { grabDuration } from './traversal.ts';

// A wider native cel keeps a loaded elbow from ending at the 16:9 boundary on ultrawide displays.
const cel = page(384, 128);
function ease(time: number) {
  const u = clamp(time);
  return u * u * (3 - 2 * u);
}

export function brace(
  ctx: OffscreenCanvasRenderingContext2D,
  motion: NonNullable<Player['motion']>,
  point: Projected,
  hands: OffscreenCanvas[],
  edge: Edges,
) {
  const tick = motion.tick;
  const high = motion.kind === 'climb';
  const duration = grabDuration(motion);
  if (tick < 2 || tick >= duration - 6 || point.depth <= 0.04) return;
  cel.clearRect(0, 0, 384, 128);
  // Turn the thumb over the top edge. The off hand catches first while the weapon goes down.
  // The near edge can run below the screen before the elbows finish extending.
  const width = clamp(point.k * 0.057, 22, 35);
  const center = 192 + 0.25 * clamp(point.x - 384 - edge.x, -260, 260);
  const top = clamp((point.y + 432 - edge.h) / 4, 22, 85);
  for (const side of [-1, 1]) {
    const lag = side > 0 ? 3 : 0;
    const reach = ease((tick - 1 - lag) / (high ? 8 : 5));
    const push = ease((tick + lag - (high ? 25 : 10)) / (high ? 17 : 12));
    const contact = reach * (1 - push);
    if (contact <= 0) continue;
    const closed = ease((tick - lag - (high ? 8 : 5)) / 4);
    const source = hands[closed < 0.25 ? 0 : closed < 0.9 ? 1 : 3]!;
    const scale = clamp(point.k / 520, 0.69, 0.91);
    const x = center + side * (width + 13 * (1 - contact));
    const y = 160 + (top + closed * 8 - 140) * contact;
    cel.save();
    cel.translate(Math.round(x), Math.round(y));
    cel.scale(-side * scale, scale);
    cel.rotate(-0.32 + closed * 0.17 + push * 0.1);
    cel.drawImage(source, -210, -52);
    cel.restore();
  }
  ctx.drawImage(cel.canvas, -384, -80, 1536, 512);
}
