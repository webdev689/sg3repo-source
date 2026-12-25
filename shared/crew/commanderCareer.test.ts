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

test('every fifth level gives a title, and the six for feats stay locked', () => {
  assert.deepEqual([commanderTitles.length, new Set(commanderTitles).size], [27, 27]);
  assert.deepEqual(titlesAt(4), [noTitle]);
  assert.deepEqual(
    titlesAt(10).map((id) => commanderTitles[id]),
    ['No title', 'Newly Sworn', 'Deck Officer'],
  );
  assert.equal(titlesAt(100).length, 21);
  assert.deepEqual(
    [titleLevel(noTitle), titleLevel(6), titleLevel(7), titleLevel(26), titleLevel(27)],
    [null, null, 5, 100, null],
  );
  assert.equal(commanderTitles[26], 'Stargrim');
  assert.deepEqual([titleWorn(7, 5), titleWorn(7, 4), titleWorn(3, 100), titleWorn(undefined, 100)], [7, 0, 0, 0]);
});
