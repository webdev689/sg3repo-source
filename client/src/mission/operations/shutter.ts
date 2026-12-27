import type { Colony } from './colony.ts';
import { bay } from './buildings.ts';
import { coal, frame, trim, yellow, rust, steel } from './siteKit.ts';

/** A shed's roll-up door in the shed's own frame, `z` its front wall. It withdraws with its impact marks. From `afar`
 *  its slats are one sheet with the band across it. */
export function drawShutter(c: Colony, z: number, hp: number, afar = false) {
  if (!hp) return;
  const { box, bar, accent } = c;
  const { width: w, base, height: h } = bay,
    x = 0;
  if (afar) {
    box(x, base + h / 2, z, w - 0.04, h - 0.03, 0.34, steel);
    box(x, base + 1.025, z, w - 0.12, 0.644, 0.367, accent);
    return;
  }
  box(x, base + h / 2, z, w - 0.04, h - 0.03, 0.29, frame);
  for (let i = 0; i < 9; i++) {
    const y = base + 0.18 + i * 0.338;
    box(x, y, z + 0.156, w - 0.12, 0.306, 0.055, i === 2 || i === 3 ? accent : steel);
    for (const s of [-1, 1]) box(x + s * 2.82, y, z + 0.19, 0.17, 0.25, 0.05, coal);
  }
  for (const s of [-1, 1]) {
    box(x + s * 1.99, base + h / 2, z + 0.19, 0.19, h - 0.04, 0.078, trim);
    box(x + s * 0.25, base + 1.13, z + 0.21, 0.45, 0.17, 0.089, yellow);
  }
  for (let i = hp; i < 4; i++) {
    const u = x + (i - 2) * 0.53,
      v = base + 1.33 + 0.25 * (i % 2);
    for (let j = 0; j < 6; j++) {
      const a = j * 1.047;
      bar(
        [u, v, z + 0.222],
        [u + Math.cos(a) * 0.33, v + Math.sin(a) * 0.21, z + 0.221],
        0.038,
        j === 1 ? rust : coal,
        3,
      );
    }
  }
}
