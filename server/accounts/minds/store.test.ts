import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOST_MIND } from '../../../shared/minds/life.ts';
import { about, lying } from '../../../shared/minds/people.ts';
import { sqliteForTests } from '../sqliteForTests.ts';
import { after, fleet } from './mindsForTests.ts';
import { claim, holders, keep } from './store.ts';

test('a turn keeps every mind under its own stamp, a page at a time, and none under another', async () => {
  const database = sqliteForTests();
  const minds = Array.from({ length: 60 }, (_one, index) => ({
    ...{ who: 'p' + index, hour: 5, through: index, note: '{}', body: 'b.' + '0.'.repeat(MOST_MIND / 2 - 1) },
  }));
  const pages = keep(database, 'mine', minds);
  assert.equal(pages.length, 4);
  const count = async () =>
    (await database.prepare('SELECT count(*) AS n,sum(through) AS sum FROM command_minds').first<object>())!;
  await database.batch(pages);
  assert.deepEqual(await count(), { n: 1, sum: 0 });
  assert.equal((await database.batch([claim(database, 'mine', 'not this'), ...pages]))[0]!.meta.changes, 0);
  assert.deepEqual(await count(), { n: 1, sum: 0 });
  assert.equal((await database.batch([claim(database, 'mine', ''), ...pages]))[0]!.meta.changes, 1);
  assert.deepEqual(await count(), { n: 61, sum: 1770 });
  assert.deepEqual(keep(database, 'mine', []), []);
});

test('whoever expects something of a person is found, past a mind nobody can read', async () => {
  const { database, keep: put } = fleet();
  const fallen = after('blank', (mind) => mind.learn(1, 8, [1, 0, 0], [lying(2000)]));
  await put('p1', fallen, 1);
  await put(
    'p2',
    after('blank', (mind) => mind.learn(1, 8, [1, 0, 0], [about(2001)])),
    1,
  );
  await put('p3', 'b."[{broken.' + about(2000).toString(36) + '.', 1);
  await put('uKEEN.1', fallen, 1);
  const word = lying(2000).toString(36);
  assert.deepEqual(await holders(database, [about(2000).toString(36), word]), [['p1', word]]);
  const { length } = database.trips;
  assert.deepEqual(await holders(database, []), []);
  assert.equal(database.trips.length, length);
  // What it promises is not taken for whom it is of: 1,000 thousandths is a number like any other.
  assert.ok(fallen.split('.').includes((1000).toString(36)));
  assert.equal((await holders(database, [(1000).toString(36)])).length, 0);
});
