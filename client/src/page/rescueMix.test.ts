import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RescueSound } from '../platform/soundSaid.ts';
import { CLIPS, type Clips, printRescue, rescueRate } from './rescueFoley.ts';
import { RescueMix, rescueClips } from './rescueMix.ts';
import { AudioBank } from './audioBank.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { wire } from './scoreMixer.ts';

function room() {
  const setup = studio();
  Object.assign(setup.context, {
    createBuffer(_channels: number, length: number, rate: number) {
      const wave = new Float32Array(length);
      return { duration: length / rate, sampleRate: rate, getChannelData: () => wave };
    },
  });
  return setup;
}

/** Each recording as one steady second, loud enough that a print without it would show. */
const clips = Object.fromEntries(
  Object.entries(CLIPS).map(([id, gain]) => [id, { wave: new Float32Array(48_000).fill(0.3 / gain), rate: 48_000 }]),
) as Clips;

function cue(phase: RescueSound['phase'], age = 0): RescueSound {
  return { phase, age, wire: { gain: 0.58, pan: 0.4 }, body: { gain: 1, pan: -0.1 } };
}

test('one cable loop survives the hoist, then is cut before the explosion and room duck', async () => {
  const { audio, context, voices } = room();
  const buses = wire(audio, 1, 1);
  const mix = new RescueMix(audio, buses, Promise.resolve(clips));
  mix.follow(cue('find'));
  assert.equal(voices.length, 0, 'nothing sounds before its recordings are in');
  await Promise.resolve();
  mix.follow(cue('find'));
  const [cable, breath] = voices;
  assert.ok(cable?.loop && breath?.loop);
  mix.follow(cue('lift'));
  context.currentTime = 3.1;
  mix.follow(cue('carry'));
  assert.ok(breath.stopTime);
  assert.equal(cable.stopTime, undefined);
  assert.equal(voices.length, 4);
  context.currentTime = 7;
  mix.follow(cue('blast', 0.2));
  assert.ok(cable.stopTime && cable.stopTime < 7.32);
  assert.equal(voices.length, 6);
  assert.ok(Math.abs(voices.at(-1)!.offset! - 0.2) < 0.00001);
  const roomGain = buses.environment.gain as unknown as { targets: number[][] };
  assert.deepEqual(roomGain.targets.at(-2), [0.045, 7.32]);
  context.currentTime = 8.5;
  mix.follow(cue('blast', 1.7));
  assert.equal(voices.length, 6);
  mix.follow(cue('loss'));
  assert.equal(roomGain.targets.at(-1)?.[0], 1);
  mix.follow(null);
  assert.ok(voices.every((voice) => voice.stopTime));
  assert.equal(roomGain.targets.at(-1)?.[0], 1);
});

test('a released hold fades immediately, a retry starts cleanly and the wreck keeps playing through loss', async () => {
  const { audio, context, voices } = room();
  const buses = wire(audio, 1, 1);
  const mix = new RescueMix(audio, buses, Promise.resolve(clips));
  await Promise.resolve();
  mix.follow(cue('aid'));
  const debris = voices[0]!;
  assert.ok(debris.loop);
  context.currentTime = 1;
  mix.follow(cue('revive'));
  const contact = voices[1]!;
  assert.equal(contact.loop, false);
  context.currentTime = 1.18;
  mix.follow(cue('aid'));
  assert.ok(contact.stopTime && contact.stopTime < 1.23);
  assert.equal(debris.stopTime, undefined);
  context.currentTime = 1.5;
  mix.follow(cue('revive'));
  const retry = voices[2]!;
  assert.equal(retry.offset, 0);
  assert.equal(retry.buffer, contact.buffer);
  context.currentTime = 4.5;
  mix.follow(cue('loss'));
  assert.ok(retry.stopTime);
  assert.equal(debris.stopTime, undefined);
  assert.equal(voices.length, 3);
  assert.deepEqual((buses.environment.gain as unknown as { targets: number[][] }).targets, []);
  mix.follow(null);
  assert.ok(debris.stopTime);
});

test('pause holds the interaction sound, leaving the mission stops both layers', async () => {
  const { audio, context, load, voices } = room();
  const score = new Score(load);
  score.unlock(audio);
  score.rescue(cue('revive', 1.25));
  await new Promise((done) => setTimeout(done, 0));
  score.rescue(cue('revive', 1.25));
  const contact = voices[1]!;
  assert.equal(contact.offset, 1.25);
  score.pause(true);
  score.rescue(cue('aid'));
  assert.equal(contact.stopTime, undefined);
  score.pause(false);
  score.volume(0);
  context.currentTime += 0.5;
  score.rescue(cue('revive', 1.75));
  assert.equal(voices.length, 2);
  score.cue('title');
  assert.ok(voices.every((voice) => voice.stopTime));
  await score.ready();
  assert.equal(score.state().volume, 0);
});

function energy(samples: Float32Array, start: number, end: number) {
  const part = samples.subarray(Math.round(start * rescueRate), Math.round(end * rescueRate));
  return Math.sqrt(part.reduce((sum, sample) => sum + sample * sample, 0) / part.length);
}

test('the breach lands on the blast frame and the hold is a quiet three-second contact', () => {
  const blast = printRescue('blast', { 'rescue.blast': { wave: new Float32Array(9600).fill(0.4), rate: 48_000 } });
  assert.ok(energy(blast, 0.52, 0.61) > 4 * energy(blast, 0.41, 0.52));
  assert.ok(energy(blast, 1.7, 2.1) < 0.04);
  const revive = printRescue('revive');
  assert.equal(revive.length, 3 * rescueRate);
  const start = energy(revive, 0, 0.25);
  assert.ok(start > 0.006 && start < 0.025);
  assert.ok(energy(revive, 0.6, 3) < start / 2);
  assert.ok(Math.abs(revive.at(-1)!) < 0.001);
  assert.deepEqual(printRescue('revive'), revive);
});

test('the wire and aid beds neither dip nor swell where their loops begin again', () => {
  const window = rescueRate / 20;
  const hum = { wave: new Float32Array(8 * 48_000).fill(0.05), rate: 48_000 };
  for (const name of ['wire', 'aid'] as const) {
    const wave = printRescue(name, { 'rescue.cable': hum });
    const rms = (start: number) => {
      let sum = 0;
      for (let i = 0; i < window; i++) sum += wave[(start + i + wave.length) % wave.length]! ** 2;
      return Math.sqrt(sum / window);
    };
    const all = Array.from({ length: Math.floor(wave.length / window) }, (_unused, i) => rms(i * window)).sort(
      (a, b) => a - b,
    );
    const median = all[all.length >> 1]!;
    for (const start of [-window, 0]) assert.ok(rms(start) > 0.75 * median, `${name} at its seam`);
  }
});

test('a recording is laid at its contact, at its own rate, and one that never loads leaves only its own gap', async () => {
  const lone = printRescue('lift', { 'body.buckle': clips['body.buckle']! });
  const bare = printRescue('lift');
  const added = lone.map((value, index) => value - bare[index]!);
  assert.equal(
    added.findIndex((value) => value !== 0),
    Math.round(0.52 * rescueRate),
  );
  assert.ok(Math.abs(added[Math.round(0.6 * rescueRate)]! - 0.3 * 0.6) < 1e-4);
  const { audio, load } = room();
  const found = await rescueClips(
    audio,
    (name) => (name === 'freesound/rescue.arc' ? Promise.reject(Error('offline')) : load(name)),
    { approved: () => Promise.resolve(undefined) },
  );
  assert.deepEqual(Object.keys(found).sort(), [
    'body.buckle',
    'body.knee',
    'dialogue.breath',
    'rescue.blast',
    'rescue.cable',
    'rescue.debris',
  ]);
});

test('the six approved bay contacts load from the bank while the original breath stays separate', async () => {
  const { audio, load, files } = room();
  const requests: string[] = [];
  const buffer = audio.createBuffer(1, 48_000, 48_000);
  buffer.getChannelData(0).fill(0.05);
  const approved = await rescueClips(audio, load, {
    approved(name) {
      requests.push(name);
      return Promise.resolve({ buffer, rate: 1, gain: 1 });
    },
  });
  assert.deepEqual(requests.sort(), [
    'sfx/body.buckle',
    'sfx/body.knee',
    'sfx/rescue.arc',
    'sfx/rescue.blast',
    'sfx/rescue.cable',
    'sfx/rescue.debris',
  ]);
  assert.deepEqual(files, ['freesound/dialogue.breath']);
  const release = { 'rescue.cable': approved['rescue.cable']! };
  assert.deepEqual(printRescue('wire', release), printRescue('wire'), 'the cable release must never loop');
  const hit = printRescue('blast', release);
  const before = printRescue('blast');
  const cable = hit.map((sample, i) => sample - before[i]!);
  assert.equal(
    cable.findIndex((sample) => sample !== 0),
    Math.round(0.014 * rescueRate),
  );
  assert.ok(energy(cable, 0.5, 0.6) > 0, 'the release is part of the breach');
  assert.equal(energy(cable, 1.1, 3.6), 0);
  const lift = printRescue('lift', approved);
  assert.equal(lift.at(-1), 0, 'the final knee landing decays before the carry takes over');
});

test('a missing cable release alone falls back to the old wire bed and cannot replay it at the breach', async () => {
  const { audio, load, files } = room();
  const buffer = audio.createBuffer(1, 48_000, 48_000);
  const found = await rescueClips(audio, load, {
    approved(name) {
      if (name === 'sfx/rescue.cable') return Promise.resolve(undefined);
      return Promise.resolve({ buffer, rate: 1, gain: 1 });
    },
  });
  assert.deepEqual(files.sort(), ['freesound/dialogue.breath', 'freesound/rescue.cable']);
  const fallback = { 'rescue.cable': found['rescue.cable']! };
  assert.ok(energy(printRescue('wire', fallback), 0, 0.02) > 0);
  assert.deepEqual(printRescue('blast', fallback), printRescue('blast'));
});

test('the rescue has its old recordings while the approved ones still download', async () => {
  const { audio, load } = room();
  const pending: typeof load = (name) => (name === 'sfx-01/bank' ? new Promise(() => undefined) : load(name));
  const found = await Promise.race([
    rescueClips(audio, pending, new AudioBank(audio, pending)),
    new Promise<Clips>((resolve) => setTimeout(resolve, 100, {})),
  ]);
  assert.deepEqual(Object.keys(found).sort(), Object.keys(CLIPS).sort());
  assert.ok(Object.values(found).every((clip) => !clip.approved));
});
