import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Result } from '../../shared/war/war.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';
import { accounts } from './accountsForTests.ts';
import { HOUR } from './limits.ts';
import { count, type Counted, theWar } from './war.ts';

const region = 'vitria/black-lens';
const front = { region, attacker: 'Crimson', defender: 'Dorset' } as const;
const other = { region: 'tern/south-cut', attacker: 'Jovian', defender: 'Saturnian' } as const;
const mission = (id: string, change: Partial<Result> = {}): Result => ({
  id,
  region,
  opened: HOUR_NOW,
  level: 0,
  out: true,
  pledges: ['Dorset'],
  ...change,
});

/** Start at an existing front in a war saved before freight was tracked. */
async function battle(bar = 0.5) {
  const {
    deps: { database },
    clock,
    ask,
    guest,
  } = accounts();
  clock.now = HOUR_NOW * HOUR;
  const before = { ...warWith({ ...front, bar }, other), counted: [{ id: 'old-sortie', moved: -0.06 }] };
  const body = JSON.stringify(before, (key, value: unknown) =>
    key === 'posts' || key === 'freight' ? undefined : value,
  );
  await database.prepare('INSERT INTO war (id, version, body) VALUES (1, 1, ?1)').bind(body).run();
  const read = () => theWar(database, clock.now);
  const tell = (result: Result) => count(database, result, clock.now);
  return { database, read, tell, ask, guest };
}

test('a legacy receipt earns no new freight, then a four-seat Company delivers once across concurrent retries', async () => {
  const { read, tell, ask, guest } = await battle();
  const before = await read();
  assert.deepEqual(await tell(mission('old-sortie')), { moved: -0.06, bar: 0.5 });
  assert.deepEqual(await read(), before);
  const squad = mission('private-flight', { pledges: ['Dorset', 'Dorset', 'Dorset', 'Dorset'] });
  const replies = await Promise.all(Array.from({ length: 32 }, () => tell(squad)));
  for (const reply of replies) assert.deepEqual(reply, replies[0]);
  assert.deepEqual(replies[0]!.delivery, { region, opened: HOUR_NOW, loads: 1, staged: false });
  const after = await read();
  assert.equal(after.posts?.[region]?.loads, 1);
  assert.equal(after.fronts[0]!.bar, 0.44);
  const token = await guest();
  const { body: shown } = await ask('GET', '/v1/war', { token });
  assert.deepEqual(shown['posts'], after.posts);
  assert.equal(Object.hasOwn(shown, 'counted'), false);
  assert.doesNotMatch(JSON.stringify(shown), /private-flight|old-sortie/);
  assert.equal((await ask('POST', '/v1/war', { token, body: mission('from-the-page') })).status, 405);
  assert.deepEqual(await read(), after);
});

test('a receipt on one front cannot be spent on a second region or another opening of the first', async () => {
  const { read, tell } = await battle();
  const sortie = mission('same-id', { pledges: ['Crimson'] });
  const first = await tell(sortie);
  assert.deepEqual(first.delivery, { region, opened: HOUR_NOW, loads: 1, staged: true });
  const before = await read();
  const crossed = await tell({ ...sortie, region: other.region, pledges: [other.defender] });
  assert.equal(crossed.moved, 0);
  assert.equal(crossed.delivery, undefined);
  assert.deepEqual(await tell({ ...sortie, opened: HOUR_NOW - 1 }), { moved: 0, bar: 0 });
  assert.deepEqual(await tell(sortie), first);
  assert.deepEqual(await read(), before);
});

test('accepted loads on both sides stay spent past the last 64 reports, including after the post is full', async () => {
  const { read, tell } = await battle();
  const loads: Result[] = [];
  const receipts: Counted[] = [];
  for (const round of [1, 2]) {
    const pair = [mission('hold-' + round), mission('take-' + round, { pledges: ['Crimson'] })];
    loads.push(...pair);
    const answers = await Promise.all([...pair, ...pair].map(tell));
    receipts.push(...answers.slice(0, pair.length));
    const paid = await read();
    assert.equal(paid.posts?.[region]?.loads, round);
    assert.equal(paid.fronts[0]!.freight?.Crimson, round);
    for (let n = 0; n < 68; n++)
      await tell(mission(`other-${round}-${n}`, { out: false, pledges: [n % 2 ? 'Crimson' : 'Dorset'] }));
    const busy = await read();
    assert.equal(busy.fronts[0]!.opened, HOUR_NOW);
    assert.ok(busy.recent.Dorset > paid.recent.Dorset);
    const retries = await Promise.all(loads.map(tell));
    assert.deepEqual(retries, receipts, 'each squad gets its own original progress, even when the bar has moved');
    for (const [n, retry] of retries.entries())
      assert.deepEqual(retry.delivery, { region, opened: HOUR_NOW, loads: 1 + Math.floor(n / 2), staged: n % 2 === 1 });
    assert.deepEqual(await read(), busy, 'no second influence or freight for any accepted load');
  }
});

for (const side of ['attacker', 'defender'] as const)
  test(`the ${side} can retry the last delivery after settlement and get the exact final bar`, async () => {
    const takes = side === 'attacker';
    const { read, tell } = await battle(takes ? 0.96 : 0.04);
    const sortie = mission('last', { pledges: [front[side]] });
    const first = await tell(sortie);
    assert.equal(first.bar, takes ? 1 : 0);
    assert.equal(first.settled, front[side]);
    assert.deepEqual(first.delivery, { region, opened: HOUR_NOW, loads: 1, staged: takes });
    const after = await read();
    assert.deepEqual(after.posts?.[region], { owner: front[side], loads: 1, source: null });
    assert.deepEqual(await tell(sortie), first);
    assert.deepEqual(await tell({ ...sortie, id: 'late' }), { moved: 0, bar: 0 });
    assert.deepEqual(await read(), after);
  });

test('a failed war write leaves no receipt behind to block the retry', async () => {
  const { database, read, tell } = await battle();
  const before = await read();
  const flight = mission('retry');
  await database.prepare("CREATE TRIGGER offline BEFORE UPDATE ON war BEGIN SELECT RAISE(ABORT, 'offline'); END").run();
  await assert.rejects(tell(flight), /offline/);
  await database.prepare('DROP TRIGGER offline').run();
  assert.deepEqual(await read(), before);
  await tell(flight);
  const after = await read();
  assert.equal(after.posts?.[region]?.loads, 1);
  await tell(flight);
  assert.deepEqual(await read(), after);
});

test('32 distinct Companies completing together move the same front once each and only finish one post', async () => {
  const { database, read, tell } = await battle();
  const recent = { Crimson: 200000, Jovian: 200000, Saturnian: 200000, Dorset: 200000 };
  await database
    .prepare('UPDATE war SET body = ?1 WHERE id = 1')
    .bind(JSON.stringify({ ...(await read()), recent }))
    .run();
  const flights = Array.from({ length: 32 }, (_value, n) =>
    mission('company-' + n, { pledges: ['Dorset', 'Dorset', 'Dorset', 'Dorset'] }),
  );
  const reports = await Promise.all(flights.map(tell));
  assert.ok(reports.every(({ moved }) => moved < 0));
  assert.deepEqual(reports.flatMap(({ delivery }) => delivery?.loads ?? []).sort(), [1, 2]);
  const after = await read();
  assert.equal(after.posts?.[region]?.loads, 2);
  assert.equal(new Set(after.counted.map(({ id }) => id)).size, flights.length + 1);
  assert.deepEqual(await Promise.all(flights.map(tell)), reports);
  assert.deepEqual(await read(), after);
});

test('concurrent room retries leave one set of defenses and damage in the public and stored war', async () => {
  const { read, tell, ask, guest } = await battle();
  const sortie = mission('private-damage', { battle: { held: 3, report: (1 << 5) | (2 << 7) | (1 << 9) } });
  const before = await read();
  assert.equal(before.battlefields, undefined);
  await Promise.all([tell(sortie), tell(sortie), tell(sortie)]);
  const after = await read();
  const expected = {
    sites: [{ post: 3, owner: 'Dorset', until: HOUR_NOW + 72 }],
    wrecks: [HOUR_NOW + 16],
    craters: [HOUR_NOW + 24, HOUR_NOW + 48],
    crossing: HOUR_NOW + 6,
  };
  assert.deepEqual(after.battlefields, { [region]: expected });
  const { body } = await ask('GET', '/v1/war', { token: await guest() });
  assert.deepEqual(body['battlefields'], after.battlefields);
  assert.doesNotMatch(JSON.stringify(body), /private-damage|heldPosts|fieldReport/);
});
