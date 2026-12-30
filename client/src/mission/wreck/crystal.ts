// The invasive growth: blood-red crystal spikes, the cartilage skirt and scars round them, the sinew ropes that
// climb the walls and the membranes that bridge root to upright.
import type { G } from '../render/g.ts';
import type { P3 } from './kit.ts';
import { PI, TAU, cos, floor, max, min, mix, rope, seed, sin, tint } from './kit.ts';

// A slanted, cleaved hexagonal crystal with a second, undercut point. The
// blood-red facets run against the cold ship paint even in dim lighting.
/** A crystal of `h` height and `r` radius from `(x, y, z)`, its point leaning `(dx, dz)`, shaped by `rand`. */
export function spike(
  g: G,
  x: number,
  y: number,
  z: number,
  h: number,
  r: number,
  dx: number,
  dz: number,
  rand: () => number,
): void {
  const n = 5,
    a0 = rand() * PI,
    point: P3 = [x + dx, y + h, z + dz],
    t = 0.57 + 0.21 * rand();
  const loop = (b: number, u: number) =>
    Array.from({ length: n }, (_, i): P3 => {
      const a = a0 + (TAU * i) / n + b * 0.36;
      return [x + dx * b + r * u * cos(a), y + h * b, z + dz * b + r * u * sin(a)];
    });
  const foot = loop(0, 0.89),
    waist = loop(t, 0.82),
    glass = ['#5c1c35', '#a82e40', '#712031', '#3e1a2a', '#88203c'];
  const brights = ['#aa3845', '#ff9271', '#e34a47', '#882037', '#af203d'];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (i === 1) {
      // Cut the glint into the two facets it colours. Stamping triangles over them
      // left two colours at the same depth all the way up to the tip.
      const ridge = mix(waist[i]!, waist[j]!, 0.13);
      const low = mix(foot[i]!, waist[i]!, 0.25);
      g.tri(waist[i]!, ridge, point, '#ffac82');
      g.tri(ridge, waist[j]!, point, brights[i]!);
      g.tri(waist[i]!, ridge, low, '#cf5249');
      g.tri(foot[i]!, low, ridge, glass[i]!);
      g.quad(foot[i]!, ridge, waist[j]!, foot[j]!, glass[i]!);
    } else {
      g.quad(foot[i]!, waist[i]!, waist[j]!, foot[j]!, glass[i]!);
      g.tri(waist[i]!, waist[j]!, point, brights[i]!);
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const illuminate = (p: P3): P3 => [x + (p[0] - x) * 1.008, p[1], z + (p[2] - z) * 1.008];
    const u = mix(waist[i]!, foot[i]!, 0.23),
      v = mix(waist[j]!, foot[j]!, 0.48);
    g.tri(illuminate(waist[i]!), illuminate(u), illuminate(v), tint(glass[i]!, 1.19));
  }
}

/** The growth at `z` on side `s` of a `w`-wide hall, rooted on the deck or, `ceiling`, hanging from it. */
export function infestation(g: G, s: number, z: number, w: number, height: number, ceiling = false): void {
  vascular(g, s, z, w, height, ceiling);
  const rand = seed(floor(19854 + s * z * 371)),
    y = ceiling ? height : 0,
    sign = ceiling ? -1 : 1,
    big = w > 5;
  const X = (u: number, v: number, d: number): P3 => [s * (w - u), y + v * sign, z + d];
  const n = big ? 12 : 8,
    r = big ? 1.4 : 1;
  // Tattered skirt of dark cartilage beneath the largest shards.
  for (let k = 0; k < 22; k++) {
    const a = (k * TAU) / 22,
      t = a + TAU / 22,
      mid = X(0.63, 0.19, 0);
    const p = X(0.64 + 0.55 * cos(a), 0.058, 1.53 * sin(a)),
      q = X(0.64 + 0.55 * cos(t), 0.058, 1.53 * sin(t));
    const bud = X(0.72 + 0.47 * cos(a), 0.13 + 0.07 * cos(a * 9), 1.28 * sin(a));
    g.tri(mid, p, q, k % 3 ? '#471f28' : '#4c2130');
    g.tri(p, q, bud, k % 2 ? '#762633' : '#431c29');
  }
  // radial vascular scars, rippling across the plating
  for (let i = 0; i < 10; i++) {
    let p = X(0.53, 0.042, 0);
    const v = (rand() - 0.5) * 1.8,
      d = (0.5 + rand() * 1.4) * (i % 2 ? 1 : -1);
    for (let k = 0; k < 5; k++) {
      const t = (k + 1) / 5,
        u = 0.54 + (i % 3 ? max(0.24, 0.8 + v) * 1.83 : 3.8) * t + 0.33 * (rand() - 0.5);
      const q = X(u, 0.037, (1.5 + rand() * 0.65) * d * t);
      const j = 0.116 * (1 - 0.74 * t);
      g.quad(
        [p[0] - j, p[1], p[2]],
        [p[0] + j, p[1], p[2]],
        [q[0] + j, q[1], q[2]],
        [q[0] - j, q[1], q[2]],
        k % 2 ? '#3f1a24' : '#501b29',
      );
      if (i < 5) g.rod(p, q, j * 0.74, k < 2 ? '#712c32' : '#4e2530', 4);
      p = q;
    }
  }
  for (let i = 0; i < n; i++) {
    const h = i === 0 ? min(height * 0.81, big ? 5 : 2.89) : 0.48 + rand() * (big ? 2.7 : 1.32);
    const x = 0.42 + rand() * 0.38,
      d = i === 0 ? 0 : rand() * 3 - 1.5;
    spike(
      g,
      ...X(x, 0, d),
      sign * h,
      (i === 0 ? 0.35 : 0.105 + rand() * 0.16) * r,
      s * (x - (i === 0 ? 0.95 * r : rand() * 0.94 * r + 0.19)),
      (rand() - 0.5) * 1.35,
      rand,
    );
  }
  // Sinew ropes climbing the broken buttress, buds occupying the knots.
  for (let i = 0; i < 5; i++) {
    let p = X(0.48, 0.1, 0);
    for (let k = 1; k <= 6; k++) {
      const v = (k * height) / 7.2;
      const q = X(0.2 + rand() * 0.2 + (k === 6 ? 0.76 : 0), v, (i - 2) * 0.66 + sin(v * 2.3 + i * 2) * 0.48);
      const size = (0.047 + 0.098 * rand()) * r;
      g.rod(p, q, size, i % 2 ? '#6a2433' : '#3b1b2a', 5);
      if (k % 3 === 1 && i % 2 === 0)
        spike(g, ...q, sign * (0.19 + rand() * 0.46), 0.12, -s * 0.51, 0.32 - rand() * 0.64, rand);
      p = q;
    }
  }
}

// Irregular red membranes bridge the root mass to the ruined uprights.
// Violent growth is directional, never mirrored from one side to the other.
function vascular(g: G, s: number, z: number, w: number, h: number, up: boolean): void {
  const r = seed(floor(z * 137 - 48 * s));
  const y = up ? h : 0,
    sign = up ? -1 : 1;
  const X = (u: number, v: number, d: number): P3 => [s * (w - u), y + v * sign, z + d];
  const large = w > 5;
  let last: [P3, P3, P3, P3] | undefined;
  for (let j = 0; j <= 19; j++) {
    const t = j / 19,
      d = -1.81 + t * 3.62,
      thick = sin(t * PI);
    const a = X(0.43 + r() * 0.28, 1.71 * thick + r() * 0.74, d);
    const b = X(0.72 + r() * 0.21, 0.25 + 0.29 * r(), d);
    const c = X(0.64 + 1.18 * thick + r() * 0.43, 0.047 + r() * 0.06, d + r() * 0.19);
    const e = X(0.59 + r() * 0.11, 0.156 + 1.16 * thick, d);
    if (last) {
      g.tri(a, b, last[0], j % 2 ? '#431429' : '#52162f');
      g.tri(b, last[1], last[0], j % 3 ? '#802338' : '#572337');
      g.tri(b, c, last[1], j % 3 ? '#541329' : '#692438');
      g.tri(c, last[2], last[1], j % 3 ? '#310f22' : '#3b0c20');
      g.tri(e, last[3], c, j % 3 ? '#591931' : '#310c1f');
    }
    if (!(j % 2)) {
      rope(
        g,
        [a, b, c, X(1.81 + 1.04 * r(), 0.051, d * 1.33)],
        0.053 + r() * 0.052,
        j % 4 ? '#822a3e' : '#401524',
        4,
        0.09,
      );
      if (j % 4) rope(g, [a, X(1.02, 0.57, d), X(1.89, 0.075, d + 0.23)], 0.027, '#cf504b', 3, 0.08);
    }
    last = [a, b, c, e];
  }
  // Arterial seam under the broken crystal. Unequal hanging span each time.
  const zSign = r() > 0.5 ? -1 : 1;
  for (let j = 0; j < 3; j++) {
    const span = large ? 5.2 : 2.97;
    const u = (large ? 1.21 : 0.79) + r() * 0.22;
    const f = (large ? 3.99 : 2.5) + 0.1 * j;
    const pts: P3[] = [];
    for (let k = 0; k < 7; k++) {
      const a = k / 6;
      pts.push(
        X(
          u - 0.59 * a + 0.13 * sin(PI * a + j),
          f - j * 0.24 - 0.84 * 4 * a * (1 - a) + a * (large ? 1.7 : 0.9),
          zSign * (span * a + r() * 0.123),
        ),
      );
    }
    rope(g, pts, 0.062 + r() * 0.07, j === 0 ? '#6b2132' : j === 1 ? '#3c1126' : '#902331', 5, 0.28);
  }
}
