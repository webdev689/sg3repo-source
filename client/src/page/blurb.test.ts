import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blurbPlan, voiceOf } from '../platform/blurbPlan.ts';
import type { BlurbLine } from '../platform/messages.ts';
import { blurbSamples, speechRate } from './blurbVoice.ts';

const call: BlurbLine = {
  speaker: 'Iles',
  text: 'Venn, Search Four. All four on the ground.',
  channel: 'radio',
  duration: 3.7,
};
function power(samples: Float32Array) {
  let sum = 0;
  for (const value of samples) sum += value * value;
  return Math.sqrt(sum / samples.length);
}

test('a voice follows its speaker between locations and no other line advances its noise', () => {
  assert.equal(speechRate, 48_000);
  const members = ['Iles', 'Reyes', 'Venn', 'You', 'Okafor', 'Kit Alam', 'Teo Ames', 'Ada Pell'];
  const reference = blurbSamples(call);
  assert.equal(new Set(members.map((name) => voiceOf(name).pitchHz)).size, members.length);
  for (const name of members) {
    const line = { ...call, speaker: name };
    const samples = blurbSamples(line);
    for (const { begin, length } of blurbPlan(line).grains) {
      const syllable = samples.subarray(Math.ceil(begin * speechRate), Math.floor((begin + length) * speechRate));
      assert.ok(power(syllable) > 0.001, 'each mouth gesture has a vocal burst');
    }
    assert.equal(samples.length, Math.round(speechRate * line.duration));
    assert.ok(samples.every((sample) => Number.isFinite(sample) && Math.abs(sample) <= 0.76));
    assert.ok(power(samples) > 0.055 && power(samples) < 0.095);
    if (name !== call.speaker) assert.notDeepEqual(samples, reference);
  }
  assert.deepEqual(blurbSamples(call), reference);
});

test('a radio, a recording and a person in the room share one rhythm and differ in tone', () => {
  const copy: BlurbLine = { ...call, channel: 'recording' };
  const near: BlurbLine = { ...call, channel: 'near' };
  assert.deepEqual(blurbPlan(copy).grains, blurbPlan(call).grains);
  assert.deepEqual(blurbPlan(near).grains, blurbPlan(call).grains);
  assert.notDeepEqual(blurbSamples(copy), blurbSamples(call));
  assert.notDeepEqual(blurbSamples(near), blurbSamples(call));
  assert.notDeepEqual(blurbSamples(near), blurbSamples(copy));
});

test('punctuation leaves a breath and an empty caption is silent', () => {
  const original = { ...call, text: 'West. East?' };
  const grains = blurbPlan(original).grains;
  const opening = grains[0]!;
  const answer = grains[1]!;
  assert.ok(answer.begin - opening.begin - opening.length > 0.25);
  assert.equal(answer.end, '?');
  assert.ok(
    blurbSamples(original)
      .subarray(Math.ceil((opening.begin + opening.length) * speechRate), Math.floor(answer.begin * speechRate))
      .every((value) => value === 0),
  );
  for (const text of ['', '  ', '…']) {
    assert.ok(blurbSamples({ ...call, text }).every((value) => value === 0));
  }
  assert.equal(blurbSamples({ ...call, duration: NaN }).length, 0);
  assert.equal(blurbSamples({ ...call, duration: 600 }).length, 12 * speechRate);
});

test('a sealed mouth and a held pose produce exact silence while both open syllables sound', () => {
  const clip = blurbSamples({
    ...call,
    speaker: 'Venn',
    channel: 'near',
    duration: 1.5,
    beats: [
      [0, 0.6, '1200'],
      [1, 1.5, '0340'],
    ],
  });
  const segment = (begin: number, end: number) => power(clip.subarray(begin * speechRate, end * speechRate));
  assert.ok(segment(0, 0.3) > 0.03);
  assert.equal(segment(0.3, 1.125), 0);
  assert.ok(segment(1.125, 1.375) > 0.03);
  assert.equal(segment(1.375, 1.5), 0);
});
