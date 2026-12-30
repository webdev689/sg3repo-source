// Both pressure seals, field walls and industrial screens use the room's cut. Its shoulders
// and crown are load-bearing. Tiny flakes and the ripped skin on either face are visual only.
import type { Opening } from '../rules/operation.ts';
import type { Colour, G, Point } from './render/g.ts';
import { seed, copper, iron, dark, edge, steel } from './wreck/kit.ts';

export type Barrier = Readonly<{ x: number; y: number; z: number; w: number; h: number; d: number; yaw: number }>;

function local(b: Barrier) {
  const c = Math.cos(b.yaw),
    s = Math.sin(b.yaw);
  return (u: number, h: number, v: number): Point => {
    const [x, z] = b.w >= b.d ? [u, v] : [v, u];
    return [b.x + c * x + s * z, b.y - b.h / 2 + h, b.z - s * x + c * z];
  };
}

/** Copies of the five oriented bounds registered by the room. Appended after the original, stable ids. */
export function supports(b: Barrier, hole: Opening) {
  const { left, right, shoulder, innerLeft, innerRight, high } = hole;
  const half = Math.max(b.w, b.d) / 2,
    at = local(b);
  const piece = (lo: number, hi: number, base: number) => {
    const [x, y, z] = at((lo + hi) / 2, (b.h + base) / 2, 0);
    const [w, d] = b.w >= b.d ? [hi - lo, b.d] : [b.w, hi - lo];
    return { x, y, z, w, h: b.h - base, d, yaw: b.yaw };
  };
  return [
    piece(-half, left, 0),
    piece(right, half, 0),
    piece(left, innerLeft, shoulder),
    piece(innerRight, right, shoulder),
    piece(innerLeft, innerRight, high),
  ];
}

type UV = readonly [number, number];
const mix = ([x, y]: UV, [u, v]: UV, t: number): UV => [x + (u - x) * t, y + (v - y) * t];

/** Launch debris from the missing section alone, including a room joined after the blast. */
export function tornSection(b: Barrier, hole: Opening): Barrier {
  const [x, y, z] = local(b)((hole.left + hole.right) / 2, hole.high / 2, 0);
  return {
    x,
    y,
    z,
    w: hole.right - hole.left,
    h: hole.high,
    d: Math.min(b.w, b.d),
    yaw: b.w >= b.d ? b.yaw : b.yaw - Math.PI / 2,
  };
}

export function drawBreach(g: G, b: Barrier, hole: Opening, paint: Colour, far = false) {
  const { left, right, shoulder, innerLeft, innerRight, high } = hole;
  const half = Math.max(b.w, b.d) / 2,
    depth = Math.min(b.w, b.d) / 2,
    at = local(b);
  const masonry = depth > 1;
  const scale = masonry ? 1.6 : 1;
  const rand = seed(hole.seed);
  // Each pair joins the ripped perimeter to the outside edge. Separate front and back
  // bevels expose the thickness. Small folds lean out, without closing the walkable throat.
  // Break the shoulders diagonally. Keep the folds short at the corners so the solid
  // shoulder, crown and walkable centre all still read correctly from either side.
  const corner = Math.min(0.16, (high - shoulder) * 0.36, (innerLeft - left) * 0.36, (right - innerRight) * 0.36);
  const mouth: UV[] = [
    [left, 0],
    [left, shoulder - corner],
    [innerLeft - corner, shoulder + corner * 0.45],
    [innerLeft + corner, high - corner * 0.35],
    [innerRight - corner, high - corner * 0.35],
    [innerRight + corner, shoulder + corner * 0.45],
    [right, shoulder - corner],
    [right, 0],
  ];
  const outer: UV[] = [
    [-half, 0],
    [-half, shoulder],
    [-half, b.h],
    [innerLeft, b.h],
    [innerRight, b.h],
    [half, b.h],
    [half, shoulder],
    [half, 0],
  ];
  const ridge: { rim: UV; outer: UV; fold: number; scuff: number }[] = [];
  for (let i = 0; i < mouth.length - 1; i++) {
    const a = mouth[i]!,
      c = mouth[i + 1]!,
      dx = c[0] - a[0],
      dy = c[1] - a[1];
    const span = Math.hypot(dx, dy);
    const n = Math.max(2, Math.ceil(span / ((far ? 0.54 : 0.195) * scale)));
    for (let j = 0; j < n; j++) {
      const t = j ? (j + 0.5 * rand() - 0.25) / n : 0;
      const [u, v] = mix(a, c, t);
      const chip = j ? (rand() - 0.56) * Math.min(0.24 * scale, span * 0.55) : 0;
      ridge.push({
        rim: [u + (chip * dy) / span, v - (chip * dx) / span],
        outer: mix(outer[i]!, outer[i + 1]!, t),
        fold: rand() * 0.105 * scale,
        scuff: 0.09 + rand() * 0.16,
      });
    }
  }
  ridge.push({ rim: [right, 0], outer: [half, 0], fold: 0.02, scuff: 0.15 });
  const rim = (k: number, side: number) => {
    const node = ridge[k]!,
      [u, v] = node.rim,
      [x, y] = node.outer;
    const len = Math.hypot(x - u, y - v);
    const p = (out: number, rise: number) =>
      at(...mix(node.rim, node.outer, Math.min(0.93, out / len)), side * (depth + rise));
    const fold = side > 0 ? node.fold : 0.08 * scale - node.fold;
    return [
      p(0, -depth * 0.36),
      p(0.035 + 0.23 * node.fold, fold),
      p(0.085 + node.scuff * 0.2, 0.018),
      p(node.scuff + 0.17, 0.004),
      at(x, y, side * depth),
    ] as const;
  };
  const cut = masonry ? 0x3a352f : 0x1d262c;
  const front = ridge.map((_, i) => rim(i, 1));
  const back = ridge.map((_, i) => rim(i, -1));
  for (let i = 1; i < ridge.length; i++) {
    const a = front[i - 1]!,
      q = front[i]!,
      c = back[i - 1]!,
      d = back[i]!;
    g.quad(a[0], q[0], d[0], c[0], rand() < 0.33 ? cut : masonry ? 0x534c43 : iron);
    for (const [lo, hi] of [
      [a, q],
      [d, c],
    ] as const) {
      g.quad(lo[0], hi[0], hi[1], lo[1], rand() < 0.5 ? cut : masonry ? 0x6c6359 : edge);
      g.quad(lo[1], hi[1], hi[2], lo[2], rand() < 0.26 ? 0xad8260 : masonry ? 0xa59d88 : steel);
      g.quad(lo[2], hi[2], hi[3], lo[3], rand() < 0.62 ? 0x202020 : 0x302c28);
      g.quad(lo[3], hi[3], hi[4], lo[4], paint);
    }
    if (far) continue;
    const node = ridge[i]!;
    if (i % 3 === 0) {
      const [u, v] = mix(node.rim, node.outer, 0.58 * rand() + 0.22);
      const from = at(u, v, depth + 0.012);
      g.tri(a[3], q[2], from, masonry ? 0x433f38 : dark);
      g.rod(a[1], q[1], 0.012, masonry ? 0xc0ae90 : 0xb5b4a1, 3);
    }
    if (i % 6 === 2) {
      // Short bent reinforcing rods and stripped cable tails stick out of the torn core.
      const [u, v] = node.rim;
      const start = at(u, v, depth * 0.36);
      const knee = at(u + 0.04, v - 0.07, depth + 0.09);
      const end = at(u + 0.12 * rand() - 0.06, Math.max(0.03, v - 0.08 - 0.18 * rand()), depth + 0.12 + 0.09 * rand());
      g.rod(start, knee, 0.023, masonry ? cut : copper, 4);
      g.rod(knee, end, 0.018, masonry ? 0x876349 : 0x9e7450, 4);
    }
  }
  for (const s of [-1, 1]) {
    const end = half * s;
    g.quad(at(end, 0, depth), at(end, b.h, depth), at(end, b.h, -depth), at(end, 0, -depth), cut);
    // Surviving factory bands, rivets and the dim metal behind the torn paint.
    for (const [lo, hi] of [
      [-half, left],
      [right, half],
    ] as const) {
      const dir = lo === -half ? 1 : -1;
      const start = dir === 1 ? lo : hi,
        span = hi - lo;
      const stroke = (u: number, y: number, length: number, h: number, color: Colour, lift = 0.012) => {
        const p = (x: number, v: number) => at(start + dir * x, v, (depth + lift) * s);
        g.quad(p(u, y), p(u + length, y), p(u + length, y + h), p(u, y + h), color);
      };
      if (span < 0.39) continue;
      const n = Math.ceil(b.h / (masonry ? 1.17 : 0.43));
      for (let j = 1; j < n; j++) {
        const y = (j * b.h) / n;
        stroke(0.016, y, span * 0.66, 0.02, cut);
        if (!far) stroke(0.038, y + 0.026, span * 0.54, 0.009, masonry ? 0x999584 : edge);
      }
      stroke(0.053, 0.01, 0.13, b.h - 0.02, masonry ? 0x5a5d56 : dark);
      stroke(0.092, 0.05, 0.032, b.h - 0.09, masonry ? 0x978e79 : steel, 0.024);
      if (far) continue;
      for (let j = 0; j < 6; j++) stroke(0.067, 0.16 + (j * (b.h - 0.34)) / 6, 0.061, 0.052, 0x99998a, 0.033);
      if (span > 0.58) {
        stroke(0.19, b.h * 0.48, span * 0.61 - 0.14, 0.147, masonry ? 0x383e39 : 0xa36732);
        for (let j = 0; j < 3; j++) stroke(0.21 + 0.051 * j, b.h * 0.48, 0.022, 0.147, 0xd4b887, 0.025);
      }
    }
  }
  g.quad(at(-half, b.h, -depth), at(-half, b.h, depth), at(half, b.h, depth), at(half, b.h, -depth), paint);
}
