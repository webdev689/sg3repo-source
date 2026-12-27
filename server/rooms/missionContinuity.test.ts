import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf } from '../../shared/crew/crewForTests.ts';
import { storeGun } from '../../shared/crew/recruitRoster.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';
import type { Counted } from '../accounts/war.ts';
import { FILES, HOLD, WAR, answerLater, idsOf, pads, started, together } from './missionForTests.ts';
import { MissionOrders } from './missionOrders.ts';

test('a seat taken by a bot through extraction cannot vote on heartbeats, even after a majority of fresh turns', async () => {
  const { ada, pass, over, counted } = await together({ ben: { ...FILES.ben, pledge: 'Dorset' } });
  pass(6);
  ada.flown = undefined;
  pass(4);
  Object.assign(over, { how: true, done: true, status: ['standing', 'carried'] });
  pass(0.1);
  assert.deepEqual(
    counted[0]!.voters?.map(({ account }) => account),
    ['ben'],
  );
});

test('a replacement commander with the same name and slot never inherits the old seat or payment', async () => {
  const file = { ...FILES.ada, intro: { seed: 301 } };
  const { arrives, gone, kept, pass, paid } = pads({}, { ada: file });
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  ada.lands();
  pass(1);
  gone(ada);
  file.intro.seed++;
  kept();
  const fresh = await arrives('ada', { at: 'vessel' });
  assert.equal(fresh.rally!.seat, null);
  pass(1);
  await settled();
  pass(0.1);
  assert.equal(started(fresh), null);
  assert.deepEqual(
    paid.map(({ seed }) => seed),
    [301],
  );
  assert.equal(fresh.rally!.paid, 0);
  fresh.says({ at: 'pads', flight: HOLD, ready: true });
  pass(3.2);
  assert.equal(started(fresh), 2);
});

test('the same pilot can reconnect, resume fresh turns and vote once in a roster with two crew mates', async () => {
  const crew = crewOf(3, 'Harrow');
  const other = crewOf(3, 'Quill');
  const { arrives, pass, gone, over, counted } = pads(
    { ada: crew, ben: other },
    { ben: { ...FILES.ben, pledge: 'Dorset' } },
  );
  const ada = await arrives('ada', { flight: HOLD, squad: idsOf(crew) });
  const ben = await arrives('ben', { squad: idsOf(other) });
  for (const page of [ada, ben]) page.says({ ready: true });
  pass(3.2);
  assert.deepEqual(
    ada.rally!.start!.soldiers.map(({ seat }) => seat),
    [0, 1, 0, 1],
  );
  for (const page of [ada, ben]) page.lands();
  pass(2);
  gone(ada);
  pass(0.7);
  const back = await arrives('ada');
  assert.equal(back.rally!.seat, 0);
  back.lands();
  pass(3);
  Object.assign(over, { how: true, done: true, status: ['carried', 'left', 'standing', 'standing'] });
  pass(0.1);
  assert.deepEqual(
    counted[0]!.voters?.map(({ account }) => account),
    ['ada'],
  );
});

test('a locked pad cannot silently roll into a new front after its original order closes', async () => {
  const { arrives, pass, wages } = pads();
  const leader = await arrives('ada', { flight: HOLD, ready: true });
  pass(2.9);
  wages(warWith({ region: HOLD.at, attacker: 'Lattice', defender: 'Jovian', opened: HOUR_NOW + 1 }));
  pass(4);
  assert.equal(started(leader), null);
  assert.equal(leader.rally!.locked, false);
  leader.says({ at: 'console', ready: false, locked: false });
  pass(0.2);
  leader.says({ at: 'pads', ready: true, locked: true });
  pass(3.2);
  assert.equal(leader.rally!.start!.planned.cause!.front, HOUR_NOW + 1);
});

test('a same-frame wing step off and back onto the pads never keeps the old countdown', async () => {
  const { arrives, pass } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  const ben = await arrives('ben', { ready: true });
  pass(2.9);
  ben.says({ ready: false });
  ben.says({ ready: true });
  pass(0.3);
  assert.equal(started(ada), null);
  assert.equal(ada.rally!.count, 3);
  pass(3);
  assert.equal(started(ada), 1);
});

test('a newer request returning an older campaign hour cannot authorize a launch', async () => {
  let read = WAR;
  const orders = new MissionOrders(() => Promise.resolve(read));
  await orders.refresh();
  read = { ...WAR, hour: WAR.hour - 1 };
  assert.equal(orders.check(), 'waiting');
  await settled();
  assert.equal(orders.check(), 'failed');
  assert.equal(orders.war, WAR);
});

test('a hung count retries with identical evidence and a late first answer cannot change the receipt', async () => {
  const held = answerLater<Counted>();
  let attempts = 0;
  const { arrives, pass, over, counted } = pads({}, {}, () =>
    ++attempts === 1 ? held.promise : Promise.resolve({ moved: 0.03, bar: 0.53 }),
  );
  const page = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  page.lands();
  pass(1);
  Object.assign(over, { done: true, how: true });
  for (let second = 0; second < 9; second++) {
    pass(1);
    await settled();
  }
  assert.equal(attempts, 2);
  assert.deepEqual(counted[0], counted[1]);
  assert.equal(page.rally!.told?.bar, 0.53);
  held.resolve({ moved: 0.01, bar: 0.51 });
  await settled();
  pass(0.2);
  assert.equal(page.rally!.told?.bar, 0.53);
});

test('an incoming leader must choose to lock the inherited plan', async () => {
  const { arrives, pass, leads } = pads();
  const ada = await arrives('ada', { flight: HOLD, ready: true });
  const ben = await arrives('ben', { ready: true, locked: false });
  pass(2.9);
  leads('ben');
  pass(4);
  assert.equal(started(ada), null);
  assert.equal(ben.rally!.locked, false);
  ben.says({ at: 'console', ready: false, flight: HOLD });
  pass(0.2);
  ben.says({ at: 'pads', locked: true, ready: true });
  pass(3.2);
  assert.equal(ben.rally!.seat, 0);
  assert.equal(ada.rally!.seat, 1);
});

test('an interrupted postflight crew read recovers before the next launch', async () => {
  const { arrives, pass, over, accounts } = pads();
  const leader = await arrives('ada', { flight: HOLD, ready: true });
  pass(3.2);
  leader.lands();
  pass(1);
  accounts.down = true;
  over.how = true;
  pass(0.2);
  await settled();
  accounts.down = false;
  leader.flown = undefined;
  leader.says({ down: null, ready: true });
  over.how = null;
  pass(1.1);
  await settled();
  pass(3.3);
  assert.equal(started(leader), 2);
});

test('cancelling a joint roster read releases no old approval or stale dismissal', async () => {
  const old = answerLater<() => void>();
  let called = 0;
  const orders = new MissionOrders(
    () => Promise.resolve(WAR),
    undefined,
    () => old.promise,
  );
  assert.equal(orders.check(), 'waiting');
  orders.cancel();
  old.resolve(() => called++);
  await settled();
  assert.equal(called, 0);
  assert.equal(orders.war, null);
});

test('within one hour a newer request cannot reopen an earlier version of the campaign', async () => {
  const current = { ...WAR, version: 13, fronts: [] };
  const stale = { ...WAR, version: 12 };
  let read: typeof stale = current;
  const orders = new MissionOrders(() => Promise.resolve(read));
  await orders.refresh();
  read = stale;
  orders.check();
  await settled();
  assert.equal(orders.check(), 'failed');
  assert.equal(orders.war, current);
});

test('a delayed launch read with a later database version supersedes a concurrent poll', async () => {
  const closed = { ...WAR, version: 14, fronts: [] };
  const delayed = answerLater<typeof closed>();
  let calls = 0;
  const orders = new MissionOrders(() => (++calls === 1 ? delayed.promise : Promise.resolve({ ...WAR, version: 13 })));
  orders.check();
  await orders.refresh();
  delayed.resolve(closed);
  await settled();
  assert.equal(orders.check(), 'ready');
  assert.equal(orders.war, closed);
});

test('the final countdown rechecks issued fittings and reopens the plan before a changed gun goes down', async () => {
  const crew = crewOf(1, 'Harrow');
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  const { arrives, pass, kept } = pads({ ada: crew }, {}, undefined, orders);
  const pilot = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(crew) });
  pass(2);
  crew.have(({ guns }) => {
    guns[0]!.attachments = { under: { item: 'grip', tier: 4 } };
  });
  kept();
  pass(1.1);
  await settled();
  pass(0.3);
  assert.equal(started(pilot), null);
  assert.equal(pilot.rally!.locked, false);
  assert.equal(pilot.rally!.commanders[0]!.squad[0]!.gun?.under, 'grip');
  pilot.says({ at: 'console', ready: false, locked: false });
  pass(0.1);
  pilot.says({ at: 'pads', ready: true, locked: true });
  pass(3.1);
  await settled();
  pass(0.3);
  assert.equal(started(pilot), 1);
  assert.match(pilot.rally!.start!.manifest, /"under":"grip"/);
});

test('replacing a commander during countdown never launches the new save through the old session', async () => {
  const file = { ...FILES.ada, intro: { seed: 81 } };
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  const { arrives, pass, kept } = pads({}, { ada: file }, undefined, orders);
  const pilot = await arrives('ada', { flight: HOLD, ready: true });
  pass(2);
  file.intro.seed++;
  kept();
  pass(1.1);
  await settled();
  pass(0.3);
  assert.equal(started(pilot), null);
  assert.equal(pilot.rally!.locked, false);
  assert.deepEqual(pilot.rally!.commanders[0]!.squad, []);
});

test('swapping two identical carbines requires confirmation and the flight reports only the new private serial', async () => {
  const crew = crewOf(1, 'Harrow');
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  const { arrives, pass, kept, over, paid } = pads({ ada: crew }, {}, undefined, orders);
  const pilot = await arrives('ada', { flight: HOLD, ready: true, squad: idsOf(crew) });
  pass(2);
  const old = crew.crew().soldiers[0]!.weapon;
  crew.have((roster) => {
    roster.soldiers[0]!.weapon = storeGun(roster, 0, 'Spare');
  });
  const replacement = crew.crew().soldiers[0]!.weapon;
  assert.notEqual(old, replacement);
  kept();
  pass(1.1);
  await settled();
  pass(0.2);
  assert.equal(pilot.rally!.locked, false);
  assert.equal(started(pilot), null);
  pilot.says({ at: 'console', ready: false, locked: false });
  pass(0.1);
  pilot.says({ at: 'pads', ready: true, locked: true });
  pass(3.1);
  await settled();
  pass(0.3);
  assert.equal(started(pilot), 1);
  assert.ok(!pilot.rally!.start!.manifest.includes(JSON.stringify(replacement)));
  pilot.lands();
  pass(1);
  Object.assign(over, { how: true, done: true });
  pass(0.1);
  assert.equal(paid[0]!.sortie.team[0]!.gun, replacement);
});
