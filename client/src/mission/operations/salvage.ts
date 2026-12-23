import { escorts } from './escorts.ts';
import { cos, sin, tau } from '../field/kit.ts';
import type { Point } from '../render/g.ts';
import { bone, coal, frame, lamp, orange, rust, steel, trim, yellow } from './siteKit.ts';
import { char, glass, sides, type Colony } from './colony.ts';

// An old orbital lighter has broken across its cargo lock. Build its bent spine a bay
// at a time so the ribs, bridge glazing and flight surfaces share the local twist.
export function wreck(c: Colony) {
  const { box, bar, quad, tri, paint, accent, wallTint, rnd } = c;
  c.stain(0, -10, 33, 11, char);
  for (let i = 0; i < 6; i++) c.stain(-11 + i * 5, -3, 3 + rnd() * 4, 4 + rnd() * 2, 0x50382d, 0.054 + i * 0.013);
  function at(x: number, y: number, z: number): Point {
    const aft = x >= 4.5;
    const roll = aft ? -0.24 : 0.18;
    return [
      x,
      3.51 + (aft ? (x - 5) * 0.28 : (x + 6) * 0.135) + cos(roll) * y - sin(roll) * z,
      -12 + (aft ? 0.14 * (x - 5) : 0) + sin(roll) * y + cos(roll) * z,
    ];
  }
  const ring = (x: number, r: number, i: number) =>
    at(x, sin(((i + 0.5) * tau) / 8) * r * 0.82, cos(((i + 0.5) * tau) / 8) * r);
  const stations = [
    [-31, 1.6],
    [-25, 4.71],
    [-21, 6.86],
    [-14, 7.04],
    [-12, 7.14],
    [-4, 7.82],
    [-2, 7.82],
    [5, 8.31],
    [8, 8.31],
    [9, 8.49],
    [17, 8.49],
    [21, 7.07],
    [25, 6.62],
  ] as const;
  for (let i = 0; i < stations.length; i++) {
    const [x, r] = stations[i]!;
    for (let j = 0; j < 8; j++) {
      const a = ring(x, r, j),
        b = ring(x, r, j + 1);
      if (i === 0 || i === stations.length - 1) tri(a, b, at(x, 0, 0), frame);
      bar(a, b, 0.18, i === 4 || i === 9 ? accent : frame, 4);
      if (i === 6 || i === 7) {
        const cut = x + (i === 6 ? 1 : -1) * (rnd() * 2 + 0.46);
        const torn = ring(cut, r * (0.98 + rnd() * 0.41), j);
        tri(a, b, torn, j % 2 ? rust : wallTint);
        bar(a, torn, 0.087, trim);
        const off = x + (i === 6 ? -5 : 5);
        quad(ring(x, r - 0.33, j), ring(x, r - 0.33, j + 1), ring(off, r - 0.33, j + 1), ring(off, r - 0.33, j), char);
        tri(ring(off, r - 0.33, j), ring(off, r - 0.33, j + 1), at(off, 0, 0), coal);
        if (i === 6 && j < 4) c.cable(a, ring(5, 8.31, j), 1.13 + 3.06 * rnd(), 0.11);
      }
      if (i === 6 || i + 1 === stations.length) continue;
      const [u, v] = stations[i + 1]!,
        d = ring(u, v, j),
        e = ring(u, v, j + 1);
      if ((i === 5 || i === 9) && j % 3 === 1) {
        quad(a, b, ring(x, r * 0.69, j + 1), ring(x, r * 0.69, j), rust);
        quad(d, e, ring(u, v * 0.69, j + 1), ring(u, v * 0.69, j), steel);
        bar(a, e, 0.18, frame);
        bar(b, d, 0.18, steel);
        continue;
      }
      const col =
        i === 3 || i === 8 ? accent : i === 2 && j === 1 ? glass : j > 4 && j !== 7 ? frame : j % 2 ? wallTint : paint;
      quad(a, b, e, d, col);
      bar(a, d, 0.103, steel, 3);
      if (i === 4 || i === 9) {
        for (let k = 0; k < 3; k++)
          bar(
            ring(x, r + 0.17, j + k * 0.21 + 0.21),
            ring(u, v + 0.17, j + k * 0.21 + 0.21),
            0.061,
            j % 2 ? trim : frame,
            3,
          );
      }
    }
  }
  // A buried nose, a row of armoured cockpit panes and a torn rear stabilizer.
  for (const s of sides) {
    const pane = (q: number, t: number) => at(-25 + q * 7, 2.45 + q * 4.86, s * t * (2.18 + q * 0.59));
    quad(pane(0, 0), pane(0, 1), pane(1, 1), pane(1, 0), glass);
    quad(pane(0, 1), pane(1, 1), at(-16, 4.49, s * 3.4), at(-22, 3.11, s * 3.41), paint);
    bar(pane(0, 1), pane(1, 1), 0.18, bone);
    bar(pane(1, 0), pane(1, 1), 0.26, frame);
    quad(pane(1, 0), pane(1, 1), at(-12, 5, s * 2.71), at(-12, 5, 0), frame);
    quad(pane(1, 1), at(-12, 5, s * 2.71), at(-12, 3.7, s * 4.3), at(-16, 4.49, s * 3.4), steel);
    const a = at(11, 3, s * 4),
      b = at(20, 3, s * 4),
      d = at(24, 13, s * 6),
      e = at(20, 14, s * 6);
    quad(a, b, d, e, paint);
    bar(a, e, 0.28, trim);
    bar(b, d, 0.25, frame);
    bar(d, e, 0.36, accent);
    for (let i = 0; i < 3; i++)
      bar(at(17.61 + i, 10 + i, s * 5.31), at(21.9 + i * 0.45, 9.97 + i, s * 5.31), 0.14, bone);
    const w = s > 0 ? 23 : 15;
    const root = at(6, 0, s * 5),
      tail = at(17, -0.3, s * 5),
      far = at(19, -3.6, s * w),
      tip = at(13, -3.6, s * (w + 0.42));
    quad(root, tail, far, tip, steel);
    bar(root, tip, 0.48, frame);
    bar(tail, far, 0.35, trim);
    bar(far, tip, 0.37, accent);
    for (let i = 0; i < 5; i++) bar(at(7 + i * 2, 0, s * 5), at(13.1 + i * 1.4, -3.56, s * w), 0.17, paint);
  }
  bar(at(-25, 2.45, 0), at(-18, 7.31, 0), 0.19, bone);
  // Plating hangs over the mouth of a detached engine. A radial fan and hollow
  // exhausts distinguish the section from the freight vehicles at convoy sites.
  function turbine(x: number, y: number, z: number, r: number) {
    const point = (i: number, scale: number, d: number): Point => [
      x + cos((i * tau) / 12) * r * scale,
      y + sin((i * tau) / 12) * r * scale,
      z + d,
    ];
    for (let i = 0; i < 12; i++) {
      const a = point(i, 1, 0),
        b = point(i + 1, 1, 0);
      quad(a, b, point(i + 1, 0.8, -7.4), point(i, 0.8, -7.4), i % 2 ? steel : paint);
      quad(a, b, point(i + 1, 0.82, 0.26), point(i, 0.82, 0.26), trim);
      quad(point(i, 0.82, 0.26), point(i + 1, 0.82, 0.26), point(i + 1, 0.82, -2.05), point(i, 0.82, -2.05), char);
      tri(point(i, 0.82, -2.05), point(i + 1, 0.82, -2.05), [x, y, z - 2.05], coal);
      tri(point(i, 0.15, -0.69), point(i + 0.6, 0.84, -1.53), point(i + 1.4, 0.84, -1.07), i % 2 ? steel : rust);
      bar(a, b, 0.113, frame, 3);
    }
    bar([x, y, z - 2.16], [x, y, z - 0.56], r * 0.24, steel, 9);
  }
  // The casings ploughed through the sod before settling into two dark
  // scours. A stripped service loom still ties the near engine to the hull.
  for (const [u, v, r] of [
    [-15, 7, 3.76],
    [19, 14, 2.94],
  ] as const) {
    for (const side of sides) {
      const x = u + side * r * 0.71;
      quad(
        [x - 0.42, 0.048, v + 0.18],
        [x + 0.41, 0.048, v + 0.18],
        [x + 0.59, 0.048, v - 10],
        [x - 0.19, 0.048, v - 10],
        0x363330,
      );
      for (let j = 0; j < 5; j++) {
        const z = v - j * 1.54;
        box(x + side * 0.51, 0.16, z, 0.69, 0.68, 0.83, 0x51453b, side * 0.41, 0.29, j * 0.15);
      }
    }
    // Port labels and exposed fuel manifolds.
    for (let k = 0; k < 3; k++) {
      const x = u - 1.51 + 0.5 * k;
      bar([x, r * 1.68, v - 5], [x, r * 1.82, v - 1.12], 0.164, k === 1 ? orange : frame);
      bar([x, r * 1.75, v - 4.71], [x, r * 1.46, v - 4.58], 0.19, steel);
      bar([x, r * 1.84, v - 1.12], [x, r * 1.63, v - 1.12], 0.19, steel);
    }
  }
  for (let j = 0; j < 3; j++)
    c.cable(at(-9 + j * 0.74, 1, 3.92), [-14.7 + j * 0.72, 6.16, 2.8], 3.92 + j * 0.36, 0.104);
  turbine(-15, 3.18, 7, 3.76);
  turbine(19, 2.32, 14, 2.94);
  for (let s = -1; s <= 1; s++) {
    const p = at(25, 0, s * 3.56);
    bar(p, at(28, 0, s * 3.56), 1.56, steel, 10);
    bar(at(27.37, 0, s * 3.56), at(28.55, 0, s * 3.56), 1.29, coal, 10);
  }
  for (const side of sides) {
    c.rubble(14 * side, 6, 8, 12, 58, 2.81);
    c.rubble(24 * side, -8, 5.4, 6, 33, 3.2);
    c.caseLine(12 * side - 2.84, 20, 3);
    for (let i = 0; i < 18; i++) {
      const u = side * (7 + 12 * rnd()),
        v = 10 + rnd() * 16;
      box(u, 0.14, v, 1.1 + rnd() * 3, 0.21, 0.53 + 2 * rnd(), i % 3 ? paint : frame, rnd() * 3, rnd() * 0.79, 0.4);
    }
  }
}

// Six-wheel civilian carriers use the paint, cabins and cargo hardware of the local
// settlement. The lead tanker has slewed off the supply lane and spilled its load.
function carrier(c: Colony, x: number, z: number, broken: boolean) {
  const { box, bar, paint, accent, wallTint } = c;
  // The tyres and undercarriage darken the gravel below the carrier.
  c.quad(
    [x - 2.22, 0.043, z - 5.32],
    [x + 2.22, 0.043, z - 5.32],
    [x + 2.52, 0.043, z + 5.27],
    [x - 2.18, 0.043, z + 5.27],
    0x302f2b,
  );
  box(x, 1.17, z, 3.38, 0.77, 10.81, frame);
  box(x, 1.63, z + 3.83, 3.72, 1.1, 3.64, paint);
  box(x, 2.68, z + 3.69, 3.53, 1.29, 3.28, broken ? char : glass);
  box(x, 3.51, z + 3.71, 3.82, 0.51, 3.64, paint, 0, broken ? 0.17 : 0);
  box(x, 2.61, z + 5.29, 0.16, 1.37, 0.22, frame);
  box(x, 0.94, z + 5.72, 4.01, 0.51, 0.51, steel);
  box(x, 1.71, z + 5.71, 2.23, 0.85, 0.15, coal);
  for (let j = 0; j < 4; j++) box(x, 1.42 + 0.18 * j, z + 5.81, 2, 0.085, 0.081, trim);
  for (const s of sides) {
    const u = x + s * 1.72;
    for (const q of [-1, 1]) box(u, 2.62, z + 3.65 + q * 1.54, 0.19, 1.42, 0.17, frame);
    box(u, 1.36, z + 5.68, 0.43, 0.28, 0.14, broken ? rust : lamp);
    box(u, 2.54, z + 3.43, 0.21, 1.22, 0.15, frame);
    bar([u, 2.46, z + 4.88], [u + s * 0.64, 2.43, z + 4.78], 0.06, steel);
    box(u + s * 0.64, 2.63, z + 4.75, 0.12, 0.48, 0.39, coal);
    for (const j of [-4, -1.51, 3.65]) {
      const v = z + j;
      if (broken && s > 0 && j === 3.65) {
        bar([u + 1.01, 0.01, v + 0.67], [u + 1.01, 0.47, v + 0.67], 0.89, coal, 9);
        continue;
      }
      bar([u - s * 0.34, 0.89, v], [u + s * 0.51, 0.89, v], 0.88, coal, 10);
      bar([u + s * 0.45, 0.89, v], [u + s * 0.58, 0.89, v], 0.51, steel, 8);
      bar([u + s * 0.53, 0.89, v], [u + s * 0.66, 0.89, v], 0.27, frame, 6);
    }
  }
  if (broken) {
    bar([x, 2.99, z - 5.56], [x, 2.99, z + 1.31], 1.54, wallTint, 10);
    for (let i = 0; i < 4; i++)
      bar([x, 2.99, z - 5 + i * 1.92], [x, 2.99, z - 4.79 + i * 1.92], 1.61, i % 3 ? accent : frame, 10);
    box(x, 4.61, z - 1.51, 1.1, 0.24, 1.36, steel);
    for (let j = 0; j < 7; j++) box(x, 1.88 + j * 0.37, z - 5.73, 0.9, 0.08, 0.11, steel);
    for (const s of sides) box(x + 0.45 * s, 2.99, z - 5.73, 0.07, 2.54, 0.1, frame);
  } else {
    box(x, 2.97, z - 2.01, 3.51, 2.74, 6.72, paint);
    for (let j = 0; j < 10; j++) box(x, 2.97, z - 4.89 + 0.65 * j, 3.64, 2.86, 0.12, steel);
    box(x, 3.84, z - 2.01, 3.71, 0.31, 6.71, accent);
  }
}

export function convoy(c: Colony) {
  const { box, rnd, paint, accent, wall, cable, bar } = c;
  c.stain(-11.32, -6, 8.51, 10.71, 0x282428);
  carrier(c, -11.7, -7, true);
  carrier(c, 12.2, 12.84, false);
  carrier(c, -17.2, 11.63, false);
  for (const s of sides) {
    for (let j = 0; j < 13; j++) box(s * 10.48, 0.036, 1.63 + j * 1.91, 0.54, 0.053, 1.59, char, 0.13);
    wall(s * 9.33, 26.11);
    c.rubble(s * 18.31, -9.4, 8.74, 12.44, 43, 1.55);
    c.caseLine(s * 15.21 - 2.1, 21.41, 3);
    for (let j = 0; j < 7; j++) {
      const u = s * (7.34 + j * 2.35 + 0.38 * rnd());
      c.crate(u, -19.54 - rnd() * 4.76, j % 3 ? steel : paint);
    }
  }
  // Cargo box lies on its side. The broken latches still hold one door.
  box(15, 1.63, -6, 10.8, 3.39, 3.74, rust, 0, 0, 0.09);
  for (let i = 0; i < 12; i++) box(10.36 + i * 0.85, 1.32 + 0.073 * i, -6, 0.17, 3.46, 3.81, accent, 0, 0, 0.09);
  box(9.54, 1.32, -6, 0.24, 2.61, 3.5, char);
  box(8.07, 0.76, -4.18, 3.47, 0.25, 1.95, paint, 0.57, 0, 0.39);
  for (let j = 0; j < 9; j++)
    box(10.6 + 1.2 * j, 0.16, -2.76 + rnd() * 3, 0.67, 0.35, 1.21, j % 2 ? steel : orange, rnd() * 2, 0.13 + j * 0.036);
  c.caseLine(18.41, -13.42, 4);
  bar([-23.61, 0, -6], [-23.61, 9.6, -6], 0.21, steel);
  bar([22.67, 0, -9], [23.61, 6.2, -10], 0.21, frame);
  cable([-23.61, 9.6, -6], [23.61, 6.2, -10], 3.24, 0.084);
  c.light(-7.1, 18, 7.4, true);
  c.light(6.1, 18, 7.4, true);
  c.wall(-3.1, -19.7);
  c.wall(2.68, -20.61);
  for (const [u, w] of escorts) {
    const s = Math.sign(u);
    c.stain(u, w, 3.41, 3.92, 0x251f1e, 0.073);
    c.stain(u + s * 1.43, w - 0.51, 1.92, 2.28, 0x171719, 0.095);
    const hub = u + s * 2.8;
    c.drum(hub, w + 0.9, 0.035, 0.48, 0.69, coal);
    c.drum(hub, w + 0.9, 0.45, 0.51, 0.4, steel);
    c.drum(hub, w + 0.9, 0.49, 0.54, 0.22, char);
    bar([hub, 0.31, w + 0.84], [hub + 0.57, 0.23, w + 2.2], 0.099, steel);
    for (let k = 0; k < 15; k++) {
      box(
        u + s * rnd() * 3,
        0.16,
        w + 1.4 + rnd() * 1.6,
        0.13 + rnd() * 0.52,
        0.083,
        0.23 + rnd() * 0.62,
        k % 5 ? char : rust,
        rnd(),
        rnd() * 0.43,
        rnd() * 0.32,
      );
    }
  }
  c.stripe(-3.08, 1.14, -19.26, 4, yellow);
}
