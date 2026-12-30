import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import { insideLanding } from './shiftLimits.ts';
import { elevation } from './shiftStrata.ts';
import { planExpedition } from './expeditionPlan.ts';
import { busStop, failureLevel, front } from './shiftReturnLine.ts';

const line = { seconds: 17, strength: 1, cleared: false, linked: false, full: false };
const quiet: ExpeditionState = {
  t: 60,
  powered: true,
  recovered: true,
  opened: false,
  shortcut: true,
  use: null,
  warning: null,
  outcome: null,
  charge: null,
  finds: [],
  exit: { x: 0, z: 0, phase: 'ready', clock: 0, span: 0, radius: 6 },
};
test('the bus, dark intervals and clock warnings agree through a purge', () => {
  const plan = planExpedition(3, 1);
  const low = plan.rooms.find((r) => r.role === 'store') ?? plan.rooms.find((r) => r.role === 'gallery')!;
  assert.ok(low);
  for (const [i, loc] of [plan.roll, low, plan.release, plan.relay, plan.exit].entries()) {
    const room = plan.rooms.find((r) => r.x === loc.x && r.z === loc.z)!;
    assert.equal(busStop(plan, room, { ...line, low }), i);
  }
  assert.equal(front(line)?.at, 'freight');
  assert.equal(failureLevel({ ...quiet, returnLine: line }), 1);
  assert.equal(failureLevel({ ...quiet, returnLine: { ...line, seconds: 30 } }), 0);
  assert.equal(failureLevel({ ...quiet, returnLine: { ...line, strength: 0, cleared: true } }), 0);
});

test('boarding uses the landing deck even on the descending cave and high wreck', () => {
  for (const seed of [1, 2, 3, 5, 7]) {
    const plan = planExpedition(seed, 4);
    const exit = { ...plan.exit, radius: 8 };
    const floor = 0.5 + elevation(plan, exit.z);
    const p = { x: exit.x + 8, z: exit.z };
    assert.ok(insideLanding(plan, p, exit));
    assert.ok(insideLanding(plan, { ...p, motion: { height: floor + 1.99 } }, exit));
    assert.ok(!insideLanding(plan, { ...p, motion: { height: floor + 2 } }, exit));
    assert.ok(!insideLanding(plan, { ...p, x: p.x + 0.01 }, exit));
  }
});

test('a missing outlet never advertises a hazard and a cut cancels the countdown', () => {
  const early = { ...line, seconds: 11 };
  assert.equal(front(early)?.at, 'freight');
  assert.equal(front({ ...early, low: { x: 2, z: 1 } })?.at, 'lower deck');
  assert.equal(front({ ...early, cleared: true }), undefined);
});
