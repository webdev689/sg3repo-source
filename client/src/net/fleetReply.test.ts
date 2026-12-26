import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../../../shared/war/war.ts';
import { warOf } from './warLink.ts';

test('the actual report carries supplies, fleets and orbital orders together and leaves the private receipts out', () => {
  const now = step(begin(480000), 480003);
  const posts = { 'nacre/east-pier': { owner: 'Crimson', loads: 2, source: 'nacre/lantern-shoal' } };
  const answer = warOf({ ...now, posts });
  assert.deepEqual(answer?.posts, posts);
  assert.deepEqual(answer?.fleets, now.fleets);
  assert.deepEqual(answer?.orbits, now.orbits);
  assert.equal(Object.hasOwn(answer, 'counted'), false);
  const legacy = { ...now };
  delete legacy.fleets;
  delete legacy.orbits;
  assert.deepEqual(warOf({ ...legacy, posts })?.posts, posts);
  assert.equal(warOf({ ...legacy })?.fleets, undefined);
});

test('an invalid route, score, hull, winner, timed-out notification or duplicate command cannot create a fleet', () => {
  const now = step(begin(480000), 480003);
  const fleet = now.fleets!.Crimson,
    battle = now.orbits![0]!;
  for (const change of [
    { hull: [1, 2] },
    { hull: [101, 0, 99] },
    { at: 'raum' },
    { route: ['false'] },
    { order: 'invalid' },
  ]) {
    assert.equal(warOf({ ...now, fleets: { ...now.fleets, Crimson: { ...fleet, ...change } } })?.fleets, undefined);
  }
  for (const orbits of [
    [battle, battle],
    [{ ...battle, guard: 3 }],
    [{ ...battle, guardRuns: 7 }],
    [{ ...battle, winner: battle.defender }],
    [{ ...battle, until: 1 }],
    [null],
  ]) {
    assert.equal(warOf({ ...now, orbits })?.fleets, undefined);
  }
  assert.equal(
    warOf({ ...now, posts: { 'nacre/east-pier': { owner: 'Crimson', loads: 3, source: null } } })?.posts,
    undefined,
  );
});

test('a watch cannot be assigned to a different fleet, a broken flight or an impossible arrival time', () => {
  const now = step(begin(480000), 480003);
  const watch = now.orbits![0]!;
  const party = now.fleets![watch.attacker];
  const check = (change: object) =>
    warOf({ ...now, fleets: { ...now.fleets, [watch.attacker]: { ...party, ...change } } });
  assert.ok(check({})?.fleets);
  for (const change of [
    { front: watch.front - 1 },
    { front: null, order: 'patrol' },
    { at: 'tern', region: 'tern/cold-harbor' },
    { until: now.hour - 1 },
    { order: 'recovery' },
    { order: 'defense' },
    { until: now.hour + 2, route: [party.at === 'tern' ? 'nacre' : 'tern', party.at] },
  ])
    assert.equal(check(change)?.fleets, undefined);
  const extra = { ...now.fleets, Unverified: { ...party, route: null } };
  assert.equal(warOf({ ...now, fleets: extra })?.fleets, undefined);
});

test('an announced fleet operation needs a paired route or its own current watch', () => {
  const enRoute = begin(480000);
  const now = step(enRoute, 480003);
  assert.deepEqual(warOf({ ...enRoute })?.fleets, enRoute.fleets);
  assert.equal(warOf({ ...now, orbits: now.orbits!.slice(1) })?.fleets, undefined);
  const fleets = enRoute.fleets!;
  const ship = fleets.Crimson;
  for (const change of [{ order: 'defense' }, { front: null, order: 'patrol' }, { front: null, order: 'recovery' }]) {
    assert.equal(warOf({ ...enRoute, fleets: { ...fleets, Crimson: { ...ship, ...change } } })?.fleets, undefined);
  }
});

test('posts need their own ground and a valid supply state, while a cut line keeps the lost depot name', () => {
  const now = begin(480000);
  const region = 'nacre/east-pier';
  const post = { owner: 'Crimson', loads: 2, source: 'nacre/lantern-shoal' };
  const read = (edit: object) => warOf({ ...now, posts: { [region]: { ...post, ...edit } } })?.posts;
  assert.ok(read({}));
  assert.equal(read({ owner: 'Jovian' }), undefined);
  assert.equal(read({ loads: 1 }), undefined);
  assert.equal(read({ loads: 1, source: null, cut: now.hour }), undefined);
  const source = 'nacre/gannet-sound';
  assert.equal(read({ source }), undefined);
  assert.ok(read({ source, cut: now.hour }));
});
