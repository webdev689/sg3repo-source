// The hull's weathered upper works: the raked heat shield, the bow's torn side plates, the door's arches, the plough
// ribs, the nacelles, the arcing cables and the ribs behind the rupture.
import type { G } from '../render/g.ts';
import { DeepReach } from '../wreck/wreck.ts';
import { crystal } from './terrain.ts';
import { cos, lerpPoint, PI, pick, R, sin, tau, type V } from './kit.ts';

/** The frigate's heat shield, bow plates, door, ribs, nacelles and breach cables. */
export function weather(g: G): void {
  // Raked heat shield on foredeck. Absent plates expose a ribbed radiator
  // along starboard; the forwardmost section tore into the peat on impact.
  const { abyss, plate, verdigris, brass } = DeepReach.colors;
  const ink = '#14191e',
    metal = '#38424c',
    steel = '#5b6970',
    coal = '#11121a';
  for (let j = 0; j < 4; j++) {
    const z = -85.1 + j * 7.54;
    const p = (x: number, y: number, u: number): V => [
      x + 0.051 * (u + z + 86),
      13.92 + y + 0.13 * (z + u + 86),
      z + u,
    ];
    g.quad(p(-8, 0.4, 0), p(-5, 2.23, 7.29), p(4.9, 2.23, 7.29), p(8, 0.4, 0), j % 2 ? plate : metal);
    g.quad(p(-5, 2.23, 7.29), p(-4, -1, 7.29), p(4, -1, 7.29), p(4.9, 2.23, 7.29), ink);
    for (const i of [-1, 1]) {
      g.tri(p(8 * i, 0.4, 0), p(4.94 * i, 2.23, 7.29), p(8 * i, -1.05, 7.29), abyss);
      g.rod(p(i * 4, 0.56, 0.21), p(i * 4, 2.37, 7.1), 0.12, j % 2 ? verdigris : steel, 4);
    }
  }
  for (const x of [-13.8, 13.8]) {
    const s = Math.sign(x);
    const p = (v: number, y: number, z: number): V => [x + s * v, y, z];
    const a = p(-2, 7.54, -85.5),
      b = p(-0.31, 7.03, -82),
      c = p(4.28, 1.11, -89.37),
      d = p(2.64, 0.22, -90);
    // Side-only damage avoids the walkable apron.
    c[2] = -85.64;
    d[2] = -85.96;
    g.quad(a, b, c, d, metal);
    g.rod(b, c, 0.26, ink, 5);
    g.rod(a, d, 0.15, steel, 4);
  }
  // V X V  • dark throat with a luminous, collapsed intrados. The scene switch
  // lands on this side of the sill. All door details stay behind the camera.
  for (let k = 0; k < 5; k++) {
    const r = 1 - k * 0.16,
      x = 2.37 * r,
      y = 2.19,
      w = 1.89 * r,
      z = -86.185 - k * 0.012,
      c = k % 2 ? ink : metal;
    for (const s of [-1, 1]) {
      g.rod([s * x, y - w, z], [s * x, y + w * 0.71, z], 0.043 * r, c, 4);
      g.rod([s * x, y + w * 0.71, z], [s * x * 0.76, y + w, z], 0.055 * r, c, 4);
      g.rod([s * x, y + 0.08, z], [s * x, y + 0.19, z], 0.069 * r, k % 2 ? ink : '#df8d58', 4);
    }
    g.rod([-x * 0.76, y + w, z], [x * 0.76, y + w, z], 0.047 * r, c, 4);
    g.rod([-x, y - w, z], [x, y - w, z], 0.034 * r, c, 4);
  }
  for (const s of [-1, 1]) {
    const a: V = [s * 3.48, 7.41, -86.8],
      b: V = [s * 9.48, 10.41, -86.8],
      c: V = [s * 12.08, 8.45, -86.4];
    g.tri(a, b, c, plate);
    g.rod(a, b, 0.124, ink, 5);
    g.rod(b, c, 0.161, metal, 5);
    for (let i = 0; i < 6; i++) {
      const f = lerpPoint(a, b, 0.21 + i * 0.12),
        v = lerpPoint(a, c, 0.18 + i * 0.12);
      g.rod(f, v, 0.057, coal, 4);
    }
    g.rod([s * 2.7, 4.49, -87.2], [s * 2.7, 5.36, -86.78], 0.113, brass, 5);
    g.rod([s * 3.84, 0.38, -86.69], [s * 3.84, 7.28, -86.69], 0.089, steel, 4);
  }
  // Plough ribs and armored collar torn toward the hull rupture.
  for (const z of [-75, -66, -35]) {
    const x = 14.4 + 0.044 * (z + 86),
      y = 9 + 0.12 * (z + 86);
    const a: V = [x, y, z - 2.52],
      b: V = [x, y - 0.8, z + 3.5],
      c: V = [x + 4.2, 1, z + 2.3],
      d: V = [x + 3, 1, z - 1.92];
    g.quad(a, b, c, d, plate);
    g.rod(b, c, 0.36, ink, 4);
    g.rod(a, d, 0.35, metal, 5);
    for (let j = 0; j < 9; j++) {
      const u = (j + 1) * 0.078;
      const f = lerpPoint(b, c, u),
        e = lerpPoint(a, d, u);
      e[0] += 0.061;
      f[0] += 0.081;
      g.rod(e, f, 0.124, j === 7 ? brass : ink, 4);
    }
  }
  // A pair of battered nacelles, cantilevered over the collapsed afterbody.
  for (const s of [-1, 1]) {
    const p = (u: number, v: number, w: number): V => [3 + s * (13 + u), 18 + v + 0.13 * w, w];
    g.rod(p(0, 0, -7), p(0, 0, 22), 5.07, metal, 8);
    g.rod(p(0, 0, -8), p(0, 0, -6), 4.25, ink, 8);
    g.rod(p(0, 0, -8.27), p(0, 0, -8), 3.51, abyss, 8);
    for (let j = 0; j < 11; j++) {
      const q = (tau * j) / 11;
      g.rod(p(sin(q) * 1.13, cos(q) * 1.13, -8.3), p(sin(q + 0.28) * 3.45, cos(q + 0.28) * 3.45, -8.3), 0.31, steel, 4);
    }
    for (let j = 0; j < 5; j++) {
      g.rod(p(0, 0, -5.3 + j * 5.4), p(0, 0, -4.28 + j * 5.4), 5.33, j === 1 ? brass : ink, 8);
      g.rod(p(5.17, 0.25, -4.2 + j * 5.4), p(5.17, 0.25, -0.6 + j * 5.4), 0.31, plate, 4);
    }
    g.rod(p(0, 0, 21), p(0, 0, 23), 5.23, ink, 8);
    g.rod(p(0, 0, 22), p(0, 0, 24), 4.35, abyss, 8);
  }
  // Arcing cables remain attached to the rupture itself. Hot ferroceramic
  // chips surround a dark aperture, preserving silhouette on the final shot.
  for (let i = 0; i < 7; i++) {
    const x = 15.65 + i * 0.13,
      z = -52 + 3 * i;
    let last: V = [x, 13.8, z];
    for (let j = 1; j <= 9; j++) {
      const u = j / 9,
        w = z + u * 5.8;
      const next: V = [x + sin(PI * u) * 1.52, 13.8 + u - 2.93 * sin(PI * u) + sin(4 * i) * 0.24, w];
      g.rod(last, next, 0.067, i === 4 ? brass : ink, 4);
      last = next;
    }
  }
  // Ribs behind the penetration add parallax as the camera crosses the hull.
  for (let i = 0; i < 8; i++) {
    const x = 6.35 + i * 0.65;
    g.rod([x, 3.24, -49.51], [x, 12.86, -49.51], 0.17, i % 2 ? metal : coal, 5);
    g.rod([x, 3.22, -42.1], [x, 12.86, -42.1], 0.22, i % 2 ? ink : plate, 5);
    g.rod([x, 5.83, -48.81], [x, 4.57, -47.7], 0.14, metal, 4);
  }
  for (let j = 0; j < 8; j++) {
    const x = 6.3,
      y = 3.25 + j * 1.38;
    g.box(x, y, -45.5, 0.38, 0.81, 7.97, pick([ink, coal, abyss]));
  }
  for (let j = 0; j < 36; j++) {
    const x = R(15.25, 16.83),
      z = pick([-49.6, -41.61]),
      y = R(3.03, 13.69);
    g.tri(
      [x, y, z],
      [x + R(-0.51, 0.51), y + 0.67, z],
      [x + R(-0.74, 0.91), y + R(-0.13, 0.53), z + R(0.23, 0.76)],
      pick([ink, steel, metal, coal]),
    );
  }
  for (let i = 0; i < 6; i++) crystal(g, R(7, 9), 3.36, R(-47.16, -43.15), R(1, 4.21), 0.49, 0.37, 0.58, false);
}
