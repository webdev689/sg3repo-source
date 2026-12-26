import { cos, sin, tau } from '../field/kit.ts';
import type { Point } from '../render/g.ts';
import { interiorPart } from './breakable.ts';
import { floorSolids, townFloors } from './storeys.ts';
import { drawFloors } from './roomArt.ts';
import { insetKit, bone, coal, frame, lamp, orange, rust, signal, steel, trim, yellow } from './siteKit.ts';
import { asphalt, char, sides, type Colony } from './colony.ts';

function shelter(c: Colony, x: number, z: number, abandoned: boolean) {
  const { bar, box, quad, tri, accent, paint } = c;
  const edge = (i: number, u: number): Point => [
    x + 4.15 * cos((i * tau) / 12),
    0.15 + 4.32 * sin((i * tau) / 12),
    z + u,
  ];
  c.mat(x, z, 8.85, 10.32, asphalt);
  c.store(x, z - 4.03, 'cabinet');
  for (let i = 0; i < 6; i++) {
    for (let j = -2; j <= 2; j++) {
      const k = j * 2 - 1;
      if (abandoned && j === 1 && i === 2) continue;
      quad(edge(i, k), edge(i + 1, k), edge(i + 1, k + 2), edge(i, k + 2), j === -1 ? accent : i % 2 ? bone : 0xa6a996);
    }
    for (const u of [-5, -1, 5]) {
      bar(edge(i, u), edge(i + 1, u), 0.122, frame, 4);
      if (u === -5) tri(edge(i, u), edge(i + 1, u), [x, 0.12, z + u], paint);
    }
  }
  for (const s of sides) {
    bar([x + s * 4.15, 0.12, z - 5.09], [x + s * 4.15, 0.12, z + 5.09], 0.16, frame);
    for (const j of [-1, 1]) {
      bar([x + s * 3.59, 2.31, z + j * 3], [x + s * 5.27, 0, z + j * 3.5], 0.055, frame, 3);
      box(x + s * 5.27, 0.23, z + j * 3.5, 0.21, 0.55, 0.22, rust);
    }
    for (let i = -1; i <= 1; i++) {
      if (abandoned && i === -1) continue;
      const u = x + s * 2.41,
        v = z + 2.94 * i;
      box(u, 0.62, v, 1.16, 0.15, 2.34, paint);
      for (const t of sides) box(u, 0.32, v + t * 0.91, 0.97, 0.64, 0.09, steel);
      box(u, 0.73, v - 0.81, 0.84, 0.15, 0.49, abandoned ? char : bone);
    }
  }
  bar([x, 4.42, z - 5.11], [x, 4.42, z + 5.11], 0.13, steel);
  box(x, 3.78, z + 5.12, 2.46, 1.23, 0.16, orange);
  box(x, 3.78, z + 5.21, 0.29, 0.97, 0.06, bone);
  box(x, 3.78, z + 5.22, 0.98, 0.27, 0.07, bone);
  box(x, 3.08, z + 4.98, 1.74, 0.11, 0.43, abandoned ? rust : lamp);
}

export function evacuation(c: Colony) {
  const { box, bar, quad, cable, paint, rnd, accent } = c;
  // Passenger line runs between two queues. One scanner is still lit.
  c.mat(0, -16, 22.81, 23.31, asphalt);
  for (let i = 0; i < 36; i++) {
    const rim = (j: number, r: number): Point => [cos((j * tau) / 36) * r, 0.064, -16 + sin((j * tau) / 36) * r];
    quad(rim(i, 9.95), rim(i, 10.33), rim(i + 1, 10.33), rim(i + 1, 9.95), i % 6 ? bone : orange);
    if (i % 3 === 0) box(cos((i * tau) / 36) * 8.78, 0.067, -16 + sin((i * tau) / 36) * 8.78, 0.49, 0.04, 0.51, trim);
  }
  for (const s of sides) {
    for (let j = 0; j < 3; j++) {
      const z = -18 + j * 4.1;
      quad(
        [0.01, 0.086, z - 2],
        [s * 3.84, 0.086, z + 0.53],
        [s * 3.84, 0.086, z + 1.34],
        [0.01, 0.086, z - 1.17],
        yellow,
      );
    }
    for (const end of sides) {
      const x = s * 10,
        z = -16 + end * 9.5;
      box(x, 2.99, z, 0.88, 6.13, 0.86, paint);
      box(x, 4.64, z + 0.46, 0.48, 2.19, 0.13, s === end ? signal : steel);
      bar([x, 4.17, z], [x + s * 2.31, 0.13, z], 0.23, frame);
    }
    for (let j = 0; j < 5; j++) {
      const x = 6.31 * s,
        z = j * 4.83;
      box(x, 0.69, z, 0.19, 1.47, 0.26, frame);
      box(x, 1.44, z, 0.23, 0.31, 0.29, accent);
      box(x, 0.08, z, 0.84, 0.18, 0.84, coal);
      if (j && !(j === 2 && s < 0)) cable([x, 1.42, z], [x, 1.42, z - 4.83], 0.32, 0.065);
    }
    shelter(c, 17 * s, 1, s > 0);
    shelter(c, 17 * s, 16, s < 0);
    c.cabin(s * 19, -16, paint);
    c.light(s * 8.45, 11.81, 8.09, s > 0);
    c.light(s * 8.45, -2.67, 8.09);
    for (let i = 0; i < 15; i++) {
      const x = s * (7.48 + rnd() * 2.76),
        z = 2 + i * 1.31 + rnd() * 0.29;
      const h = 0.35 + rnd() * 0.46;
      box(x, h * 0.5, z, 0.73, h, 0.47, i % 3 ? char : orange, rnd() * 0.49);
      box(x, h + 0.03, z, 0.28, 0.087, 0.16, steel);
    }
    c.caseLine(s * 17 - 1.74, 23.87, 3);
    c.wall(s * 12, 27.84);
  }
  box(0, 6.22, -6.48, 20.44, 0.75, 1.16, frame);
  box(0, 6.6, -6.44, 8.76, 0.93, 1.42, paint);
  for (let i = -2; i <= 2; i++) box(i * 1.35, 6.56, -5.67, 0.81, 0.25, 0.17, i === 2 ? signal : trim);
  c.stripe(0, 5.91, -5.83, 19.55);
  c.rubble(-23, -6.7, 4, 4, 17, 1.14);
}

function sentry(c: Colony, x: number, z: number) {
  const { box, bar, paint, accent } = c;
  // The posted watch has a ground station, a ready room and the glazed lookout.
  // Capture its entire structure explicitly so the usual head-height scenery cut cannot erase upper levels.
  const kit = insetKit(c, x, z, 0, c.seed);
  const floors = townFloors({ kind: 'tower', x, z, spin: 0, seed: c.seed, broken: false }, [7.6, 7.6, 9.7]);
  const [cx, ground, cz] = kit.p(0, 0, 0);
  if (kit.g.levelPart) {
    const of = 'watch-' + cx + '-' + cz;
    for (const part of floorSolids(floors)) {
      const [u, v, w, d, lo, hi] = part;
      kit.g.levelPart(kit.p(u, (lo + hi) / 2, v), [w, hi - lo, d], -kit.angle, interiorPart(of, part, ground));
    }
    return;
  }
  drawFloors({ ...c, ...kit }, floors, true, undefined, true);
  for (const s of sides) {
    for (const t of sides) {
      box(x + s * 3.78, 4.85, z + t * 3.78, 0.32, 9.7, 0.32, steel);
      bar([x + s * 3.92, 0.4, z + t * 3.67], [x + s * 3.92, 6.2, z - t * 3.67], 0.095, paint);
    }
    for (const h of [3.2, 6.42, 9.62]) {
      box(x, h, z + s * 3.84, 7.98, 0.21, 0.23, accent);
      box(x + s * 3.84, h, z, 0.23, 0.21, 7.98, accent);
    }
  }
  box(x, 9.81, z, 8.43, 0.24, 8.43, frame);
  box(x + 1.56, 12.48, z - 1.46, 0.14, 5.4, 0.14, steel);
  box(x + 1.56, 16.42, z - 1.46, 0.37, 0.39, 0.37, orange);
  for (let i = 0; i < 4; i++) box(x + 1.56, 13.18 + i * 0.58, z - 1.46, 2.65 - 0.41 * i, 0.084, 0.21, bone);
  box(x, 10.15, z + 3.94, 2.39, 0.91, 0.88, frame, 0, 0.26);
  for (const s of sides) box(x + s * 0.56, 10.06, z + 4.37, 0.87, 0.61, 0.15, lamp, 0, 0.26);
}

export function checkpoint(c: Colony) {
  const { box, bar, paint, accent, cable, rnd, wall, light, stripe } = c;
  sentry(c, -14.16, -10.4);
  c.cabin(12.1, 1, paint);
  c.cabin(16.1, -17.1, accent);
  c.fence(-24, -19, 5, true);
  c.fence(7, -22, 5);
  c.mat(0, 2, 16, 41, asphalt);
  for (const s of sides) {
    const u = 6 * s;
    box(u, 3.21, 0, 0.96, 6.58, 1.53, steel);
    box(u, 0.84, 0, 1.53, 1.89, 2.12, frame);
    for (let i = 0; i < 5; i++) box(u, 2.03 + i * 0.83, 0.83, 0.71, 0.24, 0.17, i % 2 ? bone : accent);
    bar([u, 4.18, 0], [s * 4.38, 6.22, 0], 0.22, frame);
    box(u, 4.16, 1.11, 0.84, 1.73, 0.56, coal);
    for (let i = 0; i < 3; i++) box(u, 3.69 + 0.48 * i, 1.46, 0.47, 0.31, 0.17, i === 2 && s > 0 ? orange : char);
    // Bent gate arm remains folded clear of the service lane.
    const a: Point = [u, 1.19, 3.46],
      b: Point = s > 0 ? [s * 5.41, 6.12, 3.46] : [s * 9.6, 0.22, 6.92];
    box(u, 0.71, 3.46, 0.84, 1.57, 0.83, frame);
    const at = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < 10; i++) bar(at(i * 0.1), at((i + 1) * 0.1), 0.18, i % 2 ? bone : orange);
    for (let j = 0; j < 4; j++) {
      if (j !== 1 || s > 0) wall(s * (9 + j * 4.71), 11.21);
      if (j !== 2) wall(s * (9 + j * 4.78), -4.49);
    }
    for (let j = 0; j < 5; j++) box(s * 3.41, 0.073, 2.34 + j * 4.02, 0.18, 0.054, 2.36, rnd() > 0.25 ? bone : trim);
    c.caseLine(s * 16.27 - 2.8, 17.1, 4);
    light(s * 6.07, 22, 7.46, s < 0);
    c.wall(s * 9.96, 24.3);
    c.rubble(s * 21.41, 4.41, 4.81, 5.02, 32, 1.26);
  }
  box(0, 6.46, 0, 14.02, 0.97, 2.14, frame);
  box(0, 7.21, 0, 8.24, 1.26, 2.43, paint);
  stripe(0, 6.12, 1.09, 13.73);
  for (let i = -2; i <= 2; i++) {
    box(i * 1.56, 7.26, 1.27, 1.27, 0.94, 0.14, coal);
    box(i * 1.56, 7.28, 1.36, 1.06, 0.19, 0.06, i < 0 ? trim : orange);
  }
  cable([-14.16, 11.49, -10.4], [-6, 6.53, 0], 2.29);
  cable([6, 6.53, 0], [12.1, 3.42, 1], 1.39);
}
