import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Front, Result, War } from '../../shared/war/war.ts';
import { accounts } from './accountsForTests.ts';
import { HOUR } from './limits.ts';
import { count, theWar } from './war.ts';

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
