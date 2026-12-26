import { cos, sin, tau } from '../field/kit.ts';
import type { Point } from '../render/g.ts';
import { bone, coal, frame, lamp, orange, rust, signal, steel, trim, yellow } from './siteKit.ts';
import { asphalt, char, glass, sides, type Colony } from './colony.ts';

// The same lattice supports the mine headframe and the offshore pump jacket.
function frameTower(c: Colony, x: number, z: number, base: number, h: number, width: number, top: number, n: number) {
  const { box, bar, paint, accent } = c;
  const v = (i: number, j: number): Point => {
    const r = width + ((top - width) * j) / n;
    return [x + (i % 4 < 2 ? r : -r), base + (h * j) / n, z + ((i + 1) % 4 < 2 ? r : -r)];
  };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < 4; i++) {
      const a = v(i, j),
        b = v(i + 1, j),
        d = v(i, j + 1),
        e = v(i + 1, j + 1);
      const size = 0.19 + (0.15 * width) / 5;
      bar(a, d, size, j === n - 1 ? accent : paint);
      bar(d, e, size * 0.67, frame);
      bar(a, e, size * 0.53, steel);
      bar(b, d, size * 0.53, rust);
      if (j === 0) box(a[0], base + 0.51, a[2], 1.55, 1.63, 1.55, steel);
    }
  box(x, base + h, z, 2 * top + 1.73, 0.59, 2 * top + 1.73, frame);
}

function pulley(c: Colony, x: number, y: number, z: number, r: number) {
  const { bar } = c;
  bar([x - 0.59, y, z], [x + 0.59, y, z], r, frame, 12);
  bar([x - 0.68, y, z], [x + 0.68, y, z], r * 0.86, rust, 12);
  bar([x - 1.48, y, z], [x + 1.48, y, z], r * 0.27, steel, 8);
  for (const s of sides)
    for (let j = 0; j < 8; j++) {
      const a = (j * tau) / 8;
      bar([x + s * 0.695, y, z], [x + s * 0.695, y + r * 0.86 * sin(a), z + r * 0.86 * cos(a)], 0.093, trim);
    }
}

export function mine(c: Colony) {
  const { box, bar, mat, wallTint, paint, accent, rnd, stripe, drum } = c;
  mat(0, -11, 21.5, 22, asphalt);
  // In the outdoor review the lift is docked. Its doors are open and its back is in shadow.
  box(0, 0.013, -11, 8.02, 0.24, 8.1, steel);
  for (let j = 0; j < 12; j++) box(0, 0.15, -14.72 + j * 0.66, 7.72, 0.035, 0.085, coal);
  box(0, 3.04, -15, 8.63, 6.3, 0.38, coal);
  c.store(-2.85, -14.21, 'locker');
  box(0, 5.94, -11, 8.76, 0.41, 8.43, frame);
  for (const side of sides) {
    const x = side * 4.42;
    box(x, 2.93, -11, 0.68, 6.12, 8.45, frame);
    for (let i = 0; i < 5; i++) box(side * 4.09, 2.91, -14.27 + i * 1.64, 0.14, 5.91, 0.19, steel);
    box(side * 4.72, 3.03, -6.79, 1.21, 6.17, 0.83, paint);
    box(side * 4.67, 4.25, -6.31, 0.56, 1.38, 0.21, coal);
    for (let j = 0; j < 3; j++) box(side * 4.67, 3.85 + j * 0.39, -6.17, 0.27, 0.26, 0.08, j === 0 ? signal : rust);
    box(side * 2.31, 5.51, -11, 0.28, 0.18, 6.74, lamp);
    // Hoist guides continue beyond the roof to the sheaves.
    box(side * 3.68, 12.6, -10, 0.34, 13.4, 0.32, steel);
    for (const end of sides) {
      const a: Point = [side * 6.26, 0, -11 + end * 5.82],
        b: Point = [side * 4.71, 20, -11 + end * 2.41];
      box(a[0], 0.84, a[2], 2.14, 1.97, 2.14, steel);
      bar(a, b, 0.62, paint);
      bar([side * 5.86, 4.11, a[2]], [side * 4.71, 19.8, -11 - end * 2.41], 0.31, accent);
      bar([side * 5.44, 9.8, -11 + end * 4.08], [-side * 4.71, 20, -11 + end * 2.41], 0.23, frame);
    }
    pulley(c, side * 2.22, 22.3, -11, 2.06);
    box(side * 2.22, 20.86, -11, 3.2, 1.76, 3.52, steel);
    bar([side * 2.22, 6, -9], [side * 2.22, 22.31, -9], 0.113, coal);
    bar([side * 2.22, 23.72, -12.36], [side * 2.22, 3.42, -25], 0.133, coal);
    box(side * 4.9, 1.74, -25, 1.31, 3.5, 3.24, paint);
    box(side * 2.29, 0.074, 9, 0.16, 0.145, 31.84, steel);
  }
  for (let j = 0; j < 23; j++) box(0, 0.038, -5.4 + j * 1.34, 5.63, 0.133, 0.47, 0x534a3f);
  bar([-4.7, 2.48, -25], [4.7, 2.48, -25], 1.43, frame, 9);
  for (let j = -4; j <= 4; j++) bar([j - 0.07, 2.48, -25], [j + 0.07, 2.48, -25], 1.53, rust, 9);
  box(0, 6.17, -6.64, 10.89, 1.26, 1.22, coal);
  stripe(0, 5.91, -6.01, 10.51);
  box(0, 6.56, -6, 8.1, 0.16, 0.12, lamp);
  box(0, 20.11, -11, 11.8, 0.81, 7.2, frame);
  box(0, 20.28, -7.42, 11.67, 0.35, 0.23, accent);
  // A corrugated sorting house and an inclined ore conveyor.
  c.cabin(15, -12, accent);
  c.cabin(-16, 14, paint);
  c.tank(22, -10, 6.31, 2.12);
  for (const s of sides) bar([-24, 2, -4 + s * 1.59], [-6, 13, -4 + s * 1.59], 0.28, frame);
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    box(-24 + t * 18, 2 + 11 * t, -4, 0.97, 0.21, 2.93, i % 4 ? char : steel, 0, 0, 0.55);
    if (i % 5 === 0) {
      box(-24 + t * 18, (2 + t * 11) * 0.5, -4, 0.45, 2 + t * 11, 0.51, paint);
      box(-24 + t * 18, 2 + t * 11, -4, 0.72, 0.33, 3.79, accent);
    }
  }
  box(-5.22, 13.32, -5.27, 4.01, 2.72, 5.49, paint);
  box(-5.22, 13.32, -2.47, 3.4, 0.83, 0.19, glass);
  for (let i = 0; i < 3; i++) {
    const z = 3 + i * 6.1;
    box(14, 1.03, z, 5.38, 1.97, 5.51, steel);
    box(14, 1.87, z, 5.58, 0.47, 5.71, accent);
    for (let j = 0; j < 12; j++)
      box(
        12.3 + rnd() * 3.31,
        2.22,
        z - 1.76 + rnd() * 3.55,
        1,
        0.81,
        1.45,
        rnd() < 0.63 ? char : wallTint,
        rnd() * 1.61,
        0.27,
      );
  }
  c.rubble(-21, 1, 6, 6, 41, 2.31);
  c.caseLine(-19, 20, 4);
  c.wall(14, 22);
  c.light(-8, 18, 8);
  c.light(8, 18, 8, true);
  drum(4.91, -13.7, 20.18, 25.02, 0.14, frame, 5);
  box(4.91, 25, -13.7, 0.44, 0.62, 0.43, orange);
}

export function substation(c: Colony) {
  const { box, bar, drum, cable, rnd, paint, accent } = c;
  frameTower(c, 0, -17, 0, 28, 4.01, 1.08, 6);
  // Feed line from the grid lands at the centre of the lower crossarm.
  box(0, 18, -17, 18.8, 0.45, 0.62, frame);
  box(0, 27.99, -17, 0.36, 4.68, 0.36, steel);
  box(0, 30.34, -17, 0.42, 0.48, 0.43, orange);
  for (const side of sides) {
    for (let j = 0; j < 3; j++) {
      const x = side * (8.9 - j * 1.9),
        y = 18 + 4.33 * j;
      box(x * 0.51, y, -17, Math.abs(x), 0.56, 0.74, paint);
      bar([x, y, -17], [0, y + 3.6, -17], 0.23, steel);
      drum(x, -17, y - 1.98, y, 0.17, frame, 5);
      for (let i = 0; i < 5; i++) drum(x, -17, y - 1.77 + i * 0.32, y - 1.59 + i * 0.32, 0.36, trim, 6);
      cable([x, y - 1.98, -17], [side * 17 + j * 1.83, 10.62, -2], 3.22, 0.087);
    }
    const x = side * 17;
    c.mat(x, 1, 14, 17);
    for (const end of sides) {
      box(x + end * 4.48, 5.19, -2, 0.48, 10.5, 0.53, steel);
      bar([x + end * 4.5, 8.06, -2], [x + end * 2.01, 10.31, -2], 0.21, accent);
    }
    box(x, 10.51, -2, 10.67, 0.62, 0.62, frame);
    for (let j = 0; j < 3; j++) {
      const u = x - 3.7 + j * 3.7;
      box(u, 2.51, 2, 3.27, 5.08, 7.49, paint);
      box(u, 4.81, 2, 3.39, 0.38, 7.61, accent);
      for (let i = -4; i <= 4; i++) box(u + i * 0.34, 2.29, 6.06, 0.19, 3.65, 0.84, steel);
      for (let i = 0; i < 2; i++) {
        const z = i * 4.7 - 0.36;
        drum(u, z, 4.93, 7.64, 0.32, frame, 6);
        for (let k = 0; k < 5; k++) drum(u, z, 5.49 + k * 0.42, 5.69 + k * 0.42, 0.62, trim, 6);
      }
      cable([u, 7.59, 4.34], [u, 7.59, -0.36], 0.71, 0.092);
      bar([u, 7.59, -0.36], [u, 10.46, -2], 0.11, coal);
    }
    c.fence(x - 9, 10.3, 6, side > 0);
    c.tank(x, -16, 13 + 3 * rnd(), 3.91);
    c.cabin(x, 17, accent);
    c.light(side * 6.7, 14);
    c.caseLine(x - 2.1, 22.72, 3);
    c.wall(side * 8, 24);
  }
}

function crane(c: Colony) {
  const { box, bar, paint, accent } = c;
  frameTower(c, -15, -7, 0, 15.2, 2.69, 1.76, 4);
  box(-15, 16.77, -7, 5, 2.68, 5.4, paint);
  box(-15, 17.32, -4.27, 4, 0.69, 0.22, glass);
  box(-15, 17.94, -7, 6, 0.33, 6, frame);
  for (const s of sides) {
    bar([-24, 18, -7 + s * 1.27], [11, 18, -7 + s * 1.27], 0.16, accent);
    bar([-15, 24, -7 + s * 1.27], [7, 19.91, -7 + s * 1.27], 0.081, frame);
    bar([-15, 24, -7 + s * 1.27], [-23, 19.76, -7 + s * 1.27], 0.081, frame);
    bar([-15, 18, -7 + s * 1.27], [-15, 24, -7 + s * 1.27], 0.14, paint);
    bar([7, 18, -7 + s * 0.69], [7, 9, -7 + s * 0.69], 0.05, coal);
    bar([7, 9, -7 + s * 0.69], [7 + 2.41 * s, 7.2, -7 + s * 1.24], 0.083, coal);
  }
  bar([-24, 19.86, -7], [11, 19.86, -7], 0.18, accent);
  for (let j = 0; j < 14; j++)
    for (const s of sides) {
      const x = -24 + j * 2.5;
      bar([x, 18, -7 + s * 1.27], [x + 1.25, 19.86, -7], 0.115, accent);
      bar([x + 1.25, 19.86, -7], [x + 2.5, 18, -7 + s * 1.27], 0.115, accent);
    }
  box(-22.21, 16.61, -7, 4.23, 2.76, 3.49, steel);
  // A trolley, brake housing and lifting yoke carry the suspended box.
  box(7, 18, -7, 2.63, 0.86, 3.12, frame);
  box(7, 17.49, -7, 1.71, 0.59, 1.84, steel);
  box(7, 9, -7, 0.89, 0.53, 1.73, accent);
  for (const side of sides) {
    bar([7 + side * 2.41, 7.26, -8.24], [7 + side * 2.41, 7.26, -5.76], 0.138, accent);
    box(-15 + side * 2.57, 16.9, -7, 0.23, 1.2, 4.2, glass);
  }
  box(7, 6.04, -7, 5.77, 2.56, 2.84, rust);
  for (let j = -5; j <= 5; j++) box(7 + j * 0.49, 6.04, -7, 0.16, 2.57, 2.91, orange);
  box(7, 7.32, -7, 6, 0.23, 3.1, frame);
}

export function platform(c: Colony) {
  const { box, bar, drum, quad, paint, accent } = c;
  for (const u of sides)
    for (const v of sides) {
      const x = 19 * u,
        z = 15 * v;
      drum(x, z, -29, -0.53, 2.31, steel);
      drum(x, z, -5.5, -2.26, 2.37, rust);
      bar([x, -16, z], [-x, -1.51, z], 0.67, accent);
      bar([x, -16, z], [x, -1.51, -z], 0.67, accent);
      box(x, -1.26, z, 7.1, 2.31, 6.94, frame);
      drum(x, z, -1.33, 1.94, 0.24, paint, 6);
    }
  box(0, -0.61, 0, 52, 1.29, 42, steel);
  for (let i = -6; i <= 6; i++) {
    box(i * 4, -1.32, 0, 0.67, 1.17, 41.7, frame);
    box(i * 4, 0.051, 0, 0.12, 0.039, 41.9, frame);
  }
  for (const side of sides) {
    box(0, -0.51, side * 21, 52.1, 1.04, 0.34, paint);
    box(side * 25.97, -0.46, 0, 0.29, 1.12, 42.31, accent);
    c.fence(-24, 20.67 * side, 6);
    c.fence(6, 20.67 * side, 6);
    for (let i = -5; i <= 5; i++) box(side * 25.8, 0.76, i * 4, 0.16, 1.86, 0.17, yellow);
    box(side * 25.8, 1.65, 0, 0.16, 0.17, 40, yellow);
  }
  for (let j = 0; j < 30; j++) {
    const p = (i: number, r: number): Point => [r * cos((i * tau) / 30), 0.096, 9.21 + r * sin((i * tau) / 30)];
    quad(p(j, 7), p(j + 1, 7), p(j + 1, 7.45), p(j, 7.45), bone);
  }
  for (const s of sides) box(2 * s, 0.09, 9.21, 0.78, 0.07, 7.68, yellow);
  box(0, 0.09, 9.21, 3.22, 0.07, 0.76, yellow);
  crane(c);
  c.cabin(-18, 7, accent);
  c.cabin(-18, 13.2, paint);
  c.tank(17, -11, 8.5, 4.3);
  c.tank(17, 1, 8.5, 4.3);
  frameTower(c, 0, -14, 0, 28, 3.31, 1.25, 7);
  drum(0, -14, 27, 32, 0.42, rust);
  box(0, 32, -14, 0.64, 0.52, 0.64, orange);
  for (let i = 0; i < 3; i++) {
    bar([14 + i * 0.64, 6.11, -11], [14 + i * 0.64, 6.11, 1], 0.24, frame);
    c.caseLine(13, 9 + i * 2.54, 6);
  }
  // Landing beacons sit on armoured sockets at the edge of the circle.
  // The centre stays empty for an eight-metre approach.
  for (const side of sides) {
    for (const z of [3, 9.21, 15.4]) {
      const x = side * (z === 9.21 ? 8.61 : 6.63);
      box(x, 0.24, z, 0.91, 0.42, 0.87, frame);
      box(x, 0.51, z, 0.53, 0.21, 0.56, z === 3 ? orange : signal);
    }
    const x = side * 24.18;
    for (let j = 0; j < 8; j++) box(x, 0.077, -17.5 + j * 4.67, 0.26, 0.071, 3.71, bone);
    for (const z of [-18.4, 18.4]) {
      box(x, 0.39, z, 1.71, 0.67, 1.64, frame);
      drum(x, z, 0.66, 2.1, 0.36, accent, 7);
      drum(x, z, 2.02, 2.23, 0.59, steel, 7);
    }
    for (const z of [-15, 15]) {
      const u = 19 * side;
      for (let j = 0; j < 4; j++) {
        const y = -2.14 - j * 0.74;
        drum(u, z, y - 0.28, y, 2.46, j % 2 === 0 ? frame : orange, 10);
      }
    }
  }
  for (const z of [-11, 1]) {
    bar([17, 7.3, z], [21.52, 7.3, z], 0.26, steel);
    bar([21.52, 7.31, z], [21.52, 0.55, z], 0.27, rust);
    for (let j = 0; j < 3; j++) drum(21.52, z, 1.33 + j * 2, 1.61 + j * 2, 0.46, frame, 6);
  }
  bar([21.52, 0.58, -11], [21.52, 0.58, 1], 0.32, accent);
  c.light(22, 17);
  c.light(-22, 17);
}
