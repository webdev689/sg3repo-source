// What every kind of mission has on its ground: a machine to be kept, and the transmat pad out.
import type { WayOut } from '../../rules/operation.ts';
import { shining } from '../operations/siteKit.ts';
import type { Colour, Point } from '../render/g.ts';
import { gold, ice } from './draw.ts';
import { transmatPad } from './effects.ts';
import { g, prefs } from './frame.ts';
import { grade } from './level.ts';
import { jacket, reading, type Mode } from './machinePanels.ts';
import { footing, seat } from './settled.ts';
import { clamp, cos, ease, pi, sin } from './shared.ts';

/** How far a pad's deck reaches from its middle, metres. */
const pad = 2;
/** The seconds a pad's poles take to rise. */
const rises = 1.22;

/** Half a machine's width, metres: the rules' `CORE`. */
export const core = 1.6;
/** The four corners of a thing on the ground, as sides of its middle. */
export const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => [i, j] as const));

/** A machine with its lamps lit in `ink`, or dark without one, beating `beats` times as fast as the clock. A gauge up
 *  each side is lit as far as `full`, so that how it does can be read from any side of it. */
export function machine(
  { x, z }: { readonly x: number; readonly z: number },
  ink: string | undefined,
  { mode, beats, full, t }: { mode: Mode; beats: number; full: number; t: number },
) {
  const under = seat(x, z, core),
    ground = under.high,
    beat = beats ? 0.6 + (prefs.steady ? 0 : 0.3 * sin(t * beats)) : 0.35,
    lit = ink && shining(parseInt(ink.slice(1), 16));
  const box = (dx: number, y: number, dz: number, w: number, h: number, d: number, color: Colour) =>
    g.box(x + dx, ground + y, z + dz, w, h, d, color);
  const armoured = mode === 'defense' || mode === 'lost';
  const drum = (low: number, high: number, r: number, color: Colour) =>
    g.rod([x, ground + low, z], [x, ground + high, z], r, color, 8);
  const pipe = (r: number, color: Colour, ...way: Point[]) => {
    for (let n = 1; n < way.length; n++) {
      const [from, to] = [way[n - 1]!, way[n]!].map(([u, v, w]): Point => [x + u, ground + v, z + w]) as [Point, Point];
      g.rod(from, to, r, color, 6);
    }
  };
  const body = () => {
    footing(x, z, core, under, '#1a232b');
    // A stepped foot with a tread plate on each side.
    box(0, 0.2, 0, 3.1, 0.4, 3.1, '#2d383f');
    box(0, 0.44, 0, 2.74, 0.1, 2.74, '#4b5963');
    for (const side of [-1, 1]) {
      box(side * 1.5, 0.43, 0, 0.16, 0.07, 1.5, '#8896a0');
      box(0, 0.43, side * 1.5, 1.5, 0.07, 0.16, '#8896a0');
    }
    // The core, bound by collars, with a panel for the gauge on each side of it.
    drum(0.46, 2.84, 0.8, '#1a232b');
    for (const [low, high, r] of [
      [0.48, 0.66, 1.02],
      [1.7, 1.78, 0.86],
      [2.68, 2.84, 0.98],
    ] as const)
      drum(low, high, r, '#66757f');
    for (const side of [-1, 1]) {
      box(side * 0.76, 1.68, 0, 0.16, 2, 0.86, '#39454d');
      box(0, 1.68, side * 0.76, 0.86, 2, 0.16, '#39454d');
    }
    // The head: fins between two plates, and the mast it works by.
    drum(2.84, 2.98, 1.26, '#66757f');
    drum(2.98, 3.2, 0.94, '#1a232b');
    for (let n = 0; n < 8; n++) {
      const a = (n * pi) / 4 + pi / 8;
      g.box(x + sin(a) * 0.98, ground + 3.08, z + cos(a) * 0.98, 0.07, 0.2, 0.46, '#8896a0', a);
    }
    drum(3.2, 3.32, 1.12, '#4b5963');
    drum(3.32, 3.5, 0.46, '#2d383f');
    drum(3.5, 3.72, 0.26, '#8896a0');
    drum(3.56, 3.62, 0.38, lit ?? '#33424d');
    for (const [i, j] of corners) {
      box(i * 1.2, 1.7, j * 1.2, 0.2, 3, 0.2, '#8896a0');
      box(i * 1.2, 0.56, j * 1.2, 0.46, 0.16, 0.46, '#566570');
      box(i * 1.2, 0.8, j * 1.2, 0.3, 0.3, 0.3, '#ecb451');
      box(i * 1.2, 2.96, j * 1.2, 0.34, 0.2, 0.34, '#566570');
      box(i * 1.2, 3.16, j * 1.2, 0.28, 0.2, 0.28, '#1a232b');
      box(i * 1.2, 3.28, j * 1.2, 0.3, 0.08, 0.3, lit ?? '#1a232b');
      // Tied to the core above, and fed from the foot by a pipe that bends in under the upper collar.
      pipe(0.07, '#566570', [i * 1.16, 2.86, j * 1.16], [i * 0.62, 2.42, j * 0.62]);
      pipe(0.09, '#8a5a33', [i * 0.98, 0.5, j * 0.7], [i * 0.98, 1.3, j * 0.7], [i * 0.6, 1.62, j * 0.56]);
      pipe(0.05, '#1a232b', [i * 0.7, 0.5, j * 1.04], [i * 0.7, 2.1, j * 1.04], [i * 0.52, 2.5, j * 0.66]);
    }
    jacket(x, ground, z, armoured);
  };
  g.cache(`machine/${x}/${z}`, body, [under.low, ground, ink, armoured].join(), 'both');
  reading(x, ground, z, mode, full, ink);
  if (ink) for (const [i, j] of corners) g.glow(x + i * 1.2, ground + 3.34, z + j * 1.2, 0.6, ink, beat);
  if (ink) g.glow(x, ground + 3.9, z, 1.4, ink, beat);
}

/** The circle something works in, laid on the ground, dashed or whole so that it is told apart without its colour. */
export function groundRing(
  x: number,
  z: number,
  radius: number,
  color: string,
  dashed: boolean,
  wide = 0.035,
  lift = 0,
) {
  const parts = 72,
    at = (i: number): Point => {
      const a = (i * 2 * pi) / parts,
        [u, v] = [x + cos(a) * radius, z + sin(a) * radius];
      return [u, grade(u, v) + lift + 0.05, v];
    };
  for (let i = 0; i < parts; i++) {
    const [from, to] = [at(i), at(i + 0.93)];
    // None of it goes up a wall of rock, where nobody can stand.
    if ((!dashed || i % 3) && Math.abs(to[1] - from[1]) < (radius * 5.8) / parts) g.rod(from, to, wide, color, 4);
  }
}

/** The same circle where only its colour or its dashes ever change: it is built once for each. */
export function stillRing(x: number, z: number, radius: number, color: string, dashed: boolean, lift = 0) {
  const draw = () => groundRing(x, z, radius, color, dashed, 0.035, lift);
  g.cache(`ring/${x}/${z}/${radius}`, draw, [grade(x, z), color, dashed, lift].join(), 'visible');
}

/** The way out: the yard's own pad, dark until the squad may leave, and the circle it takes them from. */
export function wayOut(exit: WayOut, t: number, lift = 0) {
  const { x, z, radius, phase, clock, span } = exit;
  const ground = seat(x, z, pad);
  g.cache(`pad/${x}/${z}`, () => footing(x, z, pad * 0.72, ground, '#1a232b'), String(ground.high), 'visible');
  const open = phase === 'closing',
    called = phase === 'arriving' || open;
  transmatPad(t, {
    x,
    y: ground.high,
    z,
    active: called,
    on: open,
    charge: phase === 'arriving' ? clamp(1 - clock / span) : open ? 1 : 0,
    rise: open ? 1 : phase === 'arriving' ? ease((span - clock) / rises) : 0,
    leaving: open && !prefs.steady ? ease(1 - clock / 0.7) : 0,
  });
  if (phase === 'locked' || phase === 'gone') return;
  stillRing(x, z, radius, open ? ice : gold, !open, lift);
  approach(exit, lift);
}

/** Eight guides turn inward when the squad can leave. The lamps at each approach empty in step with the exit clock. */
function approach({ x, z, radius, phase, clock, span }: WayOut, lift: number) {
  const open = phase === 'closing',
    ticks = open ? Math.ceil(clamp(clock / span) * 5) : 0,
    lamp = shining(open && ticks > 1 ? 0x8ededa : 0xf5bf75);
  const draw = () => {
    for (let i = 0; i < 8; i++) {
      const a = (i * pi) / 4,
        c = cos(a),
        s = sin(a);
      const p = (u: number, inset: number): Point => {
        const r = radius - inset,
          px = x + c * r - s * u,
          pz = z + s * r + c * u;
        return [px, grade(px, pz) + lift + 0.085, pz];
      };
      const line = (a: Point, b: Point, col: Colour) => {
        if (Math.abs(a[1] - b[1]) < 0.42) g.rod(a, b, 0.048, col, 4);
      };
      if (open) {
        for (const side of [-1, 1]) line(p(side * 0.43, 0.49), p(0, 0.93), lamp);
        for (let j = 0; j < 5; j++)
          line(p((j - 2) * 0.26 - 0.088, 0.23), p((j - 2) * 0.26 + 0.088, 0.23), j < ticks ? lamp : '#34404a');
      } else {
        for (const side of [-1, 1]) line(p(side * 0.47, 0.19), p(side * 0.47, 0.66), lamp);
      }
    }
  };
  g.cache(`approach/${x}/${z}`, draw, [grade(x, z), radius, open, ticks, lift].join(), 'visible');
}
