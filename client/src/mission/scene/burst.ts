// The particles of a hit, a kill or a rupture. ChatGPT's rules made them with `Math.random` inside the run
// (`logic.js` `burst`); the rules now send a burst (where, its colour, how many, how fast, a seed) and the page makes
// its particles here, by the same maths, drawing from a generator seeded by the burst in place of `Math.random`.
import type { Particle } from '../run.ts';
import { cos, pi, sin } from './shared.ts';

/** Numbers in [0, 1) from `seed`: the generator ChatGPT's tests put in place of `Math.random`. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
}

/** Adds a burst's `n` particles to `fx`, born at `t`, flying at up to `speed`; past 245, the oldest `n` go first. */
export function burst(
  fx: Particle[],
  t: number,
  random: () => number,
  x: number,
  y: number,
  z: number,
  color: string,
  n = 14,
  speed = 3,
) {
  if (fx.length > 245) fx.splice(0, n);
  for (let i = 0; i < n; i++) {
    const u = random() * pi * 2,
      l = (0.3 + random() * 0.7) * speed;
    fx.push({
      x,
      y,
      z,
      vx: l * sin(u),
      vy: l * (random() * 1.8 - 0.35),
      vz: l * cos(u),
      born: t,
      life: 0.24 + random() * 0.67,
      color,
      size: 0.012 + random() * 0.032,
    });
  }
}

/** The particles of `fx` still alive at `t`, as the rules keep them each tick of a step the player moves in. */
export const expire = (fx: Particle[], t: number) => fx.filter((x) => t - x.born < x.life);
