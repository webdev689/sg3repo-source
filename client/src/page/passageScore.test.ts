// Pumps' and Quarantine's phrases: each plays once into its room, and combat takes over.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';

test('each phrase plays once and leaves its room audible through a pause', async () => {
  for (const [cue, phrase, bed] of [
    ['pumps', 'album/signal', 'audio-v3/rumble'],
    ['quarantine', 'album/wreck', 'audio-v3/cave'],
  ] as const) {
    const { audio, load, voices, context, decoded } = studio();
    const score = new Score(load);
    score.cue(cue);
    score.unlock(audio);
    await score.ready();
    assert.equal(score.state().error, '');
    assert.equal(score.state().layers, 1);
    assert.equal(decoded.filter((name) => name === phrase).length, 1);
    const room = voices.find((voice) => voice.buffer?.file === bed);
    const music = voices.find((voice) => !voice.loop);
    assert.ok(room?.loop && music);
    assert.equal(music.offset, 0);
    assert.deepEqual(music.next!.gain.ramps.at(-1), [0, music.startTime! + 19.2]);
    context.currentTime += 21;
    music.onended!();
    score.pause(true);
    score.pause(false);
    score.cue(cue);
    await score.ready();
    assert.equal(score.state().layers, 0);
    assert.equal(voices.length, 2);
    assert.equal(room.stopTime, undefined);
  }
});

test('a late phrase cannot restart over combat after a room change', async () => {
  const { audio, load, voices, context } = studio();
  let release!: () => void;
  const delayed = new Promise<void>((done) => {
    release = done;
  });
  const score = new Score((name) => (name === 'album/wreck' ? delayed.then(() => load(name)) : load(name)));
  score.cue('quarantine');
  score.unlock(audio);
  const outgoing = score.ready();
  context.currentTime += 1;
  score.cue('bulwark');
  await score.ready();
  release();
  await outgoing;
  assert.equal(score.state().current, 'bulwark');
  assert.equal(score.state().error, '');
  assert.equal(voices.length, 2);
  assert.ok(voices.every((voice) => voice.loop));
  assert.ok(voices.some((voice) => voice.buffer?.file === 'album/bulwark'));
});

test('a fight in the wreck interrupts the phrase without changing the room or losing its combat loop', async () => {
  const { audio, load, voices, context, files } = studio();
  const score = new Score(load);
  score.cue('pumps');
  score.unlock(audio);
  await score.ready();
  const first = voices.find((voice) => !voice.loop)!;
  const room = voices.find((voice) => voice.loop)!;
  context.currentTime += 3;
  score.cue('hunt');
  await score.ready();
  const battle = voices.at(-1)!;
  assert.equal(battle.buffer?.file, 'album/hunt');
  assert.ok(first.stopTime && battle.loop);
  first.onended!();
  assert.equal(score.state().layers, 1);
  context.currentTime += 3;
  score.cue('pumps');
  await score.ready();
  assert.ok(battle.stopTime);
  assert.equal(voices.at(-1)?.offset, 0);
  assert.equal(voices.at(-1)?.loop, false);
  assert.equal(files.filter((file) => file === 'album/signal').length, 1);
  context.currentTime += 3;
  score.cue('ossuary');
  await score.ready();
  assert.equal(score.state().layers, 0);
  assert.equal(score.state().location, 'vault');
  assert.equal(room.stopTime, undefined);
  assert.equal(score.state().error, '');
});
