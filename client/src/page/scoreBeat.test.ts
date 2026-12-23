import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MUSIC } from '../platform/soundSheet.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { BEAT } from './scoreTables.ts';

test("the vessel's own theme plays aboard, and each music after a fight or a flight starts on a beat", async () => {
  const { audio, context, load, voices, files } = studio();
  const score = new Score(load);
  score.unlock(audio);
  let last: number | undefined;
  let beat = BEAT;
  for (const name of ['title', 'arrival', 'vessel', 'title', 'sky', 'arrival']) {
    context.currentTime += 5.03;
    const before = voices.length;
    score.cue(name);
    await score.ready();
    const start = voices.slice(before).find((voice) => voice.loop && voice.offset === 0)!.startTime!;
    if (last !== undefined) {
      const passed = (start - last) / beat;
      assert.ok(Math.abs(passed - Math.round(passed)) < 1e-6, `${name}, ${passed} beats after the music before it`);
      assert.ok(start - context.currentTime <= beat + 0.012, 'never waits longer than a beat');
    }
    last = start;
    beat = MUSIC[name]?.beat ?? BEAT;
    if (name === 'arrival') assert.ok(files.includes('music/vessel'), 'fetched on the way home');
  }
  assert.equal(score.state().error, '');
});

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
