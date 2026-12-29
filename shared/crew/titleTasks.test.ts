import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Deeds, countDeeds, deedsOf, type Job, progressOf, recordAt, tasksDone, titleNews } from './titleTasks.ts';
import { type Task, titleOf, titles } from './titles.ts';

const fresh = recordAt(1);
const tasks = titles.flatMap((title) => title.tasks);
const task = (id: string) => tasks.find((each) => each.id === id)!;
const flown = (more: Partial<Deeds> = {}): Deeds => ({
  ...{ kind: 'open', level: 0, region: 'tern/cold-harbor', won: true, home: false, jobs: [] },
  ...{ kills: 0, rescues: 0, stands: 0, ...more },
});
/** A mission that counts once toward `task`, and as the `nth` different one where it counts those. */
const toward = ({ moment, when = {}, distinct }: Task, nth: number): Deeds => {
  const times = Number(moment !== 'win' && moment !== 'job');
  return flown({
    kind: (when.kind?.[0] ?? 'open') as Deeds['kind'],
    level: Number(when.level?.[0] ?? 0),
    region: distinct ? `planet/${nth}` : 'planet/0',
    won: moment === 'win',
    home: when.home?.[0] === 'all',
    jobs: (when.job ?? []) as Job[],
    ...{ kills: moment === 'kill' ? times : 0, rescues: moment === 'rescue' ? times : 0 },
    stands: moment === 'stand' ? times : 0,
  });
};
const complete = (from: typeof fresh, each: Task) =>
  Array.from({ length: each.target }, (_none, nth) => toward(each, nth)).reduce(countDeeds, from);

test('every title keeps its save number, and every task has an id of its own and can be done', () => {
  assert.deepEqual(
    titles.map(({ id, name }) => [id, name]).sort(([a], [b]) => Number(a) - Number(b)),
    [
      [9, 'Signal Keeper'],
      [12, 'Pathfinder'],
      [15, 'Dust Walker'],
      [18, 'Iron Commodore'],
      [21, 'Last One Out'],
      [24, 'Warden of Raum'],
    ],
  );
  assert.equal(new Set(tasks.map(({ id }) => id)).size, tasks.length);
  for (const each of tasks) {
    assert.ok(each.target > 0);
    assert.equal(progressOf(each, complete(fresh, each)), each.target, each.id);
    // The number a player reads is the one counted.
    assert.match(each.words.replace(',', ''), new RegExp(each.target === 1 ? '' : `\\b${each.target}\\b`), each.id);
  }
});

test('a mission counts toward each task it matches, never past a target', () => {
  const grim = flown({ level: 4, jobs: ['target'], kills: 40 });
  let record = Array.from({ length: 12 }, () => grim).reduce(countDeeds, fresh);
  const have = (id: string) => progressOf(task(id), record);
  assert.deepEqual([have('operations'), have('operations-hard'), have('grim-operations')], [12, 12, 12]);
  assert.equal(have('targets'), task('targets').target);
  assert.equal(record.tasks['targets'], 12, 'the rest is kept, for a target raised later');
  assert.deepEqual([have('defense-kills'), have('grim-defenses'), have('everyone')], [0, 0, 0], 'none of another kind');
  record = countDeeds(record, flown({ won: false, home: true, kind: 'hold', kills: 9, rescues: 3, stands: 1 }));
  assert.deepEqual([have('defenses'), have('everyone')], [0, 0], 'a lost mission is no win');
  assert.deepEqual([have('defense-kills'), have('rescues'), have('rescues-hard'), have('stands')], [9, 3, 0, 1]);
});

test('a task of different regions counts each of them once', () => {
  const record = ['a/one', 'a/one', 'b/one', 'a/two'].map((region) => flown({ region })).reduce(countDeeds, fresh);
  assert.equal(progressOf(task('operation-regions'), record), 3);
  assert.equal(progressOf(task('operations'), record), 4);
});

test('a title is theirs the moment its last task is done, for good, and nothing before that', () => {
  const title = titleOf(21)!;
  const last = title.tasks.at(-1)!;
  const short = title.tasks.slice(0, -1).reduce(complete, fresh);
  const before = Array.from({ length: last.target - 1 }, (_none, nth) => toward(last, nth)).reduce(countDeeds, short);
  assert.equal(tasksDone(title, before), title.tasks.length - 1);
  assert.deepEqual(before.earned, []);
  const done = countDeeds(before, toward(last, last.target));
  assert.deepEqual(done.earned, [21]);
  assert.deepEqual(countDeeds(done, flown()).earned, [21]);
  assert.deepEqual(titleNews(before, done).slice(-2), [
    `Task done: ${last.name}. ${last.words}`,
    'Title earned: Last One Out. Equip it from Titles in the pause menu.',
  ]);
  assert.deepEqual(titleNews(done, countDeeds(done, flown())), []);
});

test('the titles a level had given stay theirs, with every task still to do', () => {
  const earned = [1, 14, 15, 29, 30, 89, 90, 100, NaN].map((level) => recordAt(level).earned);
  const all = [9, 12, 15, 18, 21, 24];
  assert.deepEqual(earned, [[], [], [9], [9], [9, 12], all.slice(0, 5), all, all, []]);
  assert.equal(tasksDone(titleOf(9)!, recordAt(100)), 0);
  assert.deepEqual(countDeeds(recordAt(30), flown()).earned, [9, 12]);
});

test('what a room says is read whole or not at all', () => {
  const said = flown({ jobs: ['relay', 'posts'], kills: 12 });
  assert.deepEqual(deedsOf(JSON.parse(JSON.stringify(said))), said);
  assert.deepEqual(deedsOf({ ...said, jobs: ['relay', 'everything'] })?.jobs, ['relay']);
  for (const wrong of [
    ...[undefined, null, 'won', [], {}, { ...said, kind: 'drill' }, { ...said, level: -1 }, { ...said, region: '' }],
    ...[
      { ...said, jobs: 'relay' },
      { ...said, kills: '12' },
      { ...said, rescues: 0.5 },
      { ...said, stands: NaN },
    ],
  ])
    assert.equal(deedsOf(wrong), null, JSON.stringify(wrong));
});
