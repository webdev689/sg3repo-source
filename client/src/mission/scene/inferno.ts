// An Inferno's burst: a flash and a ball of fire that rolls up as its fuel is thrown out. The fuel itself, and what it
// sets alight, is the rules' fire (`ordnance/flames.ts`).
import { g, prefs } from './frame.ts';
import { cos, ease, sin } from './shared.ts';
import { fragCloud, hashFloat } from './smoke.ts';

const LASTS = 0.62;
/** As the rules have it (`frag.rs`). */
const fragRadius = 0.08;
export function infernoBurst(
  { x, y, z, seed, grade = 0 }: { x: number; y: number; z: number; seed: number; grade?: number },
  age: number,
) {
  if (age < 0 || age >= LASTS) return;
  // A better one throws its fuel further (`frag.rs`), and bursts as much wider.
  const wide = 1 + 0.125 * grade;
  // What it lay on, or as far below it where it bursts in the air.
  const floor = y - fragRadius;
  const t = (Math.floor(age * 15) + 1) / 15;
  const fades = 1 - ease(age / LASTS);
  const force = prefs.steady ? 0.4 : 1;
  g.light(x, floor + 0.7, z, '#ff8a21', 1.1 * fades * force, 7.5, 'blast');
  if (age < 0.14) g.glow(x, floor + 0.6, z, 3.4, '#fff1c4', 1.5 * (1 - age / 0.14) * force);
  g.glow(x, floor + 0.7, z, 3.4 * wide * fades, '#ff7720', 0.7 * fades * force);
  for (let j = 0; j < 11; j++) {
    const [a, k] = [j * 2.4 + seed, hashFloat(seed + j * 5)];
    const r = wide * (0.25 + 1.5 * k) * ease(t / 0.3);
    const size = wide * (0.8 + 0.7 * hashFloat(seed + j)) * (0.55 + 0.75 * ease(t / 0.2));
    const up = 0.05 + (0.5 + 1.1 * (1 - k)) * ease(t / 0.45);
    g.sprite(
      fragCloud(j, 0.86 - 0.7 * ease(t / 0.55), ease((t - 0.25) / 0.36)),
      x + cos(a) * r,
      floor + up,
      z + sin(a) * r,
      size,
      size,
    );
  }
}
