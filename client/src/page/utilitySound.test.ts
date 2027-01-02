import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sfxFixture } from './sfxFixture.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { UtilitySound, utilityTake } from './utilitySound.ts';

test('the tool starts once, runs in a loop until it stops, and its stop fades in', async () => {
  const { audio, load, voices, files, context } = studio();
  const dry = audio.createGain();
  const sound = new UtilitySound(audio, { dry }, load);
  await Promise.all([sound.prepare('repairTool'), sound.trigger('start'), sound.trigger('start')]);
  assert.deepEqual(files, ['sfx-01/bank', 'freesound/utility.start', 'freesound/utility.stop']);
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
  assert.equal(files.filter((file) => file === 'sfx-01/bank').length, 1);
  assert.equal(files.length, 4);
  assert.deepEqual(
    voices.map((voice) => voice.buffer!.file),
    ['mission/utility/unclip', 'mission/utility/supply', 'mission/utility/ready'],
  );
  assert.ok(voices.every((voice) => !voice.loop));
});

test('the score routes carry and confirmed supply sounds to the approved utility bank', () => {
  for (const take of ['unclip', 'supply', 'ready', 'start', 'stop']) assert.equal(utilityTake('utility.' + take), take);
  assert.equal(utilityTake('supply'), undefined);
  assert.equal(utilityTake('utility.unknown'), undefined);
});

test('mission cuts and pauses silence both loaded and delayed utility cues, even on an immediate retry', async () => {
  const { audio, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  const settle = () => new Promise<void>((done) => setImmediate(done));
  const played = (name: string) => voices.filter((voice) => voice.buffer?.file === name);
  score.fx('utility.unclip');
  score.pause(true);
  await settle();
  assert.equal(played('mission/utility/unclip').length, 0);
  score.pause(false);
  score.fx('utility.unclip');
  await settle();
  assert.equal(played('mission/utility/unclip').length, 1);
  score.fx('utility.ready');
  score.fx('planet.cut');
  await settle();
  assert.ok(played('mission/utility/unclip')[0]?.stopTime);
  assert.equal(played('mission/utility/ready').length, 0);
  score.fx('utility.start');
  await settle();
  score.fx('utility.stop');
  score.fx('utility.start');
  await settle();
  score.fx('utility.stop');
  await settle();
  const motors = played('freesound/utility.start');
  assert.equal(motors.length, 2);
  assert.ok(motors.every((motor) => motor.stopTime));
});

test('the selected tool loop, release and crate cues share one bank and one decode per cue', async () => {
  const { audio, voices, context, labels, decoded } = studio();
  const cues = ['start', 'stop', 'unclip', 'supply', 'ready'] as const;
  labels[42] = 'selected';
  const asked: string[] = [];
  const sound = new UtilitySound(audio, { dry: audio.createGain() }, (file) => {
    asked.push(file);
    return Promise.resolve(sfxFixture(...cues.map((name) => 'utility.' + name)));
  });
  await Promise.all([sound.prepare('repairTool'), sound.prepare('ammoCrate'), sound.trigger('start')]);
  for (const name of ['stop', 'unclip', 'supply', 'ready'] as const) {
    context.currentTime += 0.37;
    await sound.trigger(name);
  }
  assert.deepEqual(asked, ['sfx-01/bank']);
  assert.deepEqual(
    decoded,
    cues.map(() => 'selected'),
  );
  assert.deepEqual(
    voices.map(({ buffer, loop }) => [buffer?.file, loop]),
    cues.map((name) => ['selected', name === 'start']),
  );
  assert.ok(voices[0]!.stopTime);
});
