import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance } from '../../client/src/mission/operations/land.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/regions.ts';
import { Hold, rules } from './hold.ts';
import { planHold } from '../../client/src/mission/operations/holdPlan.ts';
import { planStand } from './holdPlan.ts';
import { checkRegion } from './regionCheck.ts';
import type { Input } from './skirmish.ts';
import { keep, slide } from './sortiePilot.ts';
import { Ground } from './sortiePlan.ts';

const regions = provinces.map((province, i) => generateRegion(province, 7000 + 31 * i, 'Fallen city', 1024, planHold)),
  plan = planStand(new Ground(regions[0]!), 1);
const still: Input = {
  ...{ ahead: 0, right: 0, yaw: 0, pitch: 0, run: false, aim: false },
  ...{ fire: false, use: false, reload: false, patch: false },
};
const begin = () => new Hold(plan, slide(plan.ground));
/** Runs the clock with no creature on the ground. */
const empty = (hold: Hold, seconds: number, input = still) => {
  for (let t = 0; t < seconds && !hold.outcome; t += 1 / 20) {
    hold.creatures = [];
    hold.step(1 / 20, input);
  }
};

test('every world holds a walled place, with its machine, gates, supplies and way out in reach of each other', () => {
  for (const region of regions) {
    checkRegion(region);
    const { hold, landing, extras, exit, jobs, reach } = planStand(new Ground(region), 3),
      { gates, core } = hold!;
    assert.equal(jobs.length, 0);
    assert.equal(new Set(gates.map(({ name }) => name)).size, 8);
    for (const gate of gates) {
      const far = distance(gate, core);
      assert.ok(gate.inner ? far < 45 : far > 85 && far < 105, `${gate.name} at ${far} m`);
    }
    assert.equal(extras.length, 2);
    for (const at of [landing, exit, ...extras, ...gates]) assert.ok(reach.far(at.x, at.z) >= 0);
    for (const at of [exit, ...extras])
      assert.ok(
        gates.every((gate) => distance(gate, at) > 13),
        `${at.name} is in the way of a gate`,
      );
  }
});

test('a soldier who plays it holds the place and gets out, and one who does nothing loses the machine', () => {
  const played = keep(plan);
  assert.equal(played.outcome, 'out');
  assert.ok(played.t > rules.ready + rules.runs && played.t < 600, `${played.t} s`);
  assert.ok(played.kills > 60);
  const idle = begin();
  for (let t = 0; t < 600 && !idle.outcome; t += 1 / 20) idle.step(1 / 20, still);
  assert.equal(idle.outcome, 'lost');
  assert.ok(idle.t > rules.ready + 60, 'not before there was time to act');
});

test('nothing comes while the squad sets up, and the way out opens only once the machine has finished', () => {
  const hold = begin();
  for (let t = 0; t < rules.ready - 1; t += 1 / 20) hold.step(1 / 20, still);
  assert.equal(hold.creatures.length, 0);
  empty(hold, rules.runs - 1);
  assert.equal(hold.exit.state, 'locked');
  empty(hold, 3);
  assert.deepEqual([hold.phase, hold.exit.state], ['done', 'ready']);
});

test('a shut gate holds a soldier and a creature until it is opened or broken', () => {
  const hold = begin(),
    door = hold.doors.find(({ gate }) => gate.inner)!,
    { gate } = door,
    beyond = () => (hold.me.x - gate.x) * gate.out.x + (hold.me.z - gate.z) * gate.out.z;
  Object.assign(hold.me, { x: gate.x - gate.out.x * 2, z: gate.z - gate.out.z * 2 });
  assert.equal(hold.use?.text, 'Shut the gate');
  hold.use.act();
  assert.equal(door.state, 'shut');
  const out = { ...still, ahead: 1, yaw: Math.atan2(gate.out.x, -gate.out.z) };
  empty(hold, 3, out);
  assert.ok(beyond() < 0, 'stopped at the bars');
  hold.use.act();
  empty(hold, 3, out);
  assert.ok(beyond() > 3, 'through once it is open');

  const held = begin();
  for (const one of held.doors) if (one.gate.inner) one.state = 'shut';
  const inside = () =>
    held.creatures.filter(({ x, z, hp }) => hp > 0 && distance({ x, z }, held.stand.core) < 36).length;
  let broken = 0;
  for (let t = 0; t < 200 && !broken; t += 1 / 20) {
    held.step(1 / 20, still);
    broken = held.doors.filter(({ state }) => state === 'broken').length;
    if (!broken) assert.equal(inside(), 0, 'none is through while every gate holds');
  }
  assert.equal(broken, 1);
});

test('the outer wall is the edge of the mission, through an open gate too', () => {
  const hold = begin(),
    { gate } = hold.doors.find((one) => !one.gate.inner)!;
  Object.assign(hold.me, { x: gate.x - gate.out.x * 5, z: gate.z - gate.out.z * 5 });
  empty(hold, 6, { ...still, ahead: 1, run: true, yaw: Math.atan2(gate.out.x, -gate.out.z) });
  assert.ok((hold.me.x - gate.x) * gate.out.x + (hold.me.z - gate.z) * gate.out.z < 1.5);
  assert.equal(hold.notice.text, 'The edge of the mission.');
});
