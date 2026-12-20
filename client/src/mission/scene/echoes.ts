// These sprites live behind ship fittings. They never join a patrol or count
// against the lock. Each action is constrained to a single approach.
import { facing } from '../field/fronts.ts';
import type { G } from '../render/g.ts';
import type { Run } from '../run.ts';
import { Hostiles } from './elsewhere.ts';
import { ease } from './shared.ts';

export function echoes(g: G, run: Run, steady: boolean) {
  const { t } = run;
  const z = run.furthestZ ?? run.p.z;
  const draw = (
    kind: 'husk' | 'skitter',
    pose: string,
    x: number,
    y: number,
    v: number,
    h: number,
    dir: number,
    age = steady ? 0 : t,
  ) => {
    const frame = Hostiles.frame(kind, pose, age, 1, dir);
    g.sprite(frame, x, y - h * Hostiles.foot[kind], v, h * Hostiles.aspect[kind], h);
  };
  if (z < 406 && Math.abs(g.cam.z - 384) < 17) {
    // An injured silhouette slips under the far table as the pilot comes round the bend.
    const p = steady ? 1 : ease((391 - z) / 6);
    draw('husk', 'death', -19.6, 1.64, 385.8 - p * 0.87, 1.68, 2, 0.62 + p * 0.84);
  }
  if (z <= 249 && z > 235 && Math.abs(g.cam.z - 238) < 16) {
    const p = steady ? 1 : ease((244 - z) / 4.5);
    // The crossing follows progress down the corridor. Hold the current step
    // if the pilot stops, with two native 400 ms cycles over the whole path.
    const dx = 0.74,
      dz = -1.68;
    if (!p) draw('skitter', 'idle', 17.52, 2.46, 237.56, 0.91, 0);
    else if (p < 1)
      draw('skitter', 'walk', 17.52 + p * dx, 2.46, 237.56 + p * dz, 0.91, facing(dx, dz, g.cam.yaw), p * 0.8);
  }
  if (Math.abs(g.cam.z - 143) < 21) {
    // The middle chamber stirs when the pilot draws level with the other survivor.
    // Drive one reach by forward motion. A pilot lingering at the glass
    // sees a held pose, never the same attack looped indefinitely.
    const reach = z < 150 && z > 143 && !steady;
    draw('husk', reach ? 'attack' : 'idle', 6, 3.07, 143, 2.78, 2, reach ? 0.59 * ease((150 - z) / 7) : undefined);
    draw('husk', 'idle', 6, 3.04, 145.11, 2.58, 4);
  }
}
