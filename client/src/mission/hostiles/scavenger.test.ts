import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scavenged } from './scavenger.ts';

test('the straggler wears faded canvas on the same silhouette, including the fall', () => {
  const ink = Uint32Array.of(0, 0xff1515aa, 0x90abcdee, 0xff858585);
  scavenged(ink);
  assert.equal(ink[0], 0);
  assert.equal(ink[1], 0xff1515aa);
  assert.equal(ink[2]! >>> 24, 0x90);
  assert.notEqual(ink[2], 0x90abcdee);
  assert.ok((ink[3]! & 255) > ((ink[3]! >>> 16) & 255));
});
