import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ground, pick, R, rand, reseed } from './kit.ts';

test("the generator is ChatGPT's 32-bit LCG from seed 175841, and reseed starts it over", () => {
  reseed();
  // (1664525·s + 1013904223) mod 2³², over 2³², worked out apart from the code.
  const first = [0.3836743114516139, 0.7193369704764336, 0.6068502585403621, 0.6626648691017181];
  assert.deepEqual([rand(), rand(), rand(), rand()], first);
  reseed();
  assert.equal(rand(), first[0]);
});

test('R spans its range by the next number, and pick indexes by it', () => {
  reseed();
  assert.equal(R(-2, 2), -2 + 4 * 0.3836743114516139);
  reseed();
  assert.equal(pick(ground), ground[2]);
});
