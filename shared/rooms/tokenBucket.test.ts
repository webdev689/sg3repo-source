import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MESSAGES_A_SECOND, MESSAGES_BURST, TokenBucket } from './tokenBucket.ts';

test('a page sending one input a tick is never held back', () => {
  const bucket = new TokenBucket(0);
  for (let tick = 1; tick <= 60 * 60; tick++) assert.ok(bucket.take((tick * 1000) / 60), `tick ${tick}`);
});

test("a burst across a second's edge is cut off once the bucket is spent", () => {
  const bucket = new TokenBucket(0);
  let taken = 0;
  for (const now of [999, 1000]) for (let sent = 0; sent < 240; sent++) if (bucket.take(now)) taken += 1;
  assert.equal(taken, MESSAGES_BURST, 'a fixed window of 240 a second would let 480 through');
});

test('no second takes more than the bucket holds and earns in it', () => {
  const bucket = new TokenBucket(0);
  const taken: number[] = [];
  for (let now = 0; now < 5000; now += 0.5) if (bucket.take(now)) taken.push(now);
  for (const start of taken) {
    const within = taken.filter((when) => when >= start && when < start + 1000).length;
    assert.ok(within <= MESSAGES_BURST + MESSAGES_A_SECOND, `${within} from ${start}`);
  }
});

test('a bunch the network held up for two seconds is taken whole', () => {
  const bucket = new TokenBucket(0);
  for (let sent = 0; sent < 120; sent++) assert.ok(bucket.take(2000), `message ${sent}`);
});
