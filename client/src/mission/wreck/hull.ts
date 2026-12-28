// The wreck's structure: the corridor's cross section, its frames, its plated shell, the end bulkheads and the inset
// rings of the transfer bay and the nave.
import type { G, Point } from '../render/g.ts';
import { abyss, brass, plate, verdigris } from './insignia.ts';
import type { P3 } from './kit.ts';
import {
  TAU,
  black,
  cold,
  copper,
  cos,
  dark,
  edge,
  floor,
  iron,
  min,
  mix,
  reflected,
  seed,
  sin,
  tint,
  warm,
} from './kit.ts';
import { skin } from './skins.ts';

// Y-up. Burst ribs on the wall never enter the safe width. The cross section
// includes an undercut shoe, high shoulder, cable shelf and shallow vault.
function section(s: number, w: number, h: number, q: number): [number, number][] {
  const ch = w > 5 ? 2.25 : w < 3 ? 0.6 : 1.08;
  return [
    [s * (w - 0.43 - q), 0],
    [s * (w - q), 0.68],
    [s * (w - q), h - ch],
    [s * (w - ch - 0.45 * q), h - q],
    [0, h - q],
  ];
}

/** A frame round the corridor at `z`, `d` deep and `q` thick; a heavy one carries trims, a lamp and a bracket. */
export function arc(g: G, w: number, h: number, z: number, d: number, q: number, heavy: boolean): void {
  const front = heavy ? edge : iron;
  for (const s of [-1, 1]) {
    const a = section(s, w, h, 0),
      b = section(s, w, h, q),
      c = section(s, w, h, q + 0.035);
    for (let i = 0; i < 4; i++) {
      for (const k of [-1, 1]) {
        const u = z + k * d;
        g.quad([...a[i]!, u], [...a[i + 1]!, u], [...b[i + 1]!, u], [...b[i]!, u], i === 0 ? plate : front);
      }
      g.quad(
        [...b[i]!, z - d],
        [...b[i + 1]!, z - d],
        [...b[i + 1]!, z + d],
        [...b[i]!, z + d],
        i === 1 ? plate : abyss,
      );
      if (heavy) {
        g.quad(
          [...c[i]!, z - 0.052],
          [...c[i + 1]!, z - 0.052],
          [...c[i + 1]!, z + 0.052],
          [...c[i]!, z + 0.052],
          i === 2 ? verdigris : brass,
        );
      }
    }
    if (heavy) {
      const x = s * (w - q - 0.05);
      for (let k = 0; k < 2; k++) {
        g.box(x, 0.92 + k * 0.09, z, 0.12, 0.052, d * 1.88, k ? black : verdigris);
      }
      g.box(x, h - (w > 5 ? 3 : 1.65), z, 0.11, 0.74, d * 1.8, reflected(black, cold, 0.23));
      g.box(x - s * 0.071, h - (w > 5 ? 3 : 1.65), z, 0.045, 0.56, d * 1.4, cold);
    }
  }
}

/** The plated corridor from `a` to `b`, `w` half-wide and `h` tall: deck, walls, vault, rails and service runs. */
export function shell(g: G, w: number, h: number, a: number, b: number): void {
  const large = w > 5,
    out = w < 3;
  const r = seed(6784 + a);
  const deck = (l: number, u: number, z: number, v: number, kind: string, id: number) =>
    g.tile(skin(kind, id), [l, 0, z], [u, 0, z], [u, 0, v], [l, 0, v]);
  for (let z = a; z < b; z += 2) {
    const n = min(z + 2, b);
    for (const s of [-1, 1]) {
      deck(0, s * 1.52, z, n, 'deck', floor(r() * 4));
      deck(s * 1.52, s * 2.14, z, n, 'seam', 0);
      const count = large ? 4 : 1;
      for (let k = 0; k < count; k++) {
        const dx = (w - 2.14) / count;
        deck((2.14 + k * dx) * s, (2.14 + (k + 1) * dx) * s, z, n, 'deck', floor(r() * 4));
      }
      const p = section(s, w, h, 0).map(([x, y]): P3 => [x, y, z]);
      for (let k = 0; k < 4; k++) {
        const parts = k === 1 && large ? 3 : k === 3 && large ? 3 : 1;
        for (let l = 0; l < parts; l++) {
          const u = mix(p[k]!, p[k + 1]!, l / parts),
            v = mix(p[k]!, p[k + 1]!, (l + 1) / parts),
            m: P3 = [u[0], u[1], n],
            o: P3 = [v[0], v[1], n];
          if (k === 0) g.quad(u, v, o, m, abyss);
          else g.tile(k === 1 ? skin('wall', floor(r() * 4)) : skin('roof', 0), v, o, m, u);
        }
      }
    }
  }
  const len = b - a,
    mid = (a + b) * 0.5;
  for (const s of [-1, 1]) {
    g.box(s * 1.505, 0.006, mid, 0.043, 0.012, len, tint(brass, 0.84));
    g.box(s * 2.145, 0.004, mid, 0.036, 0.008, len, edge);
    g.box(s * (w - 0.08), 0.73, mid, 0.2, 0.13, len, black);
    g.box(s * (w - 0.15), 0.78, mid, 0.095, 0.044, len, edge);
    const v = h - (large ? 2.38 : out ? 0.82 : 1.24);
    g.box(s * (w - 0.06), v, mid, 0.15, 0.28, len, black);
    for (let k = 0; k < 3; k++) {
      const x = s * (w - (large ? 2.46 : out ? 0.75 : 1.21) - 0.18 * k),
        y = h - 0.13;
      g.rod([x, y, a], [x, y, b], k === 1 ? 0.094 : 0.066, [dark, iron, copper][k]!, 6);
    }
    g.box(0.69 * s, h - 0.08, mid, 0.16, 0.19, len, black);
    g.box(0.69 * s, h - 0.15, mid, 0.08, 0.08, len, edge);
    for (let z = a + 1; z < b; z += 4) {
      const lit = r() > 0.24;
      g.box(s * 1.54, 0.017, z, 0.14, 0.018, 0.28, lit ? reflected(brass, warm, 0.26) : brass);
      g.box(s * 1.54, 0.032, z, 0.08, 0.019, 0.17, lit ? warm : iron);
      const x = s * (w - 0.14);
      g.box(x, v, z, 0.14, 0.1, 1.72, r() > 0.3 ? verdigris : dark);
      if (!large && r() < 0.78) {
        const lens = r() > 0.24 ? '#93b7bd' : dark;
        g.box(0.42 * s, h - 0.11, z, 0.29, 0.15, 1.29, lens === dark ? dark : reflected(dark, lens, 0.28));
        g.box(0.42 * s, h - 0.19, z, 0.14, 0.03, 1.18, lens);
      }
    }
  }
}

// Six-sided inset ring. Used as a floor guide in the transfer bay, and
// rotated upright to form the two broken arches of the frigate's nave.
/** Segments `lo` to `hi` of an `n`-sided ring between `outer` and `inner`, flat on the deck or `vertical`. */
export function ring(
  g: G,
  xyz: Point,
  outer: number,
  inner: number,
  n: number,
  lo: number,
  hi: number,
  col: string | readonly string[],
  vertical = false,
  offset = 0,
): void {
  const p = (a: number, r: number): P3 => [
    xyz[0] + cos(a) * r,
    xyz[1] + (vertical ? sin(a) * r : 0),
    xyz[2] + (vertical ? 0 : sin(a) * r),
  ];
  for (let i = lo; i < hi; i++) {
    const a = (TAU * i) / n + offset,
      b = a + TAU / n;
    g.quad(p(a, outer), p(b, outer), p(b, inner), p(a, inner), typeof col === 'string' ? col : col[i % col.length]!);
  }
}

/** The bulkhead at `z` closing a `width`-wide, `height`-tall section round a `left`-wide, `up`-tall opening. */
export function cap(g: G, z: number, width: number, height: number, left: number, up: number, s: number): void {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const u = side * (left + ((width - left) * i) / 3),
        v = u + (side * (width - left)) / 3;
      for (let y = 0; y < height; y += 2) {
        const q = min(height, y + 2);
        g.tile(skin('wall', i), [u, q, z], [v, q, z], [v, y, z], [u, y, z]);
      }
    }
  }
  if (up < height) g.quad([-left, up, z], [left, up, z], [left, height, z], [-left, height, z], plate);
  if (left > 0) {
    for (const k of [-1, 1]) {
      const x = k * (left + 0.22),
        ch = left > 3 ? 1.08 : 0.6;
      // Flush corner plates close the triangular spaces outside the vault.
      g.tri([k * left, up, z], [k * (left - ch), up, z], [k * left, up - ch, z], iron);
      g.tri([k * left, 0, z], [k * (left - 0.43), 0, z], [k * left, 0.68, z], dark);
      g.box(x, up * 0.5, z + s * 0.18, 0.42, up, 0.36, iron);
      g.box(x - k * 0.15, up * 0.5, z + s * 0.37, 0.067, up, 0.063, brass);
      g.box(x + k * 0.04, 1.6, z + s * 0.38, 0.105, 1.48, 0.052, verdigris);
    }
    g.box(0, up + 0.23, z + s * 0.17, 2 * left + 0.9, 0.46, 0.38, dark);
    for (let i = -1; i < 2; i++) g.box(i * 0.84, up + 0.23, z + s * 0.39, 0.68, 0.095, 0.08, warm);
  }
}
