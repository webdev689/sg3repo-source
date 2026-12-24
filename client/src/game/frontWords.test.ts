import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frontTitle, longAgo, newsWords, stateWords, timeLeft } from './frontWords.ts';

test('a front, a planet and what has happened are each said in a plain line', () => {
  assert.equal(frontTitle({ attacker: 'Crimson', defender: 'Dorset' }), 'Crimson attacks Dorset');
  assert.equal(frontTitle({ attacker: 'Lattice', defender: 'Dorset' }), 'The Lattice is taking it');
  assert.equal(frontTitle({ attacker: 'Lattice', defender: 'Dorset' }, true), 'The Axis is taking it');
  assert.equal(frontTitle({ attacker: null, defender: 'Lattice' }), 'Take it back from the Lattice');
  assert.equal(frontTitle({ attacker: null, defender: null }), 'Nobody holds it yet');
  assert.equal(stateWords({ state: 'Controlled', holder: 'Crimson' }), 'Crimson controlled');
  assert.equal(stateWords({ state: 'Contested', holder: null }), 'Contested');
  const news = { at: 0, by: 'Crimson', from: 'Lattice' } as const;
  assert.equal(
    newsWords({ ...news, what: 'took', place: '' }, 'Henge Line'),
    'Crimson took Henge Line from the Lattice.',
  );
  assert.equal(newsWords({ ...news, what: 'took', place: '', from: null }, 'Henge Line'), 'Crimson took Henge Line.');
  assert.equal(
    newsWords({ ...news, what: 'held', place: '' }, 'Henge Line'),
    'Crimson held Henge Line against the Lattice.',
  );
  assert.equal(newsWords({ ...news, what: 'arrived', place: '' }, 'Nacre'), 'The Axis came to Nacre.');
  assert.equal(newsWords({ ...news, what: 'repelled', place: '' }, 'Nacre'), 'The Axis was driven off Nacre.');
});

test('time is told as a clock across a room is read', () => {
  assert.deepEqual([49, 21.72, 0.5, -1].map(timeLeft), ['2d 1h', '21h 44m', '30m', '0m']);
  assert.deepEqual([0.2, 5.9, 47, 50].map(longAgo), ['Just now', '5h ago', '47h ago', '2d ago']);
});
