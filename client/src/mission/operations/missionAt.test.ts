import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Planned } from '../../../../shared/rooms/rally.ts';
import { AFTER_TAG, After } from '../../../../shared/war/aftermath.ts';
import { shiftArrival } from './expeditionGround.ts';
import { fieldOrders } from './fieldOrders.ts';
import { Bytes } from './missionGround.ts';
import { holdGround, holdRegion } from './holdGround.ts';
import { landing } from './landings.ts';
import { groundFor, makeGround, survey } from './missionAt.ts';

const at = 'vitria/pale-shards',
  sides = { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: null } as const,
  plan = (kind: Planned['kind'], other: Partial<Planned> = {}): Planned => ({
    ...{ at, kind, level: 1, day: 20_000, won: 0, drop: null, cause: { front: 5, sides }, ...other },
  });
const regionOf = (planned: Planned) => groundFor(survey(planned), null).region;

test('a landing site’s land is made once, whatever is looked at there, and each hold on it is as if made afresh', () => {
  const [open, walled] = [regionOf(plan('open')), regionOf(plan('hold'))],
    { province, seed } = landing(at)!;
  for (const level of [3, 0]) {
    const made = groundFor(survey(plan('hold', { level })), null),
      afresh = holdGround(holdRegion(province, seed), level);
    assert.equal(made.region, walled);
    assert.deepEqual([made.land, made.orders], [afresh.land, afresh.orders]);
  }
  assert.equal(regionOf(plan('open', { level: 3 })), open);
  assert.equal(regionOf(plan('conquest')), open);
  regionOf(plan('open', { at: 'juniper/sower-fen' }));
  assert.notEqual(regionOf(plan('open')), open, 'another landing site’s takes its place');
});

test('a mission flown again is the one there was, wherever the squad lands, and one that differs is another', () => {
  for (const kind of ['open', 'conquest', 'hold'] as const) {
    const made = survey(plan(kind)),
      drop = { x: 40, z: -60 };
    assert.equal(survey(plan(kind, { drop, cause: { front: 6, sides } })), made, kind);
    const ground = makeGround(plan(kind, { drop }))!;
    // All a room keeps of it is its bytes.
    assert.deepEqual(Object.keys(ground).sort(), ['land', 'orders']);
    for (const other of [{ day: 20_001 }, { won: 1 }, { cause: { front: 5, sides: { ...sides, attacks: false } } }]) {
      assert.equal(survey(plan(kind, other)) === made, kind === 'hold', `${kind} ${Object.keys(other).join()}`);
      survey(plan(kind));
    }
    assert.notEqual(survey(plan(kind, { level: 2 })), made, kind);
    // The one in between has taken its place, so this is another making of it.
    assert.deepEqual(makeGround(plan(kind, { drop })), ground, kind);
  }
});

test('the launch garrison is part of the survey key, and both kinds send the same field extension', () => {
  for (const kind of ['open', 'hold'] as const) {
    const ask = (region: 'held' | 'axis') =>
      plan(kind, { cause: { front: 4, sides: null, field: { ours: 'Jovian', region } } });
    const first = survey(ask('held'));
    assert.equal(survey(ask('held')), first);
    const ground = groundFor(first, null);
    assert.deepEqual(ground.field, ask('held').cause!.field);
    assert.notEqual(survey(ask('axis')), first);
    const data = new DataView(ground.orders.buffer);
    const start = data.byteLength - 16 - 8 * 4 - 8;
    assert.equal(data.getInt32(data.byteLength - 8, true), AFTER_TAG);
    assert.equal(data.getInt32(data.byteLength - 4, true), 0);
    assert.deepEqual(
      [0, 4, 8, 12].map((i) => data.getInt32(start + i, true)),
      [0x46524e54, 0, 1, 4],
    );
    assert.deepEqual(makeGround(ask('held')), { orders: ground.orders, land: ground.land });
  }
});

test('field orders preserve exact regional conditions and reject narrowing an invalid mask', () => {
  const orders = (after: number) => fieldOrders(new Bytes(), { ours: 'Jovian', region: 'held', after }, []);
  for (const flags of [0, After.power | After.engineers, After.infested | After.crossing | After.intel]) {
    const packet = orders(flags);
    const data = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
    assert.equal(data.byteLength, 24);
    assert.equal(data.getInt32(16, true), AFTER_TAG);
    assert.equal(data.getInt32(20, true), flags);
  }
  for (const invalid of [32, -1, 1.5, 2 ** 32, NaN]) assert.throws(() => orders(invalid), RangeError);
});

test('Expedition rejects malformed conditions before the packet can round them to crew reinforcements', () => {
  const arrival = shiftArrival(1);
  assert.equal(shiftArrival(1, After.engineers | After.infested), arrival - 6);
  assert.equal(shiftArrival(1, After.infested), arrival);
  for (const invalid of [After.crossing, After.power, After.intel, -1, 2.5, 2 ** 32 + After.engineers, NaN])
    assert.throws(() => shiftArrival(1, invalid), RangeError);
});
