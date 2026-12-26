// The Axis over a field: a needle of crystal the height of a mountain hung in the sky, blades of it folded round a
// light, broken rings turning about it, and the flesh that trails from its foot. What it is, the game does not say.
import { FINISH } from '../render/geometry.ts';
import type { Colour, G, Point } from '../render/g.ts';
import { cl, cos, max, mix, PI, sin, sm, tau, vein, type V } from './kit.ts';
import { marrow, scab, tendril } from './infection.ts';

const lit = (rgb: number): Colour => (FINISH.light << 24) | rgb;
const GOLD = lit(0xffe2a6),
  EMBER = lit(0xff5a3a);
const hide = ['#12070f', '#1d0a17', '#2b0f1f', '#431526', '#651a2d', '#8c2135'] as const;

/** How far above and below its light the needle runs, metres. */
const CROWN = 280;
const ROOT = 192;

export interface Axis {
  readonly x: number;
  /** The height of its light. */
  readonly y: number;
  readonly z: number;
  /** How far its blades and rings are open, 0 to 1. */
  readonly open: number;
  /** How hard its light burns: 1 at rest. */
  readonly power: number;
}

// The field and the bridge see the same mesh, through different projections.
export type AxisDrawing = Pick<G, 'tri' | 'quad' | 'rod' | 'glow'>;

type Turned = (r: number, a: number, h: number) => V;

/** A long crystal from `foot` to `tip` through its widest ring, in `n` faces, a lit seam down every third edge. */
function needle(g: AxisDrawing, at: Turned, r: number, belly: number, tip: number, n: number, spin: number) {
  const ring = (k: number, h: number, twist = 0) =>
    Array.from({ length: n }, (_, i) => at(r * k * (i % 2 ? 0.74 : 1), spin + twist + (i * tau) / n, h));
  const rows = [
    ring(0.5, 0),
    ring(1, belly * 0.55, 0.1),
    ring(0.84, belly, 0.16),
    ring(0.42, mix(belly, tip, 0.52), 0.26),
  ];
  const end = at(0, 0, tip);
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    for (let j = 1; j < rows.length; j++)
      g.quad(rows[j - 1]![i]!, rows[j - 1]![k]!, rows[j]![k]!, rows[j]![i]!, hide[(i * 2 + j) % hide.length]!);
    g.tri(rows[3]![i]!, rows[3]![k]!, end, hide[(i + 3) % hide.length]!);
    if (i % 3) continue;
    for (let j = 1; j < rows.length; j++) g.rod(rows[j - 1]![i]!, rows[j]![i]!, r * 0.03, EMBER, 3);
    g.rod(rows[3]![i]!, end, r * 0.022, EMBER, 3);
  }
}

/** One of the blades round its light: a curved wall of crystal that stands away from it as it opens. */
function blade(g: AxisDrawing, at: Turned, a: number, open: number, high: number) {
  const steps = 9;
  const edge = (k: number, side: number): V => {
    const lift = (k - 0.42) * high;
    const out =
      mix(22, 36 + 63 * sin(PI * min01(k * 1.04)) ** 0.8, open) * (0.35 + 0.65 * sin(PI * min01(0.08 + k * 0.92)));
    const wide = 0.33 * sin(PI * min01(0.04 + k * 0.94)) ** 0.7;
    return at(out, a + side * wide + 0.35 * open * k, lift);
  };
  for (let i = 0; i < steps; i++) {
    const [p, q] = [i / steps, (i + 1) / steps];
    const spine = (k: number): V => {
      const [l, r] = [edge(k, -1), edge(k, 1)];
      const out = edge(k, 0);
      return [mix((l[0] + r[0]) / 2, out[0], 1.25), out[1], mix((l[2] + r[2]) / 2, out[2], 1.25)];
    };
    const [sp, sq] = [spine(p), spine(q)];
    g.quad(edge(p, -1), sp, sq, edge(q, -1), hide[(i + 1) % 5]!);
    g.quad(sp, edge(p, 1), edge(q, 1), sq, hide[(i + 3) % 6]!);
    if (i % 2) g.rod(sp, sq, 0.55, EMBER, 3);
    if (i > 1 && i < 7) g.rod(edge(p, 1), edge(q, 1), 0.7, marrow[i % 4]!, 4);
  }
}
const min01 = (v: number) => cl(v);

/** A broken ring of shards round it, tilted and turning on its own. */
function halo(
  g: AxisDrawing,
  core: Point,
  r: number,
  n: number,
  tilt: number,
  turn: number,
  open: number,
  size: number,
) {
  const [ct, st] = [cos(tilt), sin(tilt)];
  for (let i = 0; i < n; i++) {
    // A gap or two in it: it was never whole.
    if (i % 11 === 4 || i % 17 === 9) continue;
    const a = turn + (i * tau) / n;
    const far = r * mix(0.3, 1, open) * (1 + 0.035 * sin(i * 2.4));
    const place = (d: number, along: number, up: number): V => {
      const b = a + along / far;
      const [u, w] = [(far + d) * cos(b), (far + d) * sin(b)];
      return [core[0] + u, core[1] + up * ct - w * st, core[2] + w * ct + up * st];
    };
    const s = size * (0.7 + 0.5 * Math.abs(sin(i * 5.3))),
      long = s * 2.5;
    const [head, tail, out, back, top, low] = [
      place(0, long, 0),
      place(0, -long, 0),
      place(s, 0, 0),
      place(-s, 0, 0),
      place(0, 0, s * 0.7),
      place(0, 0, -s * 0.7),
    ];
    for (const [j, [p, q]] of (
      [
        [out, top],
        [top, back],
        [back, low],
        [low, out],
      ] as const
    ).entries()) {
      g.tri(head, p, q, hide[(i + j) % 6]!);
      g.tri(tail, q, p, vein[1 + ((i + j) % 4)]!);
    }
    if (i % 3 === 0) g.rod(tail, head, s * 0.12, i % 2 ? GOLD : EMBER, 3);
  }
}

/** Draws it at `t`. Under reduced motion nothing in it turns or beats. */
export function drawAxisBody(g: AxisDrawing, { x, y, z, open, power }: Axis, t: number, steady: boolean) {
  const clock = steady ? 0 : t;
  const turned =
    (flip: 1 | -1): Turned =>
    (r, a, h) => [x + r * cos(a), y + flip * h, z + r * sin(a)];
  const spin = clock * 0.05;
  needle(g, turned(1), 25, 50, CROWN, 9, spin);
  needle(g, turned(-1), 21, 36, ROOT, 9, -spin);
  for (let i = 0; i < 6; i++) blade(g, turned(1), spin * 1.6 + 0.2 + (i * tau) / 6, open, i % 2 ? 156 : 206);
  const core: Point = [x, y, z];
  halo(g, core, 122, 40, 0.24, clock * 0.11, open, 3.6);
  halo(g, core, 176, 54, -0.35, -clock * 0.075, open, 4.8);
  halo(g, core, 248, 72, 0.1, clock * 0.045, open, 3.4);
  // The flesh that hangs from it, stirring as if in water.
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10 + 0.3,
      long = (94 + 40 * sin(i * 3.1)) * (0.4 + 0.6 * open);
    const line = Array.from({ length: 9 }, (_, j): V => {
      const k = j / 8;
      const sway = 13 * k * sin(clock * 0.4 + i * 1.7 + k * 2.4);
      const r = 14 + 26 * sin(k * PI * 0.8) * open;
      return [x + r * cos(a) + sway, y - 38 - k * long, z + r * sin(a) + 0.7 * sway];
    });
    tendril(g, line, 3.7 - 0.13 * i, i % 3 ? scab : marrow);
  }
  // Its light: a white middle, and the long bright line it stands on.
  const beat = steady ? 1 : 1 + 0.07 * sin(t * 1.9);
  const p = power * beat;
  g.glow(...core, 310 * (0.5 + 0.5 * open), '#8c1f2c', 0.55 * p);
  g.glow(...core, 136, '#ff6a40', 0.8 * p);
  g.glow(...core, 60, '#ffd79a', 1.5 * p);
  g.glow(...core, 26, '#ffffff', 2.2 * p);
  for (let i = 1; i < 7; i++) {
    const fall = 1 - i / 7;
    g.glow(x, y + i * 32, z, 39 * fall, '#ff7d4c', 0.6 * fall * p);
    g.glow(x, y - i * 26, z, 36 * fall, '#ff7d4c', 0.6 * fall * p);
  }
}

/** The strike from its foot to the ground at `floor`: `force` 0 to 1. */
export function drawAxisBeam(
  g: AxisDrawing,
  { x, y, z }: Axis,
  floor: number,
  force: number,
  t: number,
  steady: boolean,
) {
  if (force <= 0) return;
  const beat = steady ? 1 : 0.88 + 0.12 * sin(t * 47);
  const foot = y - ROOT;
  g.rod([x, floor - 3, z], [x, foot + 36, z], 4.2 * force * beat, lit(0xfff3d6), 9);
  // Three burning cords wound about it.
  for (let i = 0; i < 3; i++) {
    let last: Point | undefined;
    for (let j = 0; j <= 14; j++) {
      const a = (i * tau) / 3 + j * 0.62 - (steady ? 0 : t * 5);
      const p: Point = [x + 9 * force * cos(a), floor + ((foot + 20 - floor) * j) / 14, z + 9 * force * sin(a)];
      if (last) g.rod(last, p, 1.1 * force, i ? EMBER : GOLD, 5);
      last = p;
    }
  }
  for (let i = 0; i < 8; i++)
    g.glow(x, floor + ((foot - floor) * i) / 7, z, 38 * force * beat, '#ff6a3c', 0.75 * force);
  g.glow(x, floor + 6, z, max(20, 120 * sm(force)), '#ffcf92', 1.4 * force);
  g.glow(x, floor + 3, z, 46 * force, '#ffffff', 2 * force);
}
