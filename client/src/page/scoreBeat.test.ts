import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { BEAT } from './scoreTables.ts';

test("the Bulwark's theme comes in on a beat of the wreck's, and its death's music on a beat of the theme", async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  const play = async (name: string) => {
    context.currentTime += 3.17;
    const before = voices.length;
    score.cue(name);
    await score.ready();
    // The music is the cue's first voice from the top of its loop; the room's is the vault's, already playing.
    return voices.slice(before).find((voice) => voice.loop && voice.offset === 0)!.startTime!;
  };
  const beats = [await play('signal'), await play('bulwark'), await play('release')];
  for (const [index, start] of beats.slice(1).entries()) {
    const passed = (start - beats[index]!) / BEAT;
    assert.ok(Math.abs(passed - Math.round(passed)) < 1e-6, `${passed} beats after the music before it`);
  }
  assert.ok(beats[2]! - context.currentTime <= BEAT + 0.012, 'never waits longer than a beat');
});
