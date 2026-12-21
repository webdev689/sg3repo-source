import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { Score } from './score.ts';
import { manifest, mix, studio } from './scoreForTests.ts';

test('each location gets its original stereo loop, independent of musical phrases and combat', async () => {
  const { audio, load, voices, files, context } = studio();
  const score = new Score(load);
  score.unlock(audio);
  const locations = [
    ['survey', 'flats'],
    ['wreck', 'gallery'],
    ['identity', 'gallery'],
    ['triage', 'gallery'],
    ['ossuary', 'vault'],
    ['hunt', 'vault'],
    ['arrival', 'bridge'],
  ] as const;
  for (const [cue, place] of locations) {
    score.cue(cue);
    await score.ready();
    assert.equal(score.state().error, '');
    assert.equal(score.state().location, place);
    const key = `studio/orbit.room.${place}` as const;
    assert.equal(ART[key][0], key + '.ogg');
    const bed = voices.find((voice) => voice.buffer?.file === key);
    assert.ok(bed?.loop);
    assert.equal(bed.stopTime, undefined);
    assert.equal(bed.next!.gain.value, 0.47 * 0.5957);
    assert.equal(bed.next!.next?.type, 'lowpass');
    assert.equal(bed.next!.next, voices.find((voice) => voice.buffer?.file === 'studio/orbit.room.flats')?.next?.next);
    assert.equal(files.filter((file) => file === key).length, 1);
    context.currentTime += 3;
  }
  assert.equal(voices.filter((voice) => voice.buffer?.file.startsWith('studio/orbit.room.')).length, 4);
  assert.ok(!files.some((name) => ['audio-v3/cave', 'audio-v3/wind', 'audio-v3/rumble'].includes(name)));
});

test('a completed phrase leaves the room audible through pause and retry, with a fresh bar after combat', async () => {
  const { audio, load, context, voices } = studio();
  let online = false;
  const score = new Score((file) =>
    !online && file === 'studio/orbit.room.flats' ? Promise.reject(Error('offline')) : load(file),
  );
  score.cue('sky');
  score.unlock(audio);
  await score.ready();
  const first = voices[0]!;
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
  score.cue('siege');
  await score.ready();
  assert.equal(score.state().layers, 2);
  context.currentTime += 8;
  score.cue('sky');
  await score.ready();
  const themes = voices.filter((voice) => voice.buffer?.file === 'audio-v3/theme-sky');
  assert.equal(themes.length, 2);
  assert.equal(themes[1]?.offset, 0);
  assert.equal(voices.filter((voice) => voice.buffer?.file === 'studio/orbit.room.flats').length, 1);
});

test('a delayed survey score cannot leave the main theme playing outdoors or follow a skip', async () => {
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
  assert.ok(voices[0]?.stopTime);
  score.cue('wreck');
  finish();
  await score.ready();
  assert.equal(score.state().location, 'gallery');
  assert.ok(!voices.some((voice) => voice.buffer?.file === 'audio-v3/theme-survey'));
});

test('the pump room outlasts both music layers, even if a late room repair precedes combat', async () => {
  const { audio, load, voices, context } = studio();
  let online = false;
  const routes = { ...mix.routes, 'orbit.score.hunt.1': { slot: 'drums' } };
  const score = new Score((name) => {
    if (name === 'audio-v3/index') return Promise.resolve(manifest({ ...mix, routes }));
    if (!online && name === 'studio/orbit.room.vault') return Promise.reject(Error('offline'));
    return load(name);
  });
  score.cue('pumps');
  score.unlock(audio);
  await score.ready();
  const stems = voices.filter((voice) => ['audio-v3/battle', 'audio-v3/drill'].includes(voice.buffer!.file));
  assert.equal(stems.length, 2);
  const end = stems[0]!.startTime! + 38.4;
  for (const stem of stems) assert.deepEqual(stem.next!.gain.ramps.at(-1), [0, end]);
  online = true;
  context.currentTime = end + 3;
  score.unlock(audio);
  await score.ready();
  assert.equal(score.state().error, '');
  assert.equal(voices.at(-1)?.buffer?.file, 'studio/orbit.room.vault');
  for (const stem of stems) assert.deepEqual(stem.next!.gain.ramps.at(-1), [0, end]);
  const count = voices.length;
  context.currentTime += 5;
  score.cue('hunt');
  await score.ready();
  assert.equal(voices.length, count);
  for (const stem of stems) {
    assert.equal(stem.stopTime, undefined);
    assert.ok(stem.next!.gain.ramps.at(-1)![0] > 0);
  }
});
