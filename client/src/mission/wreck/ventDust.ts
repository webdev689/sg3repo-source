// A handful of motes, in the same live glow batch as the room's lamps.
// Work in the aperture's local frame so its dust follows the bay translation.
import type { G } from '../render/g.ts';
import { seed, warm } from './kit.ts';
import type { beams } from './layout.ts';

export function ventDust(g: G, [side, z, width, y]: (typeof beams)[number], time: number, steady: boolean) {
  if (Math.abs(g.cam.z - z) > 13 || Math.abs(g.cam.x) > 14) return;
  const t = steady ? 0 : time;
  const r = seed(Math.floor(z * 719));
  const size = y > 5 ? 1.64 : 1;
  const top = y - 0.21 * size;
  for (let j = 0; j < 16; j++) {
    const u = (r() + t * (0.012 + r() * 0.011)) % 1;
    const drop = u * (top - 0.22);
    const x = side * (width - 0.731 * drop + size * (r() - 0.5) * 0.94) + 0.056 * Math.sin(t * 0.32 + j);
    const v = z - 0.115 * drop + size * (r() - 0.5) * 1.18;
    const h = top - drop;
    const d2 = (x - g.cam.x) ** 2 + (h - g.cam.y) ** 2 + (v - g.cam.z) ** 2;
    const weight = Math.min(1, (169 - d2) / 64, (d2 - 1.21) / 3.7);
    if (weight > 0)
      g.glow(x, h, v, 0.042 * size, side > 0 && size === 1 && z < -20 ? warm : '#d8f8ff', weight * u * (1 - u) * 2.8);
  }
}
