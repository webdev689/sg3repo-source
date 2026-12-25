import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GROUNDS } from '../platform/planetMusic.ts';
import { MOVES, noteAt, type SCALES, spread, themeOf } from './theme.ts';

const names = ['briar', 'tern', 'rusk', 'mire', 'bastion', 'suture', 'kestrel', 'juniper', 'nacre', 'thorn', 'parch'];
const themes = names.flatMap((id) => GROUNDS.map((ground) => themeOf(id, ground)));

test('no chord of any scale stands on a step whose fifth is not a true one', () => {
  for (const [name, moves] of Object.entries(MOVES)) {
    const theme = { tonic: 60, scale: name as keyof typeof SCALES };
    for (const root of moves.flat())
      assert.equal(noteAt(theme, root + 4) - noteAt(theme, root), 7, `${name}, on the step ${root}`);
    assert.ok(
      moves.some(([root]) => root === 0),
      `${name} has a way to set out from home`,
    );
  }
});

test('a planet has the same music each time it is asked for, and no two planets have the same', () => {
  assert.deepEqual(themeOf('briar', 'spore'), themeOf('briar', 'spore'));
  for (const ground of GROUNDS) {
    const told = names.map((id) => {
      const { tonic, scale, tune, lead, run, beat } = themeOf(id, ground);
      return JSON.stringify([tonic, scale, tune, lead, run, beat]);
    });
    assert.equal(new Set(told).size, names.length, ground);
  }
});

test('every tune and every pattern is two bars or one, whatever way its beat is counted', () => {
  for (const theme of themes) {
    for (const { steps, beats } of [theme.tune, theme.answer]) {
      assert.equal(steps.length, beats.length);
      assert.ok(Math.abs(beats.reduce((sum, each) => sum + each, 0) - 8) < 1e-9);
      assert.ok(steps.every((step) => step >= -1 && step <= 8));
    }
    for (const pattern of [theme.run, theme.beatOf]) {
      assert.equal(pattern.length, 4 * theme.grain);
      assert.equal(pattern[0], 'X', 'every bar begins on its first beat');
    }
    assert.notEqual(theme.lead, theme.reply);
  }
});

test('a scale climbs by its own steps, and an octave up is the same step again', () => {
  const theme = { tonic: 60, scale: 'dorian' } as const;
  assert.deepEqual(
    [-7, -1, 0, 1, 6, 7, 9].map((step) => noteAt(theme, step)),
    [48, 58, 60, 62, 70, 72, 75],
  );
});

test('blows are spread as evenly as they go', () => {
  const marks = (count: number, length: number) =>
    spread(count, length)
      .map((hit) => (hit ? 'x' : '.'))
      .join('');
  assert.equal(marks(3, 8), 'x..x..x.');
  assert.equal(marks(4, 16), 'x...x...x...x...');
});
