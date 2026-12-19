// Torn hangar roof over the high point of the Ossuary. The far side of the
// tear has its own sky backing so the rest of the hull keeps its interior fog.
import type { G, Point } from '../render/g.ts';
import { dark, steel, iron, copper, roomLight, seed, wire, black } from './kit.ts';
import { spike } from './crystal.ts';
import { skin } from './skins.ts';
import { plate } from './insignia.ts';

/** Whether `z` lies under the torn roof: the room's `TORN` in passages.rs, where it has no crown. */
export const torn = (z: number) => z <= 16 && z >= 1;

export function tornRoof(g: G, t: number, steady: boolean) {
  if (Math.abs(g.cam.z - 8.5) > 31) return;
  const x = -15,
    top = 7.98;
  g.cache('dr-split', () => {
    const rand = seed(9029);
    g.box(x, 14, 8.5, 29, 0.22, 29, '#ffce92');
    // Holed deck frames are staggered at both ends of the tear.
    for (const sign of [-1, 1]) {
      const back = 8.5 + sign * 7.5;
      g.box(x, 10.9, back, 17, 6, 0.12, '#c7aca0');
      g.box(x + 8 * sign, 10.9, 8.5, 0.12, 6, 15, '#c7aca0');
      g.box(x, top + 0.29, back, 16.15, 0.64, 0.36, iron);
      for (let i = 0; i < 15; i++) {
        const z = i + 1,
          u = x + sign * 7.94;
        const point = (a: number, b: number, h: number): Point => [u - sign * a, top + h, z + b];
        const length = 2.5 + rand() * 3.5;
        const tip = point(length, 1, 0.45 + rand() * 2.4);
        const p = point(length + rand() - 0.42, 0, 0.44 + rand());
        g.tile(skin('roof', 0), point(0, 0, 0), point(0, 1, 0), tip, p);
        g.tri(tip, p, point(length - 1.04, 0.6, -rand() * 0.81), i % 3 ? iron : copper);
        if (i % 3 === 0) g.rod(point(0, 0, 0), tip, 0.117, plate, 5);
        if (i % 4 === 1)
          wire(g, [tip, point(length, 0.61, -0.28), point(length - 0.8, 0.52, -0.72), point(0, 0.2, 0)], 0.039, black);
        if (i % 3 === 1)
          spike(g, u, top + 0.32, z, -1.44 * rand() - 0.63, 0.43, -sign * (0.5 + rand() * 1.63), rand() * 0.44, rand);
      }
      for (let i = 0; i < 5; i++) {
        const u = x + sign * (1.4 + i * 1.42);
        g.box(u, top + 0.27, back - sign * 0.41, 0.59, 0.56, 1.41 + rand(), dark);
        g.box(u, top + 0.08, back - sign * 0.87, 0.49, 0.08, 0.52, steel);
      }
    }
    // Bent suspension leads end above the broken freight stack.
    for (const z of [6.13, 11.83])
      wire(
        g,
        [
          [-11.3, 9.4, z],
          [-11.41, 8.15, z + 0.17],
          [-11.62, 7.67, z],
          [-11.59, 7.43, z - 0.11],
        ],
        0.06,
        copper,
      );
  });
  if (Math.abs(g.cam.z - 9) > 17) return;
  roomLight(g, -15.6, 6.31, 8.9, '#ffe4bb', 0.78, 8.1);
  g.glow(-15.5, 7.81, 8.4, 3.2, '#ffe1ab', 0.081);
  const r = seed(179);
  for (let j = 0; j < 45; j++) {
    const h = (r() * 6 + (steady ? 0 : t * (0.18 + r() * 0.12))) % 6;
    const u = x + (r() - 0.5) * 6.8 + 0.31 * h,
      v = 4 + r() * 8;
    g.tri([u, 9.15 - h, v], [u + 0.019, 9.19 - h, v], [u + 0.03, 9.13 - h, v + 0.04], j % 3 ? '#ffe3a9' : steel);
  }
}
