// A soldier that plays the mission prototype alone: the nearest job first, at a run, shooting what it sees. The tests
// play whole missions with it, and it says how long a mission of each size takes someone who never stops to look.
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import { Hold } from './hold.ts';
import type { Creature, Input } from './skirmish.ts';
import { Sortie } from './sortie.ts';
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

/** How well the soldier who holds plays: radians turned a second, seconds to notice a target, radians of stray aim. */
export const hand = { turn: 4, notice: 0.45, stray: 0.05 };

/** A soldier that plays the hold alone: shuts the inner gates, shoots from beside the machine, then gets out. */
export function keep(plan: Plan, skill = hand, limit = 900): Hold {
  const hold = new Hold(plan, slide(plan.ground)),
    { me, stand } = hold,
    { ground } = plan,
    inner = hold.doors.filter(({ gate }) => gate.inner),
    eye = ({ x, z }: XZ, high: number) => ({ x, z, y: ground.floor(x, z) + high });
  let way: Flow | undefined,
    foe: Creature | undefined,
    seen = 0,
    yaw = me.yaw;
  const sees = (one: Creature) => one.hp > 0 && distance(one, me) < 45 && ground.clear(eye(me, 1.61), eye(one, 0.6));
  for (let tick = 0; !hold.outcome && hold.t < limit; tick++) {
    if (!(tick % 6) && !(foe && sees(foe))) {
      const next = hold.creatures.filter(sees).sort((a, b) => distance(a, me) - distance(b, me))[0];
      if (next) seen = hold.t;
      foe = next;
    }
    const open = hold.phase === 'ready' ? inner.filter(({ state }) => state === 'open') : [],
      [first] = open
        .map(({ gate }) => ({ x: gate.x - gate.out.x * 2, z: gate.z - gate.out.z * 2 }))
        .sort((a, b) => distance(a, me) - distance(b, me)),
      to = hold.phase === 'done' ? plan.exit : (first ?? plan.landing);
    if (!way || distance(way.target, to) > 0.1) way = new Flow(ground, to, 180, (x, z) => hold.free({ x, z }));
    const there = distance(to, me) < 1.5,
      step = way.next(me.x, me.z) ?? to,
      face = foe ?? (there ? stand.core : step),
      stray = foe ? skill.stray * Math.sin(hold.t * 2.7) * Math.sin(hold.t * 1.1) : 0,
      off = Math.atan2(face.x - me.x, me.z - face.z) + stray - yaw,
      turn = Math.atan2(Math.sin(off), Math.cos(off));
    yaw += Math.max(-skill.turn / 60, Math.min(skill.turn / 60, turn));
    const toward = Math.atan2(step.x - me.x, me.z - step.z) - yaw,
      drop = foe ? ground.floor(foe.x, foe.z) + 0.45 - ground.floor(me.x, me.z) - 1.61 : 0,
      ready = !!foe && hold.t - seen > skill.notice && Math.abs(turn) < 0.1,
      barred = hold.phase === 'done' && hold.use?.text === 'Open the gate';
    hold.step(1 / 60, {
      ...{ ahead: there ? 0 : Math.cos(toward), right: there ? 0 : Math.sin(toward), yaw, run: true, aim: false },
      ...{ pitch: foe ? Math.atan2(drop, distance(foe, me)) : 0, fire: ready },
      ...{ reload: !foe && hold.rounds < 12, patch: me.hp < 60 },
      use: (barred || (there && hold.phase !== 'held')) && tick % 200 > 2,
    });
  }
  return hold;
}
