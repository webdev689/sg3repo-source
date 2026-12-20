import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RescueSound } from '../platform/messages.ts';
import { printRescue, rescueRate } from './rescueFoley.ts';
import { RescueMix } from './rescueMix.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { wire } from './scoreMixer.ts';

function room() {
  const setup = studio();
  Object.assign(setup.context, {
    createBuffer(_channels: number, length: number, rate: number) {
      const wave = new Float32Array(length);
      return { duration: length / rate, getChannelData: () => wave };
    },
  });
  return setup;
}

function cue(phase: RescueSound['phase'], age = 0): RescueSound {
  return { phase, age, wire: { gain: 0.58, pan: 0.4 }, body: { gain: 1, pan: -0.1 } };
}

test('one cable loop survives the hoist, then is cut before the explosion and room duck', () => {
  const { audio, context, voices } = room();
  const buses = wire(audio, 1, 1);
  const mix = new RescueMix(audio, buses);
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

test('a released hold fades immediately, a retry starts cleanly and the wreck keeps playing through loss', () => {
  const { audio, context, voices } = room();
  const buses = wire(audio, 1, 1);
  const mix = new RescueMix(audio, buses);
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
  const blast = printRescue('blast');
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
  for (const name of ['wire', 'aid'] as const) {
    const wave = printRescue(name);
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
