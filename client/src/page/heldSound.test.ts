import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HeldSound } from '../platform/strikeSounds.ts';
import { seamless } from './heldSound.ts';
import { Score } from './score.ts';
import { studio, testBuffer } from './scoreForTests.ts';

const ring = (fields: Partial<HeldSound> = {}): HeldSound => ({
  ...{ id: 'ring', voice: 'ring.hold', gain: 1, pan: 0, rate: 1 },
  ...fields,
});

test('a loop runs into its own start without a step', () => {
  const pcm = testBuffer(1, 48_000, 48_000) as unknown as AudioBuffer;
  const data = pcm.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = i / data.length;
  const audio = { createBuffer: testBuffer } as unknown as BaseAudioContext;
  const loop = seamless(audio, pcm);
  const out = loop.getChannelData(0);
  assert.ok(loop.length < pcm.length);
  assert.ok(Math.abs(out[0]! - out[out.length - 1]!) < 0.001, 'the end meets the start');
  assert.equal(seamless(audio, pcm), loop, 'made once');
});

test('a held sound starts once, follows what it is told, and ends when it is left out', async () => {
  const { audio, voices, load } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.cue('siege');
  await score.ready();
  const before = voices.length;
  score.held([ring()]);
  score.held([ring({ gain: 0.5, pan: 0.4, rate: 1.2 })]);
  assert.equal(voices.length, before + 1);
  const voice = voices.at(-1)!;
  assert.equal(voice.loop, true);
  assert.equal(voice.next?.pan.targets.at(-1)?.[0], 0.4);
  score.pause(true);
  score.held([]);
  assert.equal(voice.stopTime, undefined, 'a pause holds it');
  score.pause(false);
  score.held([]);
  assert.ok(voice.stopTime);
  score.held([ring()]);
  assert.equal(voices.length, before + 2);
});
