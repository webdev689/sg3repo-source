import assert from 'node:assert/strict';
import { test } from 'node:test';
import { studio } from './scoreForTests.ts';
import { UtilitySound } from './utilitySound.ts';

test('the tool starts once, runs in a loop until it stops, and its stop fades in', async () => {
  const { audio, load, voices, files, context } = studio();
  const dry = audio.createGain();
  const sound = new UtilitySound(audio, { dry }, load);
  await Promise.all([sound.prepare('repairTool'), sound.trigger('start'), sound.trigger('start')]);
  assert.deepEqual(files, ['freesound/utility.start', 'freesound/utility.stop']);
  context.currentTime += 0.35;
  await sound.trigger('stop');
  await sound.trigger('stop');
  assert.deepEqual(
    voices.map(({ buffer, loop }) => [buffer!.file, loop]),
    [
      ['freesound/utility.start', true],
      ['freesound/utility.stop', false],
    ],
  );
  const [run, stop] = voices;
  assert.equal(run!.next!.next, dry);
  assert.deepEqual(run!.next!.gain.ramps.at(-1), [0, context.currentTime + 0.016]);
  assert.ok(run!.stopTime);
  assert.equal(stop!.next!.gain.ramps[0]![1], stop!.startTime! + 0.015);
});

test('a cancelled decode cannot start the tool, a late one still joins, and a scene change cuts the loop', async () => {
  const { audio, context, load, voices } = studio();
  const sound = new UtilitySound(audio, { dry: audio.createGain() }, load);
  const cold = sound.trigger('start');
  sound.stop();
  await cold;
  assert.equal(voices.length, 0);
  const joined = sound.trigger('start');
  context.currentTime += 1.2;
  await joined;
  assert.equal(voices.length, 1);
  assert.equal(voices[0]!.loop, true);
  sound.stop();
  assert.ok(voices[0]!.stopTime);
});

test('the crate waits for each event, drops stale sounds and only reloads missing takes', async () => {
  const { audio, context, load, voices, files } = studio();
  let down = true;
  const sound = new UtilitySound(audio, { dry: audio.createGain() }, (name) =>
    down && name === 'mission/utility/supply' ? Promise.reject(Error('offline')) : load(name),
  );
  await assert.rejects(sound.prepare('ammoCrate'), /offline/);
  down = false;
  await sound.prepare('ammoCrate');
  const late = sound.trigger('unclip');
  context.currentTime += 1;
  await late;
  assert.equal(voices.length, 0);
  await sound.trigger('unclip');
  assert.equal(voices.length, 1);
  context.currentTime += 0.5;
  await sound.trigger('supply');
  context.currentTime += 0.68;
  await sound.trigger('ready');
  assert.equal(files.length, 3);
  assert.deepEqual(
    voices.map((voice) => voice.buffer!.file),
    ['mission/utility/unclip', 'mission/utility/supply', 'mission/utility/ready'],
  );
  assert.ok(voices.every((voice) => !voice.loop));
});
