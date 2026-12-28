import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  careerOf,
  hardestAt,
  commanderTitles,
  levelReading,
  noTitle,
  titleLevel,
  titlesAt,
  titleWorn,
} from './commanderCareer.ts';

test('a commander rises by what their missions paid, each level asking ninety more than the last', () => {
  assert.deepEqual(careerOf(0), { level: 1, current: 0, required: 150 });
  assert.deepEqual(careerOf(149), { level: 1, current: 149, required: 150 });
  assert.deepEqual(careerOf(150), { level: 2, current: 0, required: 240 });
  // What the middle commander brings home from the intro.
  assert.deepEqual(careerOf(435), { level: 3, current: 45, required: 330 });
  // The totals the decision note gives.
  for (const [level, total] of [
    [10, 4590],
    [50, 113_190],
    [100, 451_440],
  ] as const) {
    assert.equal(careerOf(total).level, level);
    assert.equal(careerOf(total - 1).level, level - 1);
  }
  assert.deepEqual(careerOf(4_000_000_000), { level: 100 });
  for (const bad of [Number.NaN, -5, Number.NEGATIVE_INFINITY]) assert.equal(careerOf(bad).level, 1);
  for (const earned of [0, 435, 9999, 58_410]) assert.ok(levelReading(careerOf(earned)));
});

test('Easy and Normal are open to everyone, and each harder difficulty from the level it asks', () => {
  assert.deepEqual([1, 4, 5, 8, 9, 11, 12, 100].map(hardestAt), [1, 1, 2, 2, 3, 3, 4, 4]);
  // The totals the decision note gives.
  for (const [hardest, total] of [
    [2, 1140],
    [3, 3720],
    [4, 6600],
  ] as const)
    assert.deepEqual(
      [total - 1, total].map((earned) => hardestAt(careerOf(earned).level)),
      [hardest - 1, hardest],
    );
});

test('only the original fifteen-level milestones survive and all earned titles are selectable', () => {
  const ids = [9, 12, 15, 18, 21, 24];
  assert.deepEqual(
    titlesAt(100).map((id) => commanderTitles[id]),
    ['No title', 'Signal Keeper', 'Pathfinder', 'Dust Walker', 'Iron Commodore', 'Last One Out', 'Warden of Raum'],
  );
  for (let level = 1; level <= 100; level++) {
    const earned = [noTitle, ...ids.slice(0, Math.floor(level / 15))];
    assert.deepEqual(titlesAt(level), earned);
    for (let id = 0; id <= 27; id++) {
      assert.equal(titleWorn(id, level), earned.includes(id) ? id : 0);
      assert.equal(titleLevel(id), ids.includes(id) ? (ids.indexOf(id) + 1) * 15 : null);
    }
  }
  assert.equal(titleWorn(undefined, 100), noTitle);
  for (const level of [NaN, Infinity, -1]) assert.deepEqual(titlesAt(level), [noTitle]);
});
