import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';

test("the flight over Raum plays the owner's open air through the filter, and every other room its v3 take", async () => {
  const { audio, load, voices, context } = studio();
  const score = new Score(load);
  score.unlock(audio);
  const locations = [
    ['survey', 'flats', 'freesound/survey.room'],
    ['wreck', 'gallery', 'audio-v3/cave'],
    ['bulwark', 'vault', 'audio-v3/rumble'],
    ['sky', 'flats', 'audio-v3/wind'],
    ['elegy', 'bridge', 'freesound/hum'],
  ] as const;
  for (const [cue, place, file] of locations) {
    score.cue(cue);
    await score.ready();
    assert.equal(score.state().error, '');
    assert.equal(score.state().location, place);
    const bed = voices.find((voice) => voice.buffer?.file === file);
    assert.ok(bed?.loop);
    assert.equal(bed.next!.next?.type, file === 'freesound/survey.room' ? 'lowpass' : undefined);
    context.currentTime += 3;
  }
  assert.ok(!voices.some((voice) => voice.buffer?.file.startsWith('studio/orbit.room.')));
});

test("the flight over Raum's music goes round, and its room holds through pause and a retry", async () => {
  const { audio, load, context, voices } = studio();
  let online = false;
  const score = new Score((file) =>
    !online && file === 'freesound/survey.room' ? Promise.reject(Error('offline')) : load(file),
  );
  score.cue('survey');
  score.unlock(audio);
  await score.ready();
  const first = voices[0]!;
  assert.equal(first.buffer?.file, 'album/survey');
  assert.equal(first.loop, true);
  assert.equal(first.offset, 0);
  context.currentTime += 21;
  assert.equal(score.state().layers, 1);
  assert.equal(voices[1]?.buffer?.file, 'audio-v3/wind');
  assert.equal(voices[1]?.next?.next?.type, undefined);
  assert.equal(voices[1]?.stopTime, undefined);
  online = true;
  score.pause(true);
  score.pause(false);
  await score.ready();
  assert.equal(score.state().error, '');
  assert.equal(score.state().layers, 1);
  assert.equal(first.stopTime, undefined);
  assert.equal(voices.at(-1)?.buffer?.file, 'freesound/survey.room');
  assert.equal(voices.at(-1)?.next?.next?.next, voices[1]?.next?.next);
  score.cue('sky');
  await score.ready();
  const sky = voices.find((voice) => voice.buffer?.file === 'album/sky');
  assert.equal(sky?.loop, true);
  assert.equal(sky.stopTime, undefined);
});

test('a delayed survey score cannot follow a skip', async ({ mock }) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
  const { audio, load, context, voices } = studio();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const score = new Score((name) => (name === 'album/survey' ? pending.then(() => load(name)) : load(name)));
  score.cue('title');
  score.unlock(audio);
  await score.ready();
  context.currentTime += 2;
  score.cue('survey');
  await settle();
  assert.notEqual(score.state().location, 'flats', 'the room waits a moment for its music');
  mock.timers.tick(45);
  await settle();
  assert.equal(score.state().location, 'flats');
  score.cue('wreck');
  finish();
  await score.ready();
  await settle();
  assert.equal(score.state().location, 'gallery');
  assert.ok(!voices.some((voice) => voice.buffer?.file === 'album/survey'));
});
