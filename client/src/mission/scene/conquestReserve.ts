// Conquest's distant sections. Rendering interpolates each half-second step the room
// actually walked. Men disappear from the group as soon as their individual selves muster.
import type { ConquestState, Theater } from '../../rules/operation.ts';
import { atan2, cl, cos, hypot, mix, sin } from '../field/kit.ts';
import { reservist, rifleTrail, tracers } from '../hostiles/soldier.ts';
import type { G, Point } from '../render/g.ts';
import type { Floor } from '../vehicles/vehicle.ts';
import type { BattleView } from './conquestEffects.ts';

type Group = Theater['groups'][number];

export function sectionAt(group: Group, t: number) {
  const u = cl((t - group.moved) / 0.5);
  const x = mix(group.fromX, group.x, u),
    z = mix(group.fromZ, group.z, u);
  const advancing = u < 1 && hypot(group.x - group.fromX, group.z - group.fromZ) > 0.01;
  return { x, z, advancing };
}

export function reserves(
  g: G,
  state: Pick<ConquestState<unknown>, 'theater' | 't' | 'ours' | 'theirs' | 'posts'>,
  steady: boolean,
  see: BattleView,
  floor: Floor,
  mark: (x: number, y: number, z: number) => void,
) {
  const { t, theater, posts } = state;
  if (!theater?.groups.length) return;
  for (const [i, group] of theater.groups.entries()) {
    const { side, goal, fired, tx, tz } = group;
    const post = posts[goal];
    if (!group.count || !post) continue;
    const { x, z, advancing } = sectionAt(group, t);
    const y = floor(x, z);
    const army = state[side];
    const age = fired < 0 ? Infinity : t - fired;
    if (!see([x, y + 1, z], 9, 390)) continue;
    const moving = advancing && age > 0.2;
    const yaw =
      age >= 0 && age < 1
        ? atan2(tx - x, z - tz)
        : moving
          ? atan2(group.x - group.fromX, group.fromZ - group.z)
          : atan2(post.x - x, z - post.z);
    const c = cos(yaw),
      s = sin(yaw);
    // The right and left files stagger. Anchoring each file to the slope keeps the
    // formation together over a ridge without sharing the leader's elevation.
    const alive = group.alive ?? (1 << group.count) - 1;
    for (let j = 0; j < 4; j++) {
      const bit = 1 << j;
      if (!(alive & bit)) continue;
      const first = (alive & -alive) === bit;
      const across = j === 0 ? 0 : (j % 2 ? 1 : -1) * (j < 3 ? 1.31 : 2.04);
      const back = 1.24 * j;
      const px = x + c * across - s * back,
        pz = z + s * across + c * back;
      const foot = floor(px, pz);
      if (first && age >= 0 && age < 0.19) {
        const from: Point = [px, foot + 1.3, pz];
        rifleTrail(g, from, [tx, floor(tx, tz) + 1.3, tz], age, steady, from, tracers[army]);
      }
      const shown = reservist(g, [px, foot, pz], army, yaw, i * 4 + j, steady ? 0 : t, moving, first ? age : Infinity);
      if (shown && side === 'ours' && (first || hypot(px - g.cam.x, pz - g.cam.z) < 105)) mark(px, foot + 2.02, pz);
    }
  }
}
