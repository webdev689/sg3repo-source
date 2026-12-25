// What every kind of mission has on its ground: a machine to be kept, and the transmat pad out.
import type { WayOut } from '../../rules/operation.ts';
import { shining } from '../operations/siteKit.ts';
import type { Colour, Point } from '../render/g.ts';
import { gold, ice } from './draw.ts';
import { transmatPad } from './effects.ts';
import { g, prefs } from './frame.ts';
import { grade } from './level.ts';
import { footing, seat } from './settled.ts';
import { clamp, cos, ease, pi, sin } from './shared.ts';

/** How far a pad's deck reaches from its middle, metres. */
const pad = 2;
/** The seconds a pad's poles take to rise. */
const rises = 1.22;

/** Half a machine's width, metres: the rules' `CORE`. */
const core = 1.6;
/** The lamps of a gauge on the machine's sides, and the machine's corners. */
const lamps = 6;
const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => [i, j] as const));

/** A machine with its lamps lit in `ink`, or dark without one, beating `beats` times as fast as the clock. A gauge up
 *  each side is lit as far as `full`, so that how it does can be read from any side of it. */
export function machine(
  { x, z }: { readonly x: number; readonly z: number },
  ink: string | undefined,
  { beats, full, t }: { beats: number; full: number; t: number },
) {
  const under = seat(x, z, core),
    ground = under.high,
    beat = beats ? 0.6 + (prefs.steady ? 0 : 0.3 * sin(t * beats)) : 0.35,
    lit = ink && shining(parseInt(ink.slice(1), 16));
  const box = (dx: number, y: number, dz: number, w: number, h: number, d: number, color: Colour) =>
    g.box(x + dx, ground + y, z + dz, w, h, d, color);
  // At least one lamp shows where its gauge is.
  const shown = lit ? Math.max(1, Math.ceil(full * lamps - 0.5)) : 0;
  const body = () => {
    footing(x, z, core, under, '#1a232b');
    box(0, 0.2, 0, 3.1, 0.4, 3.1, '#2d383f');
    box(0, 0.42, 0, 2.7, 0.1, 2.7, '#4b5963');
    box(0, 1.65, 0, 1.66, 2.4, 1.66, '#1a232b');
    box(0, 2.95, 0, 2.3, 0.3, 2.3, '#66757f');
    box(0, 3.16, 0, 1.5, 0.16, 1.5, '#2d383f');
    box(0, 3.46, 0, 0.5, 0.5, 0.5, '#8896a0');
    for (const [i, j] of corners) {
      box(i * 0.72, 1.65, j * 0.72, 0.5, 2.44, 0.5, '#566570');
      box(i * 1.2, 1.7, j * 1.2, 0.24, 3, 0.24, '#8896a0');
      box(i * 1.2, 0.72, j * 1.2, 0.3, 0.34, 0.3, '#ecb451');
      box(i * 1.2, 3.24, j * 1.2, 0.3, 0.12, 0.3, lit ?? '#1a232b');
      g.rod([x + i * 1.2, ground + 2.5, z + j * 1.2], [x + i * 0.8, ground + 1.9, z + j * 0.8], 0.06, '#1a232b', 4);
    }
    for (let n = 0; n < lamps; n++) {
      const color = lit && n < shown ? lit : '#33424d';
      for (const side of [-1, 1]) {
        box(side * 0.86, 0.86 + n * 0.32, 0, 0.06, 0.2, 0.62, color);
        box(0, 0.86 + n * 0.32, side * 0.86, 0.62, 0.2, 0.06, color);
      }
    }
  };
  g.cache(`machine/${x}/${z}`, body, [ground, ink, shown].join(), 'visible');
  if (ink) for (const [i, j] of corners) g.glow(x + i * 1.2, ground + 3.34, z + j * 1.2, 0.6, ink, beat);
  if (ink) g.glow(x, ground + 3.9, z, 1.4, ink, beat);
}

/** The circle something works in, laid on the ground, dashed or whole so that it is told apart without its colour. */
export function groundRing(x: number, z: number, radius: number, color: string, dashed: boolean, wide = 0.035) {
  const parts = 72,
    at = (i: number): Point => {
      const a = (i * 2 * pi) / parts,
        [u, v] = [x + cos(a) * radius, z + sin(a) * radius];
      return [u, grade(u, v) + 0.05, v];
    };
  for (let i = 0; i < parts; i++) {
    const [from, to] = [at(i), at(i + 0.93)];
    // None of it goes up a wall of rock, where nobody can stand.
    if ((!dashed || i % 3) && Math.abs(to[1] - from[1]) < (radius * 5.8) / parts) g.rod(from, to, wide, color, 4);
  }
}

/** The same circle where only its colour or its dashes ever change: it is built once for each. */
export function stillRing(x: number, z: number, radius: number, color: string, dashed: boolean) {
  const draw = () => groundRing(x, z, radius, color, dashed);
  g.cache(`ring/${x}/${z}/${radius}`, draw, [grade(x, z), color, dashed].join(), 'visible');
}

/** The way out: the yard's own pad, dark until the squad may leave, and the circle it takes them from. */
export function wayOut({ x, z, radius, phase, clock, span }: WayOut, t: number) {
  const ground = seat(x, z, pad);
  g.cache(`pad/${x}/${z}`, () => footing(x, z, pad * 0.72, ground, '#1a232b'), String(ground.high), 'visible');
  const open = phase === 'closing' || phase === 'gone',
    called = phase === 'arriving' || open;
  transmatPad(t, {
    x,
    y: ground.high,
    z,
    active: called,
    on: open,
    charge: phase === 'arriving' ? clamp(1 - clock / span) : open ? 1 : 0,
    rise: open ? 1 : phase === 'arriving' ? ease((span - clock) / rises) : 0,
    leaving: 0,
  });
  if (phase !== 'locked') stillRing(x, z, radius, open ? ice : gold, !open);
}
