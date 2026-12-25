// Where each round of a gun run lands: a flash, then what it knocks out of soil, stone, metal or flesh.
import { add, along, type Brush, clamp, cos, exp, norm, rng, sin, STYLE, TONE, type V } from './kit.ts';

const { smoke, soot, dirt, sand, rock, ochre, gold, orange, ember, ruby, blood, white } = TONE;

/** What a round or a blast struck. */
export type Struck = 'soil' | 'stone' | 'metal' | 'flesh';
/** What the stuff the rules name breaks and marks as. */
export const struckOf = (on: string): Struck =>
  on === 'metal' || on === 'crate' ? 'metal' : on === 'wall' || on === 'paved' ? 'stone' : 'soil';

/** One round landing. Soil jumps in a tall thin spout and hangs; metal and stone throw sparks back. */
export interface Round {
  at: V;
  /** The way it flew, the way the surface faces, and the way it was thrown off if it skipped. */
  d: V;
  n: V;
  off?: V | undefined;
  on: Struck;
  born: number;
  seed: number;
}

export function spout(brush: Brush, e: Round, t: number, steady: boolean): void {
  const c = along(e.at, e.n, 0.07);
  const r = rng(e.seed);
  if (t < 0.13) {
    const h = clamp(1 - t / 0.13);
    if (steady) brush.glow(c, 1.1, orange, 0.24 * h);
    else {
      const flesh = e.on === 'flesh';
      brush.glow(along(c, e.n, 0.3), flesh ? 0.9 : 2.1, flesh ? ember : orange, 0.7 * h);
      brush.glow(c, 0.75, gold, h);
      const size = 0.3 + t * 4.4;
      brush.haze(
        along(c, e.n, 0.22),
        size,
        size + 0.04,
        white,
        clamp(1.5 * h),
        e.seed % 31,
        1.5 * h + 0.35,
        STYLE.fire,
      );
    }
  }
  if (e.on === 'flesh') return blooded(brush, e, c, r, t);
  if (e.on === 'soil') soiled(brush, e, c, r, t);
  else chipped(brush, e, c, r, t);
  if (e.seed % 3 || t < 0.3 || t > 6.5) return;
  for (let j = 0; j < 4; j++) {
    const age = (t * 0.55 + j * 0.25 + r()) % 1;
    const w = 0.05 + 0.2 * age;
    const q = add(c, [0.16 * sin(age * 5 + j) + age * 0.55, 0.1 + age * 1.7, 0.1 * cos(age * 4) + age * 0.12]);
    const a = 0.34 * clamp(age * 6) * (1 - age) * clamp((6.5 - t) * 0.5);
    brush.haze(q, w, w * 1.5, smoke, a, (e.seed % 23) + j * 7 + t * 0.2);
  }
}

function blooded(brush: Brush, e: Round, c: V, r: () => number, t: number): void {
  if (t > 0.62) return;
  for (let j = 0; j < 6; j++) {
    const go = 1.2 + 3.6 * r();
    const x = (e.d[0] * go + (r() - 0.5) * 2) * t;
    const y = (0.3 + 1.9 * r()) * t - 4 * t * t;
    const q = add(c, [x, y, (e.d[2] * go + (r() - 0.5) * 2) * t]);
    const w = 0.09 + 0.12 * r() + t * 0.5;
    brush.haze(q, w, w * 0.9, j % 3 ? blood : ruby, 0.8 * clamp(1 - t / 0.62), r() * 31 + t);
  }
}

function soiled(brush: Brush, e: Round, c: V, r: () => number, t: number): void {
  const [jump, lean, tone] = [6.4 + 5.2 * r(), 0.5 + r(), r()];
  if (t < 1.9)
    for (let j = 0; j < 7; j++) {
      const lag = t - j * 0.04;
      if (lag <= 0) continue;
      const x = e.d[0] * lean * lag + (r() - 0.5) * lag * 1.1 + 0.18 * lag * lag;
      const y = jump * (1 - j * 0.09) * lag - 6.1 * lag * lag;
      const q = add(c, [x, y, e.d[2] * lean * lag + (r() - 0.5) * lag * 1.1]);
      if (y < -0.3) continue;
      const w = 0.13 + 0.07 * r() + lag * (0.34 + 0.1 * j);
      const a = clamp(1.35 - t * 0.72) * (0.94 - 0.07 * j);
      const tint = j % 3 === 0 ? rock : tone > 0.5 ? dirt : sand;
      brush.haze(q, w, w * (1.9 - lag * 0.5), tint, a, r() * 37 + t * 0.6, 0.7 * clamp(1 - t * 6));
    }
  // The dust of each joins the next, and the lane stands under it for a while.
  if (t > 0.12 && t < 4.6)
    for (let j = 0; j < 3; j++) {
      const w = 0.5 + 0.4 * r() + t * 0.34;
      const x = (r() - 0.5) * 1.3 + t * 0.38;
      const y = 0.35 + 0.6 * r() + t * (0.16 + 0.14 * r());
      const q = add(c, [x, y, (r() - 0.5) * 1.3 + t * 0.1]);
      const a = 0.2 * clamp((t - 0.12) * 4) * clamp((4.6 - t) * 0.42);
      brush.haze(q, w * 1.25, w * 0.72, j ? ochre : dirt, a, r() * 31 + t * 0.16);
    }
}

function chipped(brush: Brush, e: Round, c: V, r: () => number, t: number): void {
  const metal = e.on === 'metal';
  if (t < 1.3)
    for (let j = 0; j < 5; j++) {
      const go = (0.5 + 1.5 * r()) * (1 - exp(-t * 5));
      const x = e.n[0] * go + (r() - 0.5) * go + 0.3 * t;
      const y = e.n[1] * go + (r() - 0.3) * go * 0.7 + 0.2 * t;
      const q = add(c, [x, y, e.n[2] * go + (r() - 0.5) * go]);
      const w = 0.16 + 0.16 * r() + t * 0.36;
      const tint = metal ? (j % 2 ? smoke : soot) : j % 2 ? ochre : rock;
      brush.haze(q, w, w, tint, 0.5 * clamp(1 - t / 1.3), r() * 31 + t * 0.5, 0.6 * clamp(1 - t * 7));
    }
  if (t >= 0.5) return;
  for (let j = 0; j < (metal ? 12 : 6); j++) {
    const v = 3 + 9 * r();
    const out = norm(add(e.off ?? e.n, [(r() - 0.5) * 1.5, (r() - 0.4) * 1.5, (r() - 0.5) * 1.5]));
    const life = 0.14 + 0.34 * r();
    if (t > life) continue;
    const path = (s: number) => add(along(c, out, v * s), [0, -7.4 * s * s, 0]);
    const a = clamp(1.4 - (t / life) * 1.4);
    brush.streak(path(Math.max(0, t - 0.04)), path(t + 0.012), 0.014, a, STYLE.streak, 0, 0.9, j % 2 ? gold : white);
  }
}
