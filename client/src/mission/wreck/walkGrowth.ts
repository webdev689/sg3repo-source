// The growth on the last of the walk: veins that follow the wall from one passage into the next, and the pulse that
// runs down them toward the vault, slow and in time with what sleeps there.
import type { G, Point } from '../render/g.ts';
import { spike } from './crystal.ts';
import { along, creases } from './ductMount.ts';
import { seed } from './kit.ts';

const flesh = ['#5c1f2d', '#6f2434', '#481826', '#7c2a38'];

/** Where the vein `id` runs at `z`: it wanders the wall round `y`, never low or proud enough to be in the way. */
function course(side: number, z: number, y: number, r: number, id: number): Point {
  const wander = 0.36 * Math.sin(z * 0.71 + id * 1.9) + 0.17 * Math.sin(z * 1.63 + id);
  return along(z, side, y + wander, 0.04 + r);
}

/** A vein along the wall on `side` from `z0` down to `z1`, `r` thick at its far end, with buds and side roots. */
export function vein(g: G, side: number, z0: number, z1: number, y: number, r: number, id: number): void {
  const random = seed(id * 977);
  const n = Math.max(2, Math.ceil((z0 - z1) / 0.62));
  // A rod or a root that ran past a crease would cut its corner, so both stop at each one.
  const folds = [...creases(z0, z1), z1];
  const steps = [...Array.from({ length: n - 1 }, (_, i) => z0 + ((z1 - z0) * (i + 1)) / n), ...folds].sort(
    (a, b) => b - a,
  );
  let last = course(side, z0, y, 0.004, id);
  for (const [i, z] of steps.entries()) {
    const f = (z0 - z) / (z0 - z1),
      thick = r * (0.35 + 0.65 * Math.min(1, f * 2.4));
    const p = course(side, z, y, thick, id);
    g.rod(last, p, thick, flesh[i % 4]!, 5);
    if (random() < 0.42) {
      const up = random() < 0.5 ? 1 : -1;
      const tip = along(
        Math.max(
          folds.find((fold) => fold <= z)!,
          z - 0.3 - random() * 0.5,
        ),
        side,
        y + up * (0.3 + random() * 0.6),
        0.02,
      );
      g.rod(p, tip, thick * 0.4, flesh[(i + 1) % 4]!, 4);
    }
    if (random() < 0.2 * f) spike(g, ...p, 0.1 + random() * 0.16, 0.035, -side * 0.07, random() * 0.1, random);
    last = p;
  }
}

/** The pulse in the vein `vein` drew with the same numbers, `beat` 0 to 1 from its root to its far end. */
export function pulse(
  g: G,
  side: number,
  z0: number,
  z1: number,
  y: number,
  r: number,
  id: number,
  beat: number,
): void {
  for (let i = 0; i < 4; i++) {
    const f = beat - i * 0.035;
    if (f <= 0 || f >= 1) continue;
    const [x, h, z] = course(side, z0 + (z1 - z0) * f, y, r + 0.05, id);
    if (Math.abs(g.cam.z - z) > 18) continue;
    g.glow(x, h, z, 0.72 - i * 0.12, '#ff5140', (0.62 - i * 0.13) * Math.sin(Math.PI * Math.min(1, f + 0.12)));
  }
}
