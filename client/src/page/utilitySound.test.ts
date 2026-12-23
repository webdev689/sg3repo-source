import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOUNDS } from '../platform/soundSheet.ts';
import { studio } from './scoreForTests.ts';
import { UtilitySound } from './utilitySound.ts';

test('repair starts once, continues on the exact seam, then releases both voices into the stop take', async () => {
  const { audio, load, voices, files, context } = studio({ 'mission/utility/run': 0.3 });
  const dry = audio.createGain();
  const sound = new UtilitySound(audio, { dry }, load);
  await Promise.all([sound.prepare('repairTool'), sound.trigger('start'), sound.trigger('start')]);
  assert.deepEqual(files, ['mission/utility/start', 'mission/utility/run', 'mission/utility/stop']);
  assert.deepEqual(
    voices.map((voice) => voice.loop),
    [false, true],
  );
  const [start, run] = voices;
  assert.equal(start!.next!.next, dry);
  assert.equal(start!.next!.gain.value, run!.next!.gain.value);
  assert.equal(run!.startTime, start!.startTime! + 1); // The score fixture decodes one second per take.
  context.currentTime += 0.35;
  await sound.trigger('stop');
  await sound.trigger('stop');
  assert.equal(voices.length, 3);
  assert.equal(voices[2]!.buffer!.file, 'mission/utility/stop');
  assert.equal(voices[2]!.next!.gain.ramps[0]![1], voices[2]!.startTime! + 0.015);
  for (const voice of [start!, run!]) {
    assert.deepEqual(voice.next!.gain.ramps.at(-1), [0, context.currentTime + 0.016]);
    assert.ok(voice.stopTime! < run!.startTime);
  }
});

test('a cancelled decode cannot start the drill, a late join skips the start, and a scene change cuts the loop', async () => {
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
  assert.ok(Math.abs(voices[0]!.offset! - 0.198) < 1e-6);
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

test("the owner's pick for the tool runs in a loop until the pick for its stop", async (t) => {
  const was = [SOUNDS['utility.start']!, SOUNDS['utility.stop']!] as const;
  SOUNDS['utility.start'] = { ...was[0], recording: 'drill' };
  SOUNDS['utility.stop'] = { ...was[1], recording: 'drill.stop' };
  t.after(() => {
    [SOUNDS['utility.start'], SOUNDS['utility.stop']] = was;
  });
  const { audio, load, voices } = studio();
  const sound = new UtilitySound(audio, { dry: audio.createGain() }, load);
  await sound.trigger('start');
  await sound.trigger('stop');
  assert.deepEqual(
    voices.map(({ buffer, loop }) => [buffer!.file, loop]),
    [
      ['freesound/drill', true],
      ['freesound/drill.stop', false],
    ],
  );
  assert.ok(voices[0]!.stopTime);
});
