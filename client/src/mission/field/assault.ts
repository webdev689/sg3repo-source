// The counterattack stays on the far side of the fence. No collider, kills
// or combat rewards. The first Fletcher salvo lands before the guns fire.
import { pantherLine } from '../../platform/panthers.ts';
import type { G, Point } from '../render/g.ts';
import { cl, cos, sin, sm } from './kit.ts';
import { wisp } from './paint.ts';
import { approach, assaultPose, wheel, type Lane } from './pantherDrive.ts';
import { surface, treadMarks } from './pantherTracks.ts';
import { move, type PantherRig } from './pantherRig.ts';
import { mountPanther } from '../vehicles/pantherMount.ts';
import { shatter } from '../vehicles/wreckFire.ts';

const level = (_x: number, z: number) => surface(z);
/** A Panther of the counterattack as its lane's clock poses it: scorched and settled once its round has landed. */
export function mountLane(g: G, rig: PantherRig, lane: Lane, a: ReturnType<typeof assaultPose>) {
  const dark = sm(a.age * 3);
  const tint: Point = [1.22 - dark * 0.69, 1.18 - dark * 0.74, 1.12 - dark * 0.72];
  const pose = { ...a, tint, sag: (lane.x < 0 ? 0.23 : 0.105) * a.damage, loose: a.age >= 0 };
  return mountPanther(g, rig, pose, (i) => wheel(a, i), level);
}

// The offset follows the previous positions of the back wheels, even
// through a turn. Dust clears as the suspension settles under braking.
function wake(g: G, lane: Lane, t: number) {
  if (t < lane.start - 0.8 || t > lane.stop + 1.4) return;
  for (let j = 0; j < 12; j++) {
    const p = (t * 0.76 + j / 12) % 1;
    const side = j % 2 ? 1 : -1;
    const then = t - p * 1.31;
    const a = approach(lane, then);
    const force = (a.moving + 0.63 * a.braking) * sm((then - lane.start + 1) * 1.3);
    if (force < 0.01) continue;
    const spread = side * (1.1 + p * 1.08);
    const back = 1.85 + 0.38 * p;
    const x = a.x + spread * cos(a.yaw) - back * sin(a.yaw),
      z = a.z + spread * sin(a.yaw) + back * cos(a.yaw);
    const w = (0.61 + p * 2.61) * force * sm((1 - p) * 2);
    g.sprite(wisp(p < 0.55 ? 2 : 0), x + p * 0.78, 0.04 + p * p * 0.57, z, w * 1.45, w * 0.73);
  }
}

export function assault(g: G, rig: PantherRig, time: number, steady: boolean, worldTime: number) {
  for (const [index, lane] of pantherLine.entries()) {
    const a = assaultPose(lane, time);
    if (Math.abs(a.x) > 143) continue;
    const { age, braking } = a;
    treadMarks(g, index, a.remaining);
    const { hull, gun, joint } = mountLane(g, rig, lane, a);
    wake(g, lane, time);
    if (age >= 0) {
      shatter(g, [lane.x, 0, lane.z], lane.slot, age, worldTime, steady, level);
      continue;
    }
    for (const s of [-1, 1]) {
      const head = hull(0.953 * s, 1.14, -2.676);
      const tail = hull(0.927 * s, 1.184, 2.535);
      g.glow(...head, 1.52, '#ffc073', 0.81 + 0.32 * a.moving);
      g.glow(...head, 0.58, '#ffe2ac', 1.14);
      g.glow(...tail, 0.64 + braking * 0.72, '#ff2d15', 0.57 + braking);
    }
    // The sight comes on as the mount slews, not a beam or a firing cue.
    const lock = cl((time - lane.stop + 0.66) / 0.87);
    if (lock > 0) {
      const eye = move(gun, [0.19, 0.12, -0.52], joint);
      g.glow(...eye, 0.73, '#ff532a', lock * 1.77);
    }
  }
}
