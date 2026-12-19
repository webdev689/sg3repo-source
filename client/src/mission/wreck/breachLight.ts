// Torn hangar roof over the high point of the Ossuary. The far side of the
// tear has its own sky backing so the rest of the hull keeps its interior fog.
import type { G, Point } from '../render/g.ts';
import { dark, steel, iron, copper, seed, wire, black } from './kit.ts';
import { spike } from './crystal.ts';
import { skin, tiles } from './skins.ts';
import { plate } from './insignia.ts';

export const torn = (z: number) => z <= 16 && z >= 1;

// A single continuous panorama folded over the torn deck. Fine ash and
// the warm edge of the cloud shelf are stable when the player looks around.
function daylight() {
  const key = 'dr-sky';
  const image = tiles.get(key);
  if (image) return image;
  const sky = new OffscreenCanvas(384, 384),
    ctx = sky.getContext('2d')!,
    rng = seed(8003);
  const air = ctx.createRadialGradient(143, 74, 4, 177, 133, 267);
  air.addColorStop(0, '#ffe4b1');
  air.addColorStop(0.27, '#e6ae86');
  air.addColorStop(0.46, '#aa8990');
  air.addColorStop(0.77, '#667994');
  air.addColorStop(1, '#425970');
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, 384, 384);
  for (let i = 0; i < 28; i++) {
    const x = rng() * 445 - 64,
      y = rng() * 400;
    for (let j = 0; j < 22; j++) {
      const offset = rng() * 101;
      const v = Math.floor(y - 0.27 * offset + rng() * 17);
      ctx.fillStyle = j % 4 === 0 ? '#ffddaf34' : i % 3 ? '#634b6030' : '#a2adc137';
      ctx.fillRect(Math.floor(x + offset), v, 5 + Math.floor(rng() * 42), 1 + Math.floor(rng() * 5));
    }
  }
  tiles.set(key, sky);
  return sky;
}

export function breachLight(g: G, t: number, steady: boolean) {
  if (Math.abs(g.cam.z - 8.5) > 31) return;
  const x = -15,
    top = 7.98;
  g.cache('dr-split', () => {
    const rand = seed(9029);
    // Extend the backing beyond the cut so a low grazing view cannot
    // look through a seam between the torn beams and the sky.
    g.tile(daylight(), [x - 30, 18, -24], [x + 30, 18, -24], [x + 30, 18, 41], [x - 30, 18, 41]);
    // Holed deck frames are staggered at both ends of the tear.
    for (const sign of [-1, 1]) {
      const back = 8.5 + sign * 7.5;
      g.box(x, 12.98, 8.5 + sign * 22, 45, 10.1, 0.12, '#867e8d');
      g.box(x + 22 * sign, 12.98, 8.5, 0.12, 10.1, 44, '#867e8d');
      g.box(x, top + 0.29, back, 16.15, 0.64, 0.36, iron);
      for (let i = 0; i < 15; i++) {
        const z = i + 1,
          u = x + sign * 7.94;
        const point = (a: number, b: number, h: number): Point => [u - sign * a, top + h, z + b];
        const length = sign === 1 && z >= 5 && z <= 13 ? 1.21 + rand() * 1.24 : 2.5 + rand() * 3.5;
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
    // Twin hoists carry the suspended load. The short, separated ends
    // remain visible above the deck after the cargo hits.
    for (const z of [6.13, 11.83]) {
      g.box(-11.61, 11.64, z, 10.86, 0.26, 0.25, iron);
      g.rod([-16.96, 11.63, z], [-20.45, 8.33, z], 0.129, steel, 6);
      g.rod([-7.14, 11.63, z], [-7.14, 7.92, z], 0.15, iron, 6);
      g.rod([-7.14, 8.13, z], [-9.41, 11.64, z], 0.103, steel, 6);
      g.box(-11.61, 11.42, z, 1.41, 0.48, 0.59, copper);
      for (const s of [-1, 1]) {
        const u = -11.65 + s * 0.58;
        wire(
          g,
          [
            [u, 11.39, z],
            [u, 11.08, z],
            [u + 0.067, 10.93, z + 0.07],
          ],
          0.045,
          black,
        );
        g.box(u, 11.23, z, 0.23, 0.17, 0.37, steel);
      }
    }
  });
  if (Math.abs(g.cam.z - 9) > 17) return;
  g.light(-15.6, 6.31, 8.9, '#ffe4bb', 0.78, 8.1);
  g.glow(-15.5, 7.81, 8.4, 3.2, '#ffe1ab', 0.081);
  const r = seed(179);
  for (let j = 0; j < 45; j++) {
    const h = (r() * 6 + (steady ? 0 : t) * (0.18 + r() * 0.12)) % 6;
    const u = x + (r() - 0.5) * 6.8 + 0.31 * h,
      v = 4 + r() * 8;
    g.tri([u, 9.15 - h, v], [u + 0.019, 9.19 - h, v], [u + 0.03, 9.13 - h, v + 0.04], j % 3 ? '#ffe3a9' : steel);
  }
}
