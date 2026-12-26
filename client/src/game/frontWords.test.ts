import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frontTitle, longAgo, newsWords, stateWords, timeLeft, toldNews } from './frontWords.ts';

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
  assert.equal(
    newsWords({ ...news, what: 'saved', place: '' }, 'Henge Line'),
    'Crimson saved Henge Line from the Lattice, and holds it now.',
  );
  assert.equal(newsWords({ ...news, what: 'arrived', place: '' }, 'Nacre'), 'The Axis came to Nacre.');
  assert.equal(newsWords({ ...news, what: 'repelled', place: '' }, 'Nacre'), 'The Axis was driven off Nacre.');
});

test('a squad is told what its mission did, that its front had closed, or that it could not be counted', () => {
  const told = { number: 1, at: 'briar/walled-garden', moved: -0.06, bar: 0.38, settled: undefined };
  const news = (change: object) => toldNews({ ...told, ...change }, { front: 1, sides: null }, 'Walled Garden'),
    words = (change: object) => news(change).text,
    share = (change: object) => news(change).front.share?.map((part) => part.toFixed(2)) ?? null;
  assert.equal(words({}), 'Front moved 6% your way. You hold 62%.');
  assert.equal(words({ moved: 0.035, bar: 0.515 }), 'Front moved 3.5% your way. You hold 51.5%.');
  assert.equal(words({ moved: 0.0002, bar: 0.505 }), 'Front moved under 0.1% your way. You hold 50.5%.');
  assert.equal(words({ moved: -0.003, bar: 0.0002 }), 'Front moved 0.3% your way. You hold over 99.9%.');
  assert.equal(words({ moved: 0.0002, bar: 0.0002 }), 'Front moved under 0.1% your way. You hold under 0.1%.');
  assert.equal(words({ moved: 0 }), 'The front closed before your mission ended.');
  assert.equal(words({ moved: null }), 'The war could not be reached, so your mission did not count.');
  assert.equal(words({ settled: 'Jovian' }), 'Walled Garden is now held by Jovian.');
  assert.deepEqual(share({}), ['0.56', '0.62'], 'theirs is what the Lattice has not');
  assert.deepEqual(share({ moved: 0.05, bar: 0.3 }), ['0.25', '0.30'], 'and of land taken back, what they have');
  assert.deepEqual([{ moved: 0 }, { moved: null }, { settled: 'Jovian' }].map(share), [null, null, null]);
});

test('time is told as a clock across a room is read', () => {
  assert.deepEqual([49, 21.72, 0.5, -1].map(timeLeft), ['2d 1h', '21h 44m', '30m', '0m']);
  assert.deepEqual([0.2, 5.9, 47, 50].map(longAgo), ['Just now', '5h ago', '47h ago', '2d ago']);
});

test('a room receipt distinguishes delivered from staged stores and keeps the influence range', () => {
  const result = { at: 'nacre/east-pier', number: 12, moved: -0.1, bar: 0.4, settled: undefined };
  const delivery = { region: result.at, opened: 10, loads: 1, staged: false };
  const words = toldNews({ ...result, delivery }, null, 'East Pier');
  assert.match(words.text, /Forward post 1\/2/);
  assert.deepEqual(words.front, toldNews(result, null, 'East Pier').front);
  assert.match(toldNews({ ...result, delivery: { ...delivery, staged: true } }, null, 'East Pier').text, /Staged 1\/2/);
  assert.match(toldNews({ ...result, delivery, settled: 'Crimson' }, null, 'East Pier').text, /Load delivered/);
});

test('a fleet receipt adds only the accepted orbital result alongside the load and ordinary movement', () => {
  const home = { at: 'nacre/east-pier', number: 4, moved: 0.1, bar: 0.7, settled: undefined };
  const fleet = { job: 'raid', marks: 1, status: 'scored' } as const;
  const delivery = { region: home.at, opened: 0, loads: 2, staged: true };
  const done = toldNews({ ...home, delivery, fleet }, null, 'East Pier');
  assert.deepEqual(done.front, toldNews(home, null, 'East Pier').front);
  assert.match(done.text, /Staged 2\/2.*Relay raid \+1 · 1\/2/);
  assert.match(
    toldNews({ ...home, settled: 'Crimson', fleet: { ...fleet, job: 'guard' } }, null, 'East Pier').text,
    /Relay guard \+1/,
  );
  assert.match(
    toldNews({ ...home, fleet: { ...fleet, status: 'missed', countedRun: true } }, null, 'East Pier').text,
    /Extraction counts toward relay rate/,
  );
  for (const status of ['missed', 'expired', 'full'] as const) {
    const words = toldNews({ ...home, fleet: { ...fleet, status } }, null, 'East Pier').text;
    assert.doesNotMatch(words, /\+1/);
    assert.match(words, /fleet mark|contest ended|Fleet marks already full/);
  }
});
