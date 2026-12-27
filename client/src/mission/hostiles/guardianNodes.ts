// The release pose table stores normalized image coordinates. Undo its projection
// in one place. The simulation uses the same depth for a shoulder viewed by any seat.
import type { Point } from '../render/g.ts';
import { flare, red } from './bossInk.ts';
import { type V, type Sculpt, shade, add } from './guardianSculpt.ts';
import type { Anatomy } from './guardianPose.ts';

export function localNode([u, v]: Point, part: number): V {
  return [(u - 0.5) * 208, 164 - (1 - v) * 172 + (part === 2 ? 4 : 3), part === 2 ? 35 : 29];
}
export function worldNode(p: V, base: Point, bearing: number, scale: number): V {
  const c = Math.cos(bearing) * scale,
    s = Math.sin(bearing) * scale;
  return [base[0] + c * p[0] + s * p[2], base[1] + p[1] * scale, base[2] - s * p[0] + c * p[2]];
}
export function nodes(g: Sculpt, m: Anatomy) {
  if (m.dead) return;
  for (const [index, site] of [m.left, m.right, m.core].entries()) {
    const core = index === 2;
    if (core ? m.mask !== 3 : (m.mask & (1 << index)) !== 0) continue;
    const r = (core ? 11.4 : 10.3) + 0.34 * m.pulse;
    g.gem(site, r, r, r, flare, 1.63 + m.lift, 9);
    const eye = add(site, [0, 0.6, 0.78 * r]);
    g.gem(eye, r * 0.58, r * 0.72, r * 0.49, flare, 3.81, 7);
    for (let j = 0; j < 9; j++) {
      const f = (j * Math.PI * 2) / 9,
        a = Math.cos(f),
        b = Math.sin(f);
      const spot = add(site, [a * r * 0.95, b * r * 0.95, 3.7]);
      g.shard(spot, add(site, [a * 5, b * 5, 10.2]), 1.85, red, 0.47);
      g.line(spot, add(site, [a * r * 0.64, b * r * 0.69, 8.8]), 0.72, shade(flare, 6));
    }
  }
}
