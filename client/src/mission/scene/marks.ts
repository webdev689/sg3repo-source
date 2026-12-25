// The four Foundries' marks, thrown up in light over the chart table as the commander comes to each.
import { insignia } from '../insignia.ts';
import { basis, project } from '../render/geometry.ts';
import type { Camera, Point } from '../render/g.ts';
import { ctx, edge, prefs } from './frame.ts';
import { sin } from './shared.ts';

/** Over the middle of the table, from port to starboard, and how large. */
const over = (i: number): Point => [(i - 1.5) * 0.82, 1.98, -11.35];
const SIZE = 0.62;
/** The table's glass, which they stand on. */
const GLASS = 1.02;

let pictures: Awaited<ReturnType<typeof insignia>> | undefined;
let asked = false;

/** Draws each as solid as `lit` says, 0 to 1, from the camera `c` at the mission's time `t`. */
export function marks(c: Camera, lit: readonly number[], t: number) {
  if (!asked) {
    asked = true;
    void insignia().then((found) => (pictures = found));
  }
  const lens = basis(c);
  for (const [i, k] of lit.entries()) {
    const mark = pictures?.[i],
      [x, y, z] = over(i);
    const at = project(c, lens, x, y, z, edge.w, edge.h);
    if (!mark || k <= 0 || at.depth <= 0.04) continue;
    const foot = project(c, lens, x, GLASS, z, edge.w, edge.h);
    const half = (SIZE * at.k * (0.9 + 0.1 * k)) / 2,
      flicker = prefs.steady ? 1 : 0.95 + 0.05 * sin(t * 23 + i * 5);
    ctx.save();
    ctx.globalAlpha = k * flicker;
    // The light it stands in, up from the glass.
    const beam = ctx.createLinearGradient(0, foot.y, 0, at.y - half);
    beam.addColorStop(0, '#7fe9ee4a');
    beam.addColorStop(1, '#7fe9ee00');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(foot.x - half * 0.3, foot.y);
    ctx.lineTo(at.x - half, at.y - half);
    ctx.lineTo(at.x + half, at.y - half);
    ctx.lineTo(foot.x + half * 0.3, foot.y);
    ctx.fill();
    ctx.shadowColor = '#7fe9ee';
    ctx.shadowBlur = 14 * k;
    const high = (2 * half * mark.height) / Math.max(mark.width, mark.height),
      wide = (2 * half * mark.width) / Math.max(mark.width, mark.height);
    ctx.drawImage(mark, at.x - wide / 2, at.y - high / 2, wide, high);
    ctx.restore();
  }
}
