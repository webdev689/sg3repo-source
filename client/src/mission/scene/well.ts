// The gravity well a chain of kills opens with Red Planet: rings fall inward over what it reaches, dust winds into its
// middle, and it fades as it lets go. The rules own its place and clock; its colour is its buff's.
import type { Well } from '../../rules/enemies.ts';
import { g, prefs, run } from './frame.ts';
import { floorUnder } from './level.ts';
import { cos, ease, pi, sin } from './shared.ts';
import { ring } from './ring.ts';
import { hashFloat } from './smoke.ts';

const tint = '#e2b2ff';
const rings = 3;
const motes = 18;

export function gravityWell({ x, y, z, born, until, radius }: Well) {
  const age = run.t - born;
  const force = ease(age / 0.18) * ease((until - run.t) / 0.32);
  if (age < 0 || force <= 0) return;
  const floor = floorUnder(x, y, z);
  // At rest for whoever wants a steady picture: the reach is still marked.
  const clock = prefs.steady ? 0 : age * 1.3;
  for (let j = 0; j < rings; j++) {
    const left = 1 - ((clock + j / rings) % 1);
    ring(x, floor + 0.07 + 0.3 * (1 - left), z, 0.25 + (radius - 0.25) * left, tint, 30, 0.02 * force * (1.2 - left));
  }
  for (let j = 0; j < motes; j++) {
    const left = 1 - ((clock + hashFloat(j)) % 1);
    const turn = j * 2.4 + (1 - left) * pi * 1.4;
    const r = radius * left;
    const up = floor + 0.12 + 0.6 * (1 - left);
    g.glow(x + cos(turn) * r, up, z + sin(turn) * r, 0.16 + 0.12 * left, tint, 0.6 * force);
  }
  g.glow(x, floor + 0.6, z, 1.5, tint, 0.8 * force);
  g.light(x, floor + 0.8, z, tint, 0.5 * force, radius);
}
