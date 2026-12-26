// The impact trench along the starboard flank: the raised bank, the thrown plates and flight surfaces, the ventral
// splits, the buckled bow around the door, the debris wall and the drained clusters of low cover.
import type { G } from '../render/g.ts';
import { apron, height, roadZ } from './ground.ts';
import { rock, stain } from './terrain.ts';
import { fringe, rooted, shoulder } from './fringes.ts';
import { abs, cos, flora, ground, lerpPoint, PI, pick, R, rand, sin, sm, species, stone, tau, type V } from './kit.ts';

// Deformed banks, rolled plates and a section of the cowl thrown out into
// the far bank. This apron lies behind the return point for the player.
/** The trench and its banks, debris and cover. */
export function trench(g: G): void {
  const tar = '#141820',
    alloy = '#4d5a62',
    oxidised = '#343332',
    paint = '#886141';
  let curves: V[] = [];
  for (let j = 0; j < 35; j++) {
    const z = -86 + j * 3.67,
      x = 20.86 + 0.05 * (z + 86) + sin(z * 0.13) * 1.49;
    const arc: V[] = [],
      r = R(0.45, 1.08),
      s = sm((z + 86) / 17) * (0.32 + 0.68 * sm(abs(z + 47) / 9));
    for (const [dx, h] of [
      [-6, 0.14],
      [-3, 2],
      [0, 4],
      [1.5, 2.67],
      [3, 1.54],
      [5, 0.5],
      [8, -0.45],
    ] as const) {
      const u = x + dx + R(-0.45, 0.45);
      arc.push([u, height(u, z) + h * s * r, z]);
    }
    if (j)
      for (let i = 0; i < arc.length - 1; i++) {
        g.tri(arc[i]!, arc[i + 1]!, curves[i]!, i < 3 ? pick(stone) : pick(ground));
        g.tri(arc[i + 1]!, curves[i + 1]!, curves[i]!, i < 2 ? pick(stone) : pick(ground));
      }
    curves = arc;
  }
  for (let j = 0; j < 82; j++) {
    const z = R(-84, 29),
      x = R(23, 38) + 0.032 * (z + 86),
      r = R(0.24, 1.76);
    const p: V = [x, height(x, z) - 0.14, z],
      q: V = [x + r * 0.19, p[1] + r, z + r * 1.35];
    g.tri(p, [x + r * 0.76, p[1] - 0.11, z + r * 0.13], q, pick([tar, paint, oxidised, alloy]));
    if (j % 4 === 1) g.rod(p, q, 0.12, oxidised, 4);
    if (j % 3 === 0) rock(g, x, p[1], z, r * 1.4, r * 0.72, r * 1.5, true);
  }
  // The torn-away flight surface mirrors the aft stabilizers.
  for (const [x, z, s] of [
    [31, -23, 1],
    [24, -80, -0.7],
  ] as const) {
    const y = height(x, z);
    const p = (a: number, b: number, c: number): V => [x + s * a, y + b * abs(s), z + c * abs(s)];
    const a = p(-3, -2, -4),
      b = p(1.3, -2, -6),
      c = p(7.5, 6.3, 7),
      d = p(6, 8.61, 7.3);
    g.quad(a, b, c, d, alloy);
    g.rod(a, d, 0.32, tar, 5);
    g.rod(b, c, 0.48, tar, 4);
    g.rod(lerpPoint(b, c, 0.32), c, 0.28, paint, 4);
    for (let i = 0; i < 8; i++) {
      const u = 0.27 + i * 0.089;
      g.rod(lerpPoint(a, d, u), lerpPoint(b, c, u), 0.15, i === 6 ? paint : oxidised, 4);
    }
    g.tri(d, c, p(7, 9.4, 10), tar);
    g.rod(p(-3, -2, -4), p(-1, 3.24, 4), 0.28, tar, 5);
  }
  // Long splits up the ventral corner reveal a bright, raw metal return.
  for (const [z, peak] of [
    [-83, 4.3],
    [-70, 6.4],
    [-62, 4.7],
    [-37, 7.2],
    [-23, 6.6],
    [-10, 7.6],
  ] as const) {
    const x = 14.36 + 0.044 * (z + 86),
      axis = (u: number): V => [x + u * 0.15, u * peak, z + sin(u * 13.2) * 0.38 + u * 2.46];
    for (let i = 0; i < 7; i++) {
      const u = i / 7,
        a = axis(u),
        b = axis(u + 1 / 7),
        c: V = [a[0] + 0.87 * (1 - u), a[1] + 0.56, a[2] + 2 * (1 - u)];
      g.tri(a, b, c, tar);
      g.rod(a, b, 0.082, i === 5 ? paint : oxidised, 3);
      if (i % 3 === 1) g.tri(c, b, [x + 1.22 * (1 - u), a[1] + 0.91, a[2] - 1.24], alloy);
    }
  }
  // Buckled bow around the player door. The central corridor stays clear.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = s * R(5.01, 14.5),
        z = R(-88.49, -87.11),
        y = height(x, z),
        r = R(0.21, 1.11);
      rock(g, x, y, z, r, r * 0.8, r * 0.84, true);
      if (i % 4 === 0)
        g.box(x, y + r * 0.34, z, r * 2, r * 0.19, r * 0.7, pick([tar, oxidised, paint]), rand(), 0.38, -s * 0.46);
    }
    for (let i = 0; i < 5; i++) {
      const start: V = [s * R(6, 12), R(5.2, 8.19), -87.45],
        end: V = [s * R(3.2, 5.4), R(4.25, 7.38), -87.31];
      let last = start;
      for (let j = 1; j <= 5; j++) {
        const next = lerpPoint(start, end, j * 0.2);
        next[1] -= sin(j * 0.2 * PI) * (0.5 + i * 0.26);
        next[2] -= sin(j * 0.2 * PI) * 0.39;
        g.rod(last, next, 0.047, i === 3 ? paint : tar, 3);
        last = next;
      }
    }
  }
  // Foil braces and panels torn into teeth along the crest of the breach.
  for (let j = 0; j < 16; j++) {
    const x = R(12.3, 15),
      z = -50 + 0.54 * j,
      y = 13.7 + sin(z) * 0.18;
    g.tri(
      [x, y, z],
      [x + 0.41, y, z + 0.62],
      [x + R(0.6, 4.13), y + R(0.61, 2.65), z + 0.56],
      pick([tar, alloy, oxidised]),
    );
  }
  // Dark debris wall on the blind side of the wreck.
  for (let i = 0; i < 72; i++) {
    const x = R(-62, -18),
      z = R(-77, 30),
      h = R(0.75, 6.54);
    rock(g, x, height(x, z) - 0.63, z, h * R(0.6, 1.6), h, h * 0.96, true);
  }
  // Groups of low cover are clustered by drainage. The distant specimens
  // are kept as billboards with the same palette and silhouette as the walk.
  for (const [x, z, k, count] of [
    [35, -44, 4, 45],
    [34, -74, 8, 30],
    [39, -14, 4, 34],
    [-56, -106, 0, 16],
    [54, -103, 8, 21],
    [-61, -120, 4, 23],
    [59, -123, 0, 28],
    [-52, -118, 0, 16],
    [54, -123, 4, 18],
    [-53, -102, 8, 17],
    [50, -94, 4, 18],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const a = R(0, tau),
        d = R(1, 7.34),
        u = x + sin(a) * d,
        v = z + cos(a) * d;
      if (abs(v - roadZ) < 6 || apron(u, v, 1)) continue;
      const id = k + (i > 0 ? pick([1, 2, 2, 3, 3, 3]) : 0);
      if (!flora[id]) continue;
      const h = species[id]!.meters * R(0.48, 1.16);
      if (rooted(g, id, u, v, h, shoulder) && i % 5 === 0) fringe(g, u + sin(a), v + cos(a), k, shoulder);
      if (i % 4 === 2) stain(g, u, v, h * 0.46, h * 0.26, '#33272b');
    }
  }
}
