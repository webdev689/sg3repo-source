import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';

test("the flight over Raum plays the studio's outdoor loop through the filter, and every other room its v3 take", async () => {
  const { audio, load, voices, context } = studio();
  const score = new Score(load);
  score.unlock(audio);
  const locations = [
    ['survey', 'flats', 'studio/orbit.room.flats'],
    ['wreck', 'gallery', 'audio-v3/cave'],
    ['hunt', 'vault', 'audio-v3/rumble'],
    ['sky', 'flats', 'audio-v3/wind'],
    ['arrival', 'bridge', 'freesound/hum'],
  ] as const;
  for (const [cue, place, file] of locations) {
    score.cue(cue);
    await score.ready();
    assert.equal(score.state().error, '');
    assert.equal(score.state().location, place);
    const bed = voices.find((voice) => voice.buffer?.file === file);
    assert.ok(bed?.loop);
    assert.equal(bed.next!.next?.type, file.startsWith('studio/') ? 'lowpass' : undefined);
    context.currentTime += 3;
  }
  assert.equal(ART['studio/orbit.room.flats'][0], 'studio/orbit.room.flats.ogg');
  assert.equal(voices.filter((voice) => voice.buffer?.file.startsWith('studio/orbit.room.')).length, 1);
});

test("only the flight over Raum's phrase plays once, and its room holds through pause and a retry", async () => {
  const { audio, load, context, voices } = studio();
  let online = false;
  const score = new Score((file) =>
    !online && file === 'studio/orbit.room.flats' ? Promise.reject(Error('offline')) : load(file),
  );
  score.cue('survey');
  score.unlock(audio);
  await score.ready();
  const first = voices[0]!;
  assert.equal(first.buffer?.file, 'audio-v3/theme-survey');
  assert.equal(first.loop, false);
  assert.equal(first.offset, 0);
  assert.deepEqual(first.next!.gain.ramps.at(-1), [0, first.startTime! + 19.2]);
  context.currentTime += 21;
  first.onended!();
  assert.equal(score.state().layers, 0);
  assert.equal(voices[1]?.buffer?.file, 'audio-v3/wind');
  assert.equal(voices[1]?.next?.next?.type, undefined);
  assert.equal(voices[1]?.stopTime, undefined);
  online = true;
  score.pause(true);
  score.pause(false);
  await score.ready();
  assert.equal(score.state().error, '');
  assert.equal(score.state().layers, 0);
  assert.equal(voices.at(-1)?.buffer?.file, 'studio/orbit.room.flats');
  assert.equal(voices.at(-1)?.next?.next?.next, voices[1]?.next?.next);
  score.cue('sky');
  await score.ready();
  const sky = voices.find((voice) => voice.buffer?.file === 'audio-v3/theme-sky');
  assert.equal(sky?.loop, true);
  assert.equal(sky.stopTime, undefined);
});

test('a delayed survey score cannot follow a skip', async () => {
  const { audio, load, context, voices } = studio();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const score = new Score((name) => (name === 'audio-v3/theme-survey' ? pending.then(() => load(name)) : load(name)));
  score.cue('title');
  score.unlock(audio);
  await score.ready();
  context.currentTime += 2;
  score.cue('survey');
  await new Promise((resolve) => setTimeout(resolve, 85));
  assert.equal(score.state().location, 'flats');
  score.cue('wreck');
  finish();
  await score.ready();
  assert.equal(score.state().location, 'gallery');
  assert.ok(!voices.some((voice) => voice.buffer?.file === 'audio-v3/theme-survey'));
});
