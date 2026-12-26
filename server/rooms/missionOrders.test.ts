import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandClock } from '../../shared/rooms/clockForTests.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { CONTROL, WATCH } from '../../shared/war/fleet.ts';
import type { War } from '../../shared/war/war.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';
import { FILES, HOLD, WAR, answerLater, pads, started } from './missionForTests.ts';
import { MissionOrders } from './missionOrders.ts';

const pending = () => answerLater<War>();
const front = { region: 'nacre/east-pier', attacker: 'Jovian', defender: 'Crimson' } as const;
const flight = { at: front.region, kind: 'conquest', level: 1, drop: null } as const;

async function polling(snapshot: War = WAR) {
  const clock = new HandClock();
  const requests: ReturnType<typeof pending>[] = [];
  const orders = new MissionOrders(
    () => {
      const request = pending();
      requests.push(request);
      return request.promise;
    },
    (millis, fire) => clock.after(millis, fire),
  );
  const asked = orders.refresh();
  requests.shift()!.resolve(snapshot);
  await asked;
  const room = pads({}, { ben: { ...FILES.ada, alias: 'Cal' } }, undefined, orders);
  return { requests, orders, room, clock };
}

test('a late attendance poll cannot undo a front closure or start a mission on the old map', async () => {
  const { orders, requests, room, clock } = await polling();
  const page = await room.arrives('ada', { flight: HOLD, ready: true });
  const earlier = orders.refresh();
  room.pass(2.9);
  assert.equal(requests.length, 1);
  room.pass(1.2);
  assert.equal(requests.length, 2, 'one fresh read per countdown, not one per tick');
  assert.equal(page.rally!.start, null);
  assert.equal(page.rally!.count, 0);
  const closed = warWith();
  requests[1]!.resolve(closed);
  await settled();
  requests[0]!.resolve(WAR);
  await earlier;
  room.pass(4);
  assert.equal(orders.war, closed);
  assert.equal(page.rally!.refused, 'quiet');
  assert.equal(page.rally!.start, null);
  assert.equal(clock.waiting, 0);
});

test('a new watch reaches every seat after a transient read failure, without resetting the countdown', async () => {
  const saved = warWith(front);
  const { room, requests, clock } = await polling(saved);
  const first = await room.arrives('ada', { flight });
  const second = await room.arrives('ben');
  first.says({ ready: true });
  second.says({ ready: true });
  room.pass(3.3);
  assert.equal(requests.length, 1);
  assert.equal(first.rally!.planned!.cause?.sides?.fleet, undefined);
  requests[0]!.reject(new Error('temporary outage'));
  await settled();
  const ends = HOUR_NOW + WATCH;
  const active = { ...front, front: HOUR_NOW, hour: HOUR_NOW, ends, until: ends + CONTROL, raid: 1, guard: 0 };
  requests[1]!.resolve({ ...saved, orbits: [active] });
  await settled();
  room.pass(0.2);
  const start = first.rally!.start!;
  assert.equal(start.planned.cause!.sides!.fleet!.ours, 1);
  assert.deepEqual(second.rally!.start, start);
  assert.equal(clock.waiting, 0);
});

test('a hanging read retries once and returns the Company to planning without authorizing stale orders', async () => {
  const { room, requests, clock, orders } = await polling();
  const page = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.2);
  for (let i = 1; i <= 2; i++) {
    assert.equal(requests.length, i);
    clock.advance(3000);
    await settled();
    room.pass(0.1);
  }
  assert.equal(page.rally!.refused, 'war');
  assert.equal(page.rally!.start, null);
  assert.equal(page.rally!.count, null);
  assert.equal(clock.waiting, 0);
  page.says({ mark: { x: 5, z: -4 } });
  for (const request of requests) request.resolve(warWith());
  await settled();
  room.pass(4);
  assert.equal(page.rally!.refused, 'war');
  assert.equal(requests.length, 2);
  assert.equal(orders.war, WAR);
  page.says({ at: 'console', ready: false, locked: false });
  room.pass(0.1);
  page.says({ at: 'pads', flight: HOLD, ready: true, locked: true });
  room.pass(3.2);
  requests[2]!.resolve(WAR);
  await settled();
  room.pass(0.1);
  assert.equal(started(page), 1);
});

test('standing down cancels a pending approval and a fresh countdown cannot borrow it', async () => {
  const { room, requests } = await polling();
  const page = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.2);
  page.says({ ready: false });
  room.pass(0.2);
  page.says({ ready: true });
  room.pass(3.2);
  assert.equal(requests.length, 2);
  requests[0]!.resolve(warWith());
  await settled();
  room.pass(0.1);
  assert.equal(page.rally!.refused, null);
  assert.equal(page.rally!.start, null);
  requests[1]!.resolve(warWith());
  await settled();
  room.pass(0.1);
  assert.equal(page.rally!.refused, 'quiet');
  assert.equal(page.rally!.start, null);
});

test('a new blockade removes the flank before takeoff and requires a current clearance for the regular pads', async () => {
  const saved = {
    ...warWith(front),
    posts: { 'nacre/east-pier': { owner: 'Crimson', loads: 2, source: 'nacre/lantern-shoal' } },
  } as const;
  const clock = new HandClock();
  let read = saved as War;
  let asked = 0;
  const orders = new MissionOrders(
    () => {
      asked++;
      return Promise.resolve(read);
    },
    (millis, fire) => clock.after(millis, fire),
  );
  await orders.refresh();
  const room = pads({}, { ada: { ...FILES.ada, pledge: 'Crimson' } }, undefined, orders);
  const leader = await room.arrives('ada', { flight, ready: true });
  room.pass(2.8);
  assert.equal(leader.rally!.planned!.cause!.sides!.supply, front.region);
  const ends = HOUR_NOW + WATCH;
  const resolved = {
    ...front,
    front: HOUR_NOW,
    hour: HOUR_NOW,
    ends,
    until: ends + CONTROL,
    raid: 1,
    guard: 0,
    guardRuns: 1,
    winner: front.attacker,
  };
  read = { ...saved, hour: ends, orbits: [resolved] };
  room.pass(0.4);
  await settled();
  room.pass(0.2);
  assert.equal(leader.rally!.planned!.cause!.sides!.supply, undefined);
  assert.equal(leader.rally!.planned!.cause!.sides!.blockade, front.attacker);
  assert.equal(leader.rally!.count, 3);
  room.pass(3);
  await settled();
  room.pass(0.2);
  assert.equal(asked, 3);
  assert.equal(leader.rally!.start!.planned.cause!.sides!.supply, undefined);
  assert.equal(leader.rally!.start!.planned.cause!.sides!.blockade, front.attacker);
});
