// These sprites live behind ship fittings. They never join a patrol or count
// against the lock. Each action is constrained to a single approach.
import { facing } from '../field/fronts.ts';
import type { G, Point } from '../render/g.ts';
import { section } from '../passages.ts';
import { fitting, flat, mount } from '../wreck/ductMount.ts';
import { cellZ } from '../wreck/walkQuarantine.ts';
import { hand } from '../wreck/walkStamps.ts';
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
  ventEyes(g, z, t, steady);
  palm(g, z);
  if (z <= 15.4 && z > 8.6 && !steady) {
    // Something crosses the hole in the roof, against the light, while the pilot is under it.
    const p = (15.4 - z) / 6.8;
    draw('skitter', 'walk', -20.6 + p * 11.4, 8.36, 2.7, 1.24, facing(1, 0, g.cam.yaw), p * 1.6);
  }
}

/** Two coals behind the broken grille in Triage. They open as the pilot comes on, and go out before the pilot is
 *  under them. */
function ventEyes(g: G, z: number, t: number, steady: boolean) {
  if (z > 326 || z < 319.6 || Math.abs(g.cam.z - 318) > 12) return;
  const open = Math.min(1, (326 - z) / 1.6) * Math.min(1, (z - 319.6) / 0.9);
  const blink = !steady && t % 3.1 < 0.13 ? 0 : 1;
  const [x, y, w]: Point = mount(flat(319 - 1.4, 1.21), -1)(-0.32, 2.92, 0.3);
  // They are turned to the pilot, so they stay a pair however far along the wall the pilot stands.
  const { yaw } = g.cam;
  for (const u of [-0.065, 0.065]) {
    const eye: Point = [x + u * Math.cos(yaw), y, w + u * Math.sin(yaw)];
    g.glow(...eye, 0.085, '#ffb070', 0.9 * open * blink);
    g.glow(...eye, 0.24, '#ff4a2c', 0.42 * open * blink);
  }
}

/** A hand put to the inside of the cell's window as the pilot draws near it, and what it leaves on the glass. */
function palm(g: G, z: number) {
  if (z > 133.6 || Math.abs(g.cam.z - cellZ) > 14 || !section(g.cam.z)) return;
  const slide = ease((133.6 - z) / 4.2);
  const { sheet } = fitting(g, mount(cellZ, 1));
  sheet(-0.17, 2.14 - slide * 0.07, 0.2, 0.28, 0.171, hand(0));
  if (z > 131.2) sheet(0.15, 2.13 - slide * 0.05, -0.2, 0.28, 0.171, hand(1));
}
