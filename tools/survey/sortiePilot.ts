// A soldier that plays the mission prototype alone: the nearest job first, at a run, shooting what it sees. The tests
// play whole missions with it, and it says how long a mission of each size takes someone who never stops to look.
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import { Sortie, type Input } from './sortie.ts';
import { Flow, type Ground, type Plan } from './sortiePlan.ts';

/** A walker that slides along the walls the plan knows of, as the page's does along the field's. */
export const slide = (ground: Ground) => (from: XZ, to: XZ) => {
  if (!ground.blocked(to.x, to.z)) return to;
  if (!ground.blocked(to.x, from.z)) return { x: to.x, z: from.z };
  return ground.blocked(from.x, to.z) ? from : { x: from.x, z: to.z };
};

export function fly(plan: Plan, limit = 2400): Sortie {
  const sortie = new Sortie(plan, slide(plan.ground)),
    { me } = sortie,
    within = (x: number, z: number) => Math.hypot(x - plan.centre.x, z - plan.centre.z) < plan.radius;
  let way: Flow | undefined;
  const goal = (): XZ => {
    const held = sortie.carrying;
    if (held) return held.job.to!;
    const left = sortie.tasks.filter(({ state }) => state !== 'done');
    if (!left.length) return plan.exit;
    const at = left.map((task) => (task.at === 'hands' ? me : task.at));
    return (
      at.find((_spot, i) => left[i]!.state === 'running') ??
      at.reduce((a, b) => (distance(a, me) < distance(b, me) ? a : b))
    );
  };
  for (let tick = 0; !sortie.outcome && sortie.t < limit; tick++) {
    const to = goal();
    if (!way || distance(way.target, to) > 0.1) way = new Flow(plan.ground, to, plan.radius * 2, within);
    const foe = sortie.creatures
      .filter((one) => one.hp > 0 && distance(one, me) < (one.hunts ? 26 : 16))
      .sort((a, b) => distance(a, me) - distance(b, me))
      .find((one) => plan.ground.straight(one, me));
    const near = distance(to, me) < 2.5,
      next = way.next(me.x, me.z) ?? to,
      fights = foe && !sortie.carrying,
      face = fights ? foe : next,
      yaw = Math.atan2(face.x - me.x, me.z - face.z),
      drop = fights ? plan.ground.floor(foe.x, foe.z) + 0.45 - plan.ground.floor(me.x, me.z) - 1.61 : 0;
    const input: Input = {
      ahead: near || (fights && distance(foe, me) < 14) ? (fights && distance(foe, me) < 4 ? -1 : 0) : 1,
      ...{ right: 0, yaw, pitch: fights ? Math.atan2(drop, distance(foe, me)) : 0, run: true, aim: false },
      ...{ fire: !!fights, reload: !foe && sortie.rounds < 12, patch: me.hp < 60 },
      // Let go between two uses, and never put the cell down on the way.
      use: near && !fights && tick % 200 > 2,
    };
    sortie.step(1 / 60, input);
  }
  return sortie;
}
