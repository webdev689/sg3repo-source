import assert from 'node:assert/strict';
import { test } from 'node:test';
import { styles } from '../platform/deliveryStyle.ts';
import { blurbPlan } from '../platform/blurbPlan.ts';
import type { BlurbLine, VoiceMood } from '../platform/messages.ts';
import { dialogueVoice } from './delivery.ts';
import { speechRate } from './blurbVoice.ts';
import { timeline } from '../platform/directions.ts';

const line: BlurbLine = {
  speaker: 'Venn',
  text: 'Keep moving. We can make it.',
  duration: 2.7,
  channel: 'near',
  take: 307,
};

function meter(pcm: Float32Array) {
  let energy = 0,
    peak = 0;
  for (const value of pcm) {
    energy += value * value;
    peak = Math.max(peak, Math.abs(value));
  }
  return { peak, rms: Math.sqrt(energy / pcm.length) };
}

test('the same cast can whisper, catch breath or shout without clipping, stealing time or changing identity', () => {
  const identity = blurbPlan(line).voice;
  const levels = new Map<VoiceMood, number>();
  const rhythms = new Set<string>();
  for (const mood of Object.keys(styles) as VoiceMood[]) {
    const cue = { ...line, mood };
    const { grains, voice } = blurbPlan(cue);
    assert.deepEqual(voice, identity);
    assert.ok(grains.length > 3);
    rhythms.add(JSON.stringify(grains.map((pulse) => [pulse.begin, pulse.length])));
    const pcm = dialogueVoice(cue);
    assert.equal(pcm.length, Math.round(speechRate * line.duration));
    const { peak, rms } = meter(pcm);
    assert.ok(peak <= 0.761 && rms > 0.023 && rms < 0.104, mood);
    levels.set(mood, rms);
    for (const grain of grains) {
      assert.ok(grain.begin >= 0 && grain.begin + grain.length < line.duration);
      assert.ok(
        meter(pcm.subarray(Math.ceil(grain.begin * speechRate), Math.floor((grain.begin + grain.length) * speechRate)))
          .rms > 0.001,
      );
    }
    if (mood === 'exhausted' || mood === 'injured') assert.ok(grains.some((gesture) => gesture.catch));
  }
  assert.equal(rhythms.size, 8);
  assert.ok(levels.get('aggressive')! > levels.get('whispering')! * 1.65);
});

test('a new take changes the delivery, a new label preserves the roster voice, and a replay is sample exact', () => {
  const first: BlurbLine = { ...line, identity: 'soldier/9021', mood: 'nervous' };
  const a = dialogueVoice(first);
  assert.notDeepEqual(dialogueVoice({ ...first, take: 308 }), a);
  assert.notDeepEqual(dialogueVoice({ ...first, identity: 'soldier/9022' }), a);
  assert.deepEqual(dialogueVoice({ ...first, speaker: 'You' }), a);
  assert.deepEqual(dialogueVoice(first), a);
  const { grains } = blurbPlan({ ...first, text: 'Stop. Keep moving. Hold me—' });
  assert.ok(grains.some((pulse) => pulse.attack === 'stop'));
  assert.ok(grains.some((pulse) => pulse.attack === 'hiss'));
  assert.ok(grains.some((pulse) => pulse.attack === 'hum'));
  assert.ok(grains.at(-1)?.cut);
});

test('directed phrases keep the mood while a scripted effect reserves silence', () => {
  const script = '*static* Get back!';
  const [effect, speech] = timeline(script, 'Four', line.duration);
  const pcm = dialogueVoice({ ...line, script, mood: 'panicked' });
  const first = Math.round(effect!.seconds * speechRate);
  assert.equal(meter(pcm.subarray(0, first)).peak, 0);
  assert.deepEqual(
    pcm.subarray(first),
    dialogueVoice({ ...line, text: speech!.text, duration: (pcm.length - first) / speechRate, mood: 'panicked' }),
  );
});

test('consecutive front vowels change colour without breaking a word or requiring extra poses', () => {
  const { grains } = blurbPlan({ ...line, text: 'Skitterlings! Watch the vents.' });
  assert.equal(grains.length, 6);
  assert.deepEqual(
    grains.slice(0, 3).map((pulse) => pulse.vowel),
    [4, 4, 4],
  );
  assert.ok(new Set(grains.map((pulse) => pulse.tract)).size >= 4);
  for (const i of [1, 2]) {
    assert.ok(grains[i]!.linked);
    assert.ok(Math.abs(grains[i]!.begin - grains[i - 1]!.begin - grains[i - 1]!.length) < 1e-6);
  }
  assert.equal(grains[2]!.coda, 'nasal');
  assert.equal(grains[3]!.linked, false);
  assert.ok(grains[3]!.begin - grains[2]!.begin - grains[2]!.length > 0.2);
});
