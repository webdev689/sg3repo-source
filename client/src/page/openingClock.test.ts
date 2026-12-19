import assert from 'node:assert/strict';
import { test } from 'node:test';
import { A_END, A_START, blendLoop, frameAt, patrol, scoreAt } from './openingClock.ts';

import { openingScore } from './openingScore.ts';

const RATE = 48000;

test('the picture plays the film once, then repeats its last 14.4 seconds, counted in samples', () => {
  assert.deepEqual(patrol(0, RATE), { loops: 0, pos: 0 });
  assert.deepEqual(patrol(91.2 - 1 / RATE, RATE), { loops: 0, pos: 91.2 - 1 / RATE });
  // The kit's rule: past 91.2 s, the picture is at 76.8 + ((elapsed - 76.8) % 14.4).
  for (const elapsed of [91.2, 100, 105.7, 230.4, 1000.04]) {
    const { pos } = patrol(elapsed, RATE);
    assert.ok(Math.abs(pos - (76.8 + ((elapsed - 76.8) % 14.4))) < 1 / RATE, String(elapsed));
  }
  assert.equal(patrol(91.2, RATE).loops, 1);
  assert.equal(patrol(105.6, RATE).loops, 2);
});

test('the score plays through once, then repeats from 91.2 to 168 seconds, never the title strike again', () => {
  assert.equal(scoreAt(10, RATE, A_END), 10);
  assert.equal(scoreAt(167.99, RATE, A_END), 167.99);
  // The kit's rule: past 91.2 s, the music is at 91.2 + ((elapsed - 91.2) % 76.8).
  for (const elapsed of [168, 200, 244.8, 600.5]) {
    assert.ok(Math.abs(scoreAt(elapsed, RATE, A_END) - (91.2 + ((elapsed - 91.2) % 76.8))) < 1 / RATE, String(elapsed));
  }
  assert.ok(scoreAt(-1, RATE, A_END) === 0);
});

test("the picture's and the score's loops meet again every 230.4 seconds", () => {
  for (const t of [91.2, 100.3]) {
    assert.ok(Math.abs(patrol(t + 230.4, RATE).pos - patrol(t, RATE).pos) < 1 / RATE);
    assert.ok(Math.abs(scoreAt(t + 230.4, RATE, A_END) - scoreAt(t, RATE, A_END)) < 1 / RATE);
  }
});

/** A score of one channel, `seconds` long, its samples their own index, as a buffer the blend reads. */
function score(seconds: number) {
  const pcm = Float32Array.from({ length: Math.round(seconds * 100) }, (_sample, index) => index);
  return { sampleRate: 100, length: pcm.length, numberOfChannels: 1, getChannelData: () => pcm, pcm };
}

test("the loop's last 60 ms ease from its own samples into the first pass's lead-in to its start", () => {
  const held = score(A_END);
  blendLoop(held);
  const [left, right, n] = [Math.round(A_START * 100), Math.round(A_END * 100), 6];
  assert.equal(held.pcm[right - n], right - n, 'it starts as itself');
  assert.equal(held.pcm[right - n - 1], right - n - 1, 'nothing before it changes');
  // Halfway in, it is wholly the lead-in.
  for (let i = n / 2; i < n; i++) assert.equal(held.pcm[right - n + i], left - n + i);
});

test('a score too short to hold its loop is refused', () => {
  assert.throws(() => blendLoop(score(A_START + 70)), /Incomplete title score/);
});

test('the review names each frame by its chapter and time', () => {
  assert.deepEqual(frameAt(0), { section: 'Vestige Studios', stamp: '00:00.00' });
  assert.deepEqual(frameAt(1724), { section: 'Stargrim', stamp: '01:08.96' });
  assert.deepEqual(frameAt(2279), { section: 'Stargrim', stamp: '01:31.16' });
  assert.equal(frameAt(419).section, 'Mars');
});

test('a short title decode is reread and the recovered track gets the same end blend', async () => {
  let reads = 0;
  const audio = {
    decodeAudioData: (bytes: ArrayBuffer) => Promise.resolve(score(bytes.byteLength) as unknown as AudioBuffer),
  };
  const result = await openingScore(audio, (name) => {
    assert.equal(name, 'opening/score');
    return Promise.resolve(new ArrayBuffer(++reads === 1 ? 112 : A_END));
  });
  const expected = score(A_END);
  blendLoop(expected);
  assert.equal(reads, 2);
  assert.deepEqual(result.getChannelData(0), expected.pcm);
});

test('a lost title download retries only once before the game can continue without the film', async () => {
  let reads = 0;
  const audio = { decodeAudioData: () => Promise.reject(Error('unexpected decode')) };
  await assert.rejects(
    openingScore(audio, () => {
      reads++;
      return Promise.reject(Error('missing title'));
    }),
    /missing title/,
  );
  assert.equal(reads, 2);
});
