import assert from 'node:assert/strict';
import { test } from 'node:test';
import { report, type Front, type Result, type War } from '../../shared/war/war.ts';
import { accounts } from './accountsForTests.ts';
import { sweep } from './housekeeping.ts';
import { HOUR } from './limits.ts';
import { count, roomWar, theWar } from './war.ts';

function galaxy() {
  const { deps, clock, ask, guest } = accounts();
  const { database } = deps;
  const look = () => theWar(database, clock.now);
  let told = 0;
  const mission = ({ region, opened }: Front, change: Partial<Result> = {}): Result => ({
    ...{ id: `mission-${told++}`, region, opened, level: 2, out: true, pledges: ['Dorset'] },
    ...change,
  });
  const says = (result: Result) => count(database, result, clock.now);
  const rows = async () => (await database.prepare('SELECT version FROM war').all<{ version: number }>()).results;
  return { clock, ask, guest, look, mission, says, rows, database };
}
const lattices = ({ fronts }: War) => fronts.find(({ attacker }) => attacker === 'Lattice')!;

test('every player sees one war, which goes on by the hour whether or not anyone looks', async () => {
  const { clock, ask, guest, look, rows } = galaxy();
  const token = await guest(),
    shown = async () => (await ask('GET', '/v1/war', { token })).body as unknown as War;
  const first = await shown();
  assert.equal(first.hour, Math.floor(clock.now / HOUR));
  assert.ok(first.fronts.length >= 4);
  assert.equal(Object.hasOwn(first, 'counted'), false, 'which missions were counted is nobody’s to know');
  assert.deepEqual(await shown(), first);
  assert.deepEqual(await rows(), [{ version: 1 }], 'looking writes nothing');
  clock.now += 30 * HOUR;
  const later = await look();
  assert.equal(later.hour, first.hour + 30);
  assert.notDeepEqual(later.fronts, first.fronts);
  assert.equal((await ask('GET', '/v1/war')).status, 401);
});

test('a mission moves its front once, however often its room says so', async () => {
  const { look, mission, says } = galaxy();
  const front = lattices(await look()),
    flown = mission(front);
  const { moved, bar, settled, delivery } = await says(flown);
  assert.ok(moved < 0, 'the Lattice is pushed back');
  assert.deepEqual([bar, settled], [front.bar + moved, undefined]);
  assert.deepEqual(delivery, {
    region: front.region,
    opened: front.opened,
    loads: 1,
    staged: front.defender !== 'Dorset',
  });
  assert.deepEqual(await says(flown), { moved, bar, delivery }, 'an answer that was lost is given again');
  assert.equal(lattices(await look()).bar, bar);
});

test('the mission that settles a front is told whose the region is, and one that comes late moves nothing', async () => {
  const { look, mission, says } = galaxy();
  const front = lattices(await look());
  let last = await says(mission(front));
  for (let flown = 0; last.settled === undefined && flown < 60; flown++) last = await says(mission(front));
  assert.equal(last.settled, 'Dorset');
  assert.deepEqual(await says(mission(front)), { moved: 0, bar: 0 });
});

test('missions that come home together are all counted', async () => {
  const { look, mission, says } = galaxy();
  const front = lattices(await look());
  const all = await Promise.all(Array.from({ length: 6 }, () => says(mission(front, { level: 0 }))));
  assert.ok(all.every(({ moved }) => moved < 0));
  const { counted } = await look();
  assert.equal(counted.length, 6);
});

test('room retries beyond the last 64 reports replay ordinary influence and a settled debrief only once', async () => {
  const { look, mission, says, database, clock, rows, ask, guest } = galaxy();
  const initial = await look();
  const front = lattices(initial);
  const elsewhere = initial.fronts.find(({ attacker }) => attacker === null)!;
  const recent = { Crimson: 300000, Jovian: 300000, Saturnian: 300000, Dorset: 300000 };
  const fronts = initial.fronts.map((each) => (each === front ? { ...each, bar: 0.000001 } : each));
  await database
    .prepare('UPDATE war SET body = ?1')
    .bind(JSON.stringify({ ...initial, fronts, recent }))
    .run();
  const paid = mission(front);
  const settled = await says(paid);
  assert.ok(settled.delivery && settled.settled);
  const plain = mission(elsewhere, { out: false });
  const first = await says(plain);
  assert.ok(first.moved > 0);
  assert.equal(first.delivery, undefined);
  for (let i = 0; i < 80; i++) await says(mission(elsewhere, { out: false }));
  const before = await look();
  assert.equal(before.counted.length, 64);
  assert.ok(before.counted.every(({ id }) => id !== paid.id && id !== plain.id));
  const versions = await rows();
  const replies = await Promise.all(Array.from({ length: 16 }, () => says(plain)));
  for (const reply of replies) assert.deepEqual(reply, first);
  assert.deepEqual(await says(paid), settled);
  assert.deepEqual(await says({ ...plain, opened: plain.opened - 1 }), { moved: 0, bar: 0 });
  assert.deepEqual(await says({ ...paid, region: elsewhere.region, opened: elsewhere.opened }), {
    moved: 0,
    bar: before.fronts.find((each) => each.region === elsewhere.region)!.bar,
  });
  assert.deepEqual(await look(), before);
  assert.deepEqual(await rows(), versions);
  const token = await guest();
  const { body, response } = await ask('GET', '/v1/war', { token });
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.doesNotMatch(JSON.stringify(body), /mission-|receipt|counted/);
  const ids = async () =>
    (await database.prepare('SELECT id FROM war_receipts').all<{ id: string }>()).results.map(({ id }) => id);
  assert.equal((await ids()).length, 82);
  // Housekeeping can run ahead of the next read. Keep the slow liberation front while its opening still matches.
  await sweep(database, clock.now + 72 * HOUR);
  const kept = await ids();
  assert.ok(kept.includes(plain.id) && !kept.includes(paid.id));
  assert.deepEqual(await says(plain), first);
  await database
    .prepare('UPDATE war SET body = ?1')
    .bind(JSON.stringify({ ...before, fronts: [] }))
    .run();
  await sweep(database, clock.now + 96 * HOUR);
  assert.deepEqual(await ids(), []);
  assert.deepEqual(await says(plain), { moved: 0, bar: 0 });
});

test('each hourly sweep processes an indexed, bounded batch of old debriefs', async () => {
  const {
    clock,
    deps: { database },
    rows,
    tripsOf,
    planOf,
  } = accounts();
  await database
    .prepare(
      `WITH RECURSIVE ids(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM ids WHERE n < 4100)
     INSERT INTO war_receipts (id, review, body) SELECT n, 0, json_object('id', n) FROM ids`,
    )
    .run();
  const [batch] = await tripsOf(() => sweep(database, clock.now));
  const query = batch!.find((each) => each.includes('UPDATE war_receipts'))!;
  const plan = await planOf(query);
  assert.ok(
    plan.some((line) => line.includes('receipts_by_review')),
    plan.join('\n'),
  );
  assert.equal(await rows('war_receipts'), 4);
  await sweep(database, clock.now + HOUR);
  assert.equal(await rows('war_receipts'), 0);
});

test('an earlier worker can write during rollout but cannot spend the same mission twice', async () => {
  const { look, mission, says, database, rows } = galaxy();
  const initial = await look();
  const front = initial.fronts.find(({ attacker }) => attacker === null)!;
  const recent = { Crimson: 300000, Jovian: 300000, Saturnian: 300000, Dorset: 300000 };
  const old = mission(front, { out: false });
  // Earlier workers wrote only the war row, unaware of the separate receipts table.
  const write = (version: number, war: War) =>
    database
      .prepare(
        `INSERT INTO war (id, version, body) VALUES (1, ?1 + 1, ?2)
         ON CONFLICT (id) DO UPDATE SET version = excluded.version, body = excluded.body WHERE version = ?1`,
      )
      .bind(version, JSON.stringify(war))
      .run();
  const paid = report({ ...initial, recent }, old);
  await write(1, paid.war);
  for (let index = 0; index < 80; index++) await says(mission(front, { out: false }));
  const before = await look();
  assert.ok(before.counted.every(({ id }) => id !== old.id));
  const answered = await says(old);
  assert.deepEqual(answered, { moved: paid.moved, bar: paid.war.counted[0]!.bar });
  const undeserved = report(before, old);
  assert.notEqual(undeserved.war, before);
  await assert.rejects(write((await rows())[0]!.version, undeserved.war), /war_receipts/);
  assert.deepEqual(await look(), before);
});

test('malformed reports cannot query a paid mission or bind invalid data to the database', async () => {
  const { look, says, mission } = galaxy();
  const flown = mission(lattices(await look()));
  assert.ok((await says(flown)).delivery);
  const before = await look();
  for (const bad of [null, { ...flown, id: {} }, { ...flown, out: 1 }, { ...flown, pledges: null }])
    assert.deepEqual(await says(bad as Result), { moved: 0, bar: 0 });
  assert.deepEqual(await look(), before);
});

test('id-only receipts protect their original liberations past 72 hours, then expire even if others open', async () => {
  const { clock, look, mission, says, database } = galaxy();
  const initial = await look();
  const front = initial.fronts.find(({ attacker }) => attacker === null)!;
  const legacy = mission(front, { out: false });
  const recent = { Crimson: 300000, Jovian: 300000, Saturnian: 300000, Dorset: 300000 };
  const body = { ...initial, fronts: [{ ...front, steady: 130 }], recent, counted: [{ id: legacy.id, moved: 0.02 }] };
  await database.prepare('UPDATE war SET body = ?1').bind(JSON.stringify(body)).run();
  for (let index = 0; index < 70; index++) await says(mission(front, { out: false }));
  assert.ok((await look()).counted.every(({ id }) => id !== legacy.id));
  for (const age of [72, 96]) {
    clock.now = age * HOUR;
    const before = await look();
    const alive = before.fronts.find((each) => each.region === front.region && each.opened === front.opened)!;
    await sweep(database, clock.now);
    assert.deepEqual(await says(legacy), { moved: 0.02, bar: alive.bar });
    assert.deepEqual(await look(), before);
  }
  const other = { ...(await look()), fronts: [{ ...front, opened: front.opened + 1 }] };
  await database.prepare('UPDATE war SET body = ?1').bind(JSON.stringify(other)).run();
  await sweep(database, 120 * HOUR);
  assert.equal(await database.prepare('SELECT id FROM war_receipts').first(), null);
});

test('the room sees the database version for same-hour settlements without storing it inside the war', async () => {
  const { database, clock, mission, says, rows } = galaxy();
  const before = await roomWar(database, clock.now);
  await says(mission(lattices(before)));
  const after = await roomWar(database, clock.now);
  assert.equal(after.hour, before.hour);
  assert.equal(after.version, before.version + 1);
  assert.deepEqual(await rows(), [{ version: after.version }]);
  assert.ok(!Object.hasOwn(await theWar(database, clock.now), 'version'));
});

test('an actual Defense loss leaves one outbreak across account retries and no influence or staged load', async () => {
  const { look, mission, says } = galaxy();
  const before = await look();
  const front = lattices(before);
  const lost = mission(front, { out: false, observation: { kind: 'hold', lost: true } });
  const [first, repeated] = await Promise.all([says(lost), says(lost)]);
  assert.deepEqual(first, repeated);
  assert.equal(first.moved, 0);
  assert.equal(first.delivery, undefined);
  assert.equal(first.bar, front.bar);
  assert.ok(first.change?.added);
  const after = await look();
  assert.equal(after.counted.filter((receipt) => receipt.id === lost.id).length, 1);
  assert.equal(after.aftermath?.[front.region]?.infested, before.hour + 72);
  assert.deepEqual(after.fronts, before.fronts);
});

test('replaying a Defense loss after the last 64 reports cannot revive a cleared outbreak', async () => {
  const { look, mission, says, rows } = galaxy();
  const front = lattices(await look());
  const loss = () => mission(front, { out: false, observation: { kind: 'hold', lost: true } });
  const first = loss();
  const receipt = await says(first);
  const outbreak = (await look()).aftermath?.[front.region]?.outbreak;
  assert.ok(outbreak);
  for (let i = 0; i < 64; i++) await says(loss());
  const reclaimed = await says(mission(front, { observation: { kind: 'hold', lost: false, reclaimed: outbreak } }));
  assert.ok(reclaimed.change?.cleared);
  const clean = await look();
  assert.equal(clean.aftermath?.[front.region], undefined);
  assert.ok(clean.counted.every((entry) => entry.id !== first.id));
  const written = await rows();
  assert.deepEqual(await says(first), receipt);
  assert.deepEqual(await rows(), written);
  assert.deepEqual(await look(), clean);
});
