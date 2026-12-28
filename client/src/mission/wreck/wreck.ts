// Deep Reach. Each bay has a static shell, deck and fittings. Live hazards,
// destructible partitions and moving lights are drawn separately.
import { ship } from './rooms.ts';
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import { bulkheads } from './bulkhead.ts';
import { exit, gallery, nave, rear } from './batches.ts';
import { bone, colors, mark } from './insignia.ts';
import { abs, cold, cos, seed, sin, steel, warm } from './kit.ts';
import { electric, faults, growth, inHangar, lamps, naveH, wreckH } from './layout.ts';
import { realTime, spark } from './motion.ts';

function draw(g: G, t: number, walls: Run['walls'] = [], steady = false, ramps: Run['ramps'] = []): void {
  g.cam.drill = true;
  // The room's strips are fixed for a run. Replace preview geometry when the room arrives.
  const revision = ramps.length ? 'inclined' : 'flat';
  bulkheads(g, t, walls, steady, ramps, revision);
  const { z } = g.cam;
  realTime(g, t);
  if (z > -25) g.cache('dr-rear', () => rear(g));
  if (z > -51) g.cache('dr-a', () => gallery(g, -14, 6));
  if (z > -71 && z < 21) g.cache('dr-b', () => gallery(g, -34, -14, ramps), revision);
  if (z < -1 && z > -89) g.cache('dr-c', () => gallery(g, -52, -34, ramps), revision);
  if (z < -15) g.cache('dr-nave', () => nave(g));
  if (z < -44) g.cache('dr-airlock', () => exit(g));
  for (const [s, v] of lamps)
    if (abs(z - v) < 16) {
      const flicker = sin(v + t * 3.6) * sin(t * 9 + v * 6);
      g.glow(s * 2.01, 2.911, v, 1.28, '#ffbd7d', 0.26 + flicker * 0.066);
      g.glow(s * 2.013, 2.93, v, 0.274, '#fffbdc', 0.49 + flicker * 0.12);
    }
  for (const [k, e] of electric.entries()) if (abs(z - e[2]) < 22) spark(g, e, t, k);
  for (const [s, d, ceil] of growth)
    if (abs(z - d) < 20) {
      const wide = d < -52;
      const y = ceil ? (inHangar(d) ? 8 : wide ? naveH : wreckH) - 1.27 : 1.24;
      g.glow(
        s * (inHangar(d) ? 28.97 : wide ? 7.69 : 2.97),
        y,
        d,
        wide ? 2.9 : 1.54,
        '#fc3934',
        0.17 + 0.06 * sin(t * 1.71 + d),
      );
    }
  for (const [s, d] of faults)
    if (abs(z - d) < 11)
      g.glow(
        s * ((inHangar(d) ? 30 : d < -52 ? 9 : 4) - 0.59),
        2.08,
        d,
        0.72,
        '#ff662b',
        0.22 + 0.054 * sin(t * 11 + d) + 0.038 * cos(t * 8.2 + d),
      );
  for (const d of [-51.54, -41, -21, -7.4])
    if (abs(z - d) < 16) for (const s of [-1, 1]) g.glow(s * 3.28, 3.18, d, 0.78, cold, 0.25);
  if (z > -12) for (const s of [-1, 1]) g.glow(s * 2.13, 2.79, 5.27, 1.24, warm, 0.18);

  if (z < -39) {
    for (const s of [-1, 1]) {
      const altars = [
        [7.19, 4.7, -62],
        [8, 4.8, -71.5],
        [7.19, 4.6, -76.8],
      ] as const;
      for (const [x, y, u] of altars) g.glow(s * x, y, u, 2.65, '#f7bd8c', 0.27 + 0.025 * sin(t * 3 + u));
      for (let i = 0; i < 3; i++)
        g.glow(s * (4.1 + i * 0.81), 0.16, -65.4 - i * 0.36, 1.39, '#db6647', 0.061 + 0.04 * cos(t * 0.76 + i));
    }
  }
  if (z < -65) for (const s of [-1, 1]) g.glow(s * 2.1, 1.5, -84.2, 1.57, warm, 0.23);
  // Motes are anchored in world coordinates. Wrapping only occurs at deck level.
  const r = seed(14075);
  for (let i = 0; i < 246; i++) {
    const d = 6 - r() * 88,
      x = (r() - 0.5) * (d < -52 ? 14 : 5.72),
      v = r() * 4,
      k = r();
    if (abs(z - d) > 11 || d < -80) continue;
    const y = (((v - 0.048 * t) % 4) + 4) % 4,
      p = x + sin(d + t * 0.22) * 0.13;
    if (i % 5 === 2 && y > 0.24 && y < 3.74) g.glow(p, y, d, 0.112, cold, 0.066 * (1 + 0.82 * cos(d + t * 1.72)));
    const h = 0.007 + 0.011 * k;
    g.tri([p, y + h, d], [p + h, y, d + h], [p - h, y, d - h], i % 7 ? steel : bone);
  }
}

/** Deep Reach's insignia: its five finishes and `mark(line)`, which strokes it through `line`. */
export const DeepReach = Object.freeze({ colors, mark });

/** The wreck interior: `draw(g, t)` builds it between `g.begin` and `g.end`, at `t` seconds, from `g.cam`. */
export const Wreck = Object.freeze({ draw, ship });
