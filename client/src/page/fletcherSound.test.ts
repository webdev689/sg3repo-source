import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AudioBank, type LoadAudio } from './audioBank.ts';
import { fletcherSound } from './fletcherSound.ts';

const rate = 24_000;
function clip(channels: number, length: number, sampleRate: number) {
  const waves = Array.from({ length: channels }, () => new Float32Array(length));
  return {
    numberOfChannels: channels,
    sampleRate,
    length,
    duration: length / sampleRate,
    getChannelData: (n: number) => waves[n]!,
  } as AudioBuffer;
}

function pulse(seconds: number) {
  const index = Math.round(seconds * rate);
  const buffer = clip(1, index + 2400, rate);
  buffer.getChannelData(0)[index] = 1;
  return { buffer, rate: 1, gain: 1 };
}

const audio = { createBuffer: clip, decodeAudioData: () => Promise.resolve(pulse(0).buffer) };

test('both barrels sound on their own release and landing, including the last round', async () => {
  const hit = pulse(0);
  const jet = pulse(1.68);
  for (const id of ['orbit.gatling', 'orbit.beam']) {
    const { buffer } = await fletcherSound(
      audio,
      { buffer: (name) => Promise.resolve(name === id ? hit : undefined) },
      jet,
    );
    assert.equal(buffer.duration, 6.3);
    const left = buffer.getChannelData(0),
      right = buffer.getChannelData(1);
    for (let slot = 0; slot < 60; slot++) {
      const t = 1.55 + (slot * 0.5 + (id === 'orbit.beam' ? 0.14 : -0.5)) / 10.4;
      const index = Math.round(t * rate);
      assert.ok(left[index]! > 0 && right[index]! > 0);
      assert.equal(left[index - 1], 0);
      if (id === 'orbit.gatling') assert.equal(right[index]! > left[index]!, slot % 2 === 0);
    }
    assert.ok(left[Math.round(4.75 * rate)]! > 0.85);
    assert.equal(left.at(-1), 0);
    assert.equal(right.at(-1), 0);
  }
  assert.equal(hit.buffer.getChannelData(0)[0], 1);
});

test('the jet makes its pass if a combat accent fails to decode', async () => {
  const { buffer } = await fletcherSound(
    audio,
    {
      buffer: () => Promise.reject(Error('lost accent')),
    },
    pulse(1.68),
  );
  assert.ok(buffer.getChannelData(0)[Math.round(4.75 * rate)]! > 0.85);
});

const manifest = (value: object) => new TextEncoder().encode(JSON.stringify(value)).buffer;
function loader(hull: Promise<ArrayBuffer>): LoadAudio {
  return async (id) => {
    if (id === 'studio/index') return hull;
    if (id === 'audio-v3/index')
      return manifest({
        revision: 3,
        sequences: {},
        slots: { sole: { gain: 1, file: 'audio-v3/score' } },
        routes: { 'orbit.metal': { slot: 'sole' }, 'orbit.strafe': { slot: 'sole' } },
      });
    return new ArrayBuffer(1);
  };
}

test('a stalled hull index cannot delay footsteps, and the pass is assembled only once at the reveal', async () => {
  let finish!: (bytes: ArrayBuffer) => void;
  const held = new Promise<ArrayBuffer>((resolve) => {
    finish = resolve;
  });
  const bank = new AudioBank(audio, loader(held));
  const ready = bank.warm();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.ok(bank.peek('orbit.metal'));
  assert.equal(bank.peek('orbit.strafe'), undefined);
  finish(manifest({ revision: 15, slots: {}, routes: {}, sequences: {} }));
  await ready;
  const [first, second] = await Promise.all([bank.buffer('orbit.strafe'), bank.buffer('orbit.strafe')]);
  assert.equal(first?.buffer.duration, 6.3);
  assert.equal(first, second);
  assert.equal(bank.peek('orbit.strafe'), first);
  assert.notEqual(first?.buffer, bank.peek('orbit.metal')?.buffer);
});

test('a bad secondary manifest reports its own failure while leaving main effects primed', async () => {
  const bank = new AudioBank(audio, loader(Promise.resolve(manifest({ revision: 0 }))));
  await assert.rejects(bank.warm(), /studio\/index/);
  assert.ok(bank.peek('orbit.metal'));
});
