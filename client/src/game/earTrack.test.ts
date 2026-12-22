import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Ear } from '../platform/messages.ts';
import { EarTrack } from './earTrack.ts';

const run = (t: number, x = t) => ({ t, p: { x, z: 0, yaw: 0 } }) as Parameters<EarTrack['follow']>[0];

test("the player's place is told only while an enemy's sound may play, and never into a run made again", () => {
  const sent: Ear[] = [];
  const ear = new EarTrack((said) => sent.push(said));
  ear.follow(run(99));
  assert.equal(sent.length, 0);
  ear.open(run(100));
  ear.follow(run(104));
  ear.follow(run(104));
  assert.deepEqual(
    sent.map(({ x }) => x),
    [100, 104],
  );
  ear.follow(run(1));
  ear.follow(run(105));
  assert.equal(sent.length, 2, 'the clock went back');
  ear.open(run(200));
  ear.follow(run(209));
  assert.equal(sent.length, 3, 'nothing plays that long');
});
