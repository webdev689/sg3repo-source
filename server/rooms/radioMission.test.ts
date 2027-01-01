import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missionForRadio } from '../../shared/rooms/radioMission.ts';
import type { Planned } from '../../shared/rooms/rally.ts';

const planned: Planned = {
  at: 'juniper/sower-fen',
  kind: 'hold',
  level: 1,
  drop: { x: 20, z: 30 },
  day: 20000,
  won: 2,
  cause: { sides: null, front: 480000 },
};
const orders = { planned, locked: false, refused: null };
const visible = { at: planned.at, kind: planned.kind, level: planned.level };
const people = [{ account: 'ada' }, { account: 'ben' }];
const flight = { start: { planned, receipt: 'private', names: ['Harrow'] }, over: 0 };

test('radio orders require a present signed-in commander, even while a seat is reserved', () => {
  assert.equal(missionForRadio('', [{ account: '' }], orders, null), null);
  assert.equal(missionForRadio('ada', [], orders, null), null);
  assert.equal(missionForRadio('ada', people.slice(1), orders, flight), null);
  assert.equal(missionForRadio('ben', people, { ...orders, planned: null }, null), null);
});

test('radio orders distinguish a selection, a lock and a refusal without disclosing other rally data', () => {
  assert.deepEqual(missionForRadio('ada', people, orders, null), { ...visible, stage: 'selected' });
  const locked = { ...orders, locked: true };
  assert.deepEqual(missionForRadio('ben', people, locked, null), { ...visible, stage: 'locked' });
  for (const refused of ['ground', 'quiet', 'sides', 'war'] as const) {
    assert.deepEqual(missionForRadio('ben', people, { ...locked, refused }, null), { ...visible, stage: 'refused' });
  }
});

test('radio orders use the frozen flight for the whole Company until settlement', () => {
  const next = { ...orders, planned: { ...planned, kind: 'expedition' as const, level: 3 } };
  assert.deepEqual(missionForRadio('ben', people, next, flight), { ...visible, stage: 'active' });
  assert.equal(missionForRadio('ben', people, orders, { ...flight, over: 1 }), null);
  assert.deepEqual(missionForRadio('ben', people, next, null), {
    ...visible,
    kind: 'expedition',
    level: 3,
    stage: 'selected',
  });
});

test('the mission room reports only the leader’s current orders, then the flight, through a disconnect', async () => {
  const { HOLD, pads } = await import('./missionForTests.ts');
  const { arrives, pass, gone, door, over } = pads();
  const ben = await arrives('ben', { flight: HOLD });
  assert.equal(door.radioMission('ben'), null);
  const ada = await arrives('ada', { at: 'console', flight: { ...HOLD, level: 4 }, locked: false });
  pass(0.1);
  assert.deepEqual(door.radioMission('ben'), { ...visible, stage: 'selected' }, 'leader difficulty is capped');
  ada.says({ locked: true, flight: { ...HOLD, kind: 'conquest' } });
  pass(0.1);
  assert.deepEqual(door.radioMission('ada'), { ...visible, kind: 'conquest', stage: 'refused' });
  ada.says({ at: 'vessel', locked: false, flight: null });
  pass(0.1);
  assert.equal(door.radioMission('ben'), null);
  gone(ben);
  ada.says({ at: 'pads', locked: true, flight: HOLD, ready: true });
  pass(1);
  assert.deepEqual(door.radioMission('ada'), { ...visible, stage: 'locked' });
  assert.equal(door.radioMission('ben'), null);
  pass(2.2);
  ada.lands();
  const back = await arrives('ben');
  pass(0.1);
  assert.equal(back.rally?.seat, null);
  assert.deepEqual(door.radioMission('ben'), { ...visible, stage: 'active' });
  over.how = true;
  pass(0.1);
  assert.equal(door.radioMission('ada'), null);
});
