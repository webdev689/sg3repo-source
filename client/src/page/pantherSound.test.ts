import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pantherLine, pantherTail, siegeSpan } from '../platform/panthers.ts';
import { AudioBank, type Sample } from './audioBank.ts';
import { pantherSound } from './pantherSound.ts';

function clip(channels: number, length: number, sampleRate: number) {
  const pcm = Array.from({ length: channels }, () => new Float32Array(length));
  return {
    numberOfChannels: channels,
    length,
    duration: length / sampleRate,
    sampleRate,
    getChannelData: (index: number) => pcm[index]!,
  } as AudioBuffer;
}

const audio = { createBuffer: clip };
const seconds = (t: number) => Math.round(24_000 * t);
const first = pantherLine[0].start;

function pulse(rate: number) {
  const buffer = clip(1, 64, rate);
  buffer.getChannelData(0)[0] = 1;
  return { buffer, gain: 1, rate: 1 };
}

test('each steel hit lands on the assigned round, even with missing secondary layers', async () => {
  for (const rate of [44_100, 48_000]) {
    const drive = pulse(rate);
    drive.buffer.getChannelData(0).fill(0);
    const steel = pulse(rate);
    const take = await pantherSound(audio, {
      buffer: (id) => {
        if (id === 'panther.drive') return Promise.resolve(drive);
        if (id === 'panther.hit.steel') return Promise.resolve(steel);
        return Promise.reject(Error('missing accent'));
      },
    });
    assert.ok(take);
    assert.equal(take.buffer.length, seconds(pantherTail - first));
    const left = take.buffer.getChannelData(0);
    const right = take.buffer.getChannelData(1);
    for (const lane of pantherLine) {
      const i = seconds(siegeSpan - first + lane.hit);
      assert.equal(left[i - 1], 0);
      assert.ok(left[i]! > 0 && right[i]! > 0);
      assert.equal(Math.sign(right[i]! - left[i]!), Math.sign(lane.x));
    }
    assert.equal(left.at(-1), 0);
    assert.equal(right.at(-1), 0);
    assert.equal(steel.buffer.getChannelData(0)[0], 1);
  }
});

test('a looped drive has no wrap impulse, dips to idle and falls silent by the last hull strike', async () => {
  const drive = pulse(48_000);
  drive.buffer.getChannelData(0).fill(0.1);
  const take = await pantherSound(audio, {
    buffer: (id) => Promise.resolve(id === 'panther.drive' ? drive : undefined),
  });
  assert.ok(take);
  const samples = take.buffer.getChannelData(0);
  assert.equal(samples[0], 0);
  assert.ok(samples[seconds(5)]! > samples[seconds(9)]!);
  for (const lane of pantherLine) {
    const i = seconds(siegeSpan - first + lane.hit);
    assert.ok(samples[i - seconds(0.04)]! > samples[i]!);
  }
  assert.ok(samples.slice(seconds(siegeSpan - first + pantherLine[2].hit)).every((value) => value === 0));
  let slope = 0;
  for (let i = 1; i < samples.length; i++) slope = Math.max(slope, Math.abs(samples[i]! - samples[i - 1]!));
  assert.ok(slope < 0.001);
});

test('an unavailable engine and road can recover, and concurrent listeners share one stereo mix', async () => {
  const bank = new AudioBank({ ...audio, decodeAudioData: () => Promise.resolve(clip(1, 64, 48_000)) }, () =>
    Promise.reject(Error('no file reads expected')),
  );
  let drive: Sample | undefined = undefined;
  const get = bank.buffer.bind(bank);
  let calls = 0;
  bank.buffer = (id) => {
    if (id === 'orbit.panthers') return get(id);
    if (id === 'panther.drive') calls++;
    return Promise.resolve(id === 'panther.drive' ? drive : undefined);
  };
  assert.equal(await bank.buffer('orbit.panthers'), undefined);
  drive = pulse(48_000);
  const [a, b] = await Promise.all([bank.buffer('orbit.panthers'), bank.buffer('orbit.panthers')]);
  assert.ok(a);
  assert.equal(a, b);
  assert.equal(a, bank.peek('orbit.panthers'));
  assert.equal(calls, 2);
});

test('a part that failed to load is asked for again, so one dropped request cannot leave the Panthers silent', async () => {
  const bank = new AudioBank({ ...audio, decodeAudioData: () => Promise.resolve(clip(1, 64, 48_000)) }, () =>
    Promise.reject(Error('no file reads expected')),
  );
  const get = bank.buffer.bind(bank);
  let down = true;
  bank.buffer = (id) => {
    if (id === 'orbit.panthers') return get(id);
    if (id === 'panther.drive' && down) return Promise.reject(Error('network'));
    return Promise.resolve(pulse(48_000));
  };
  const partial = await bank.buffer('orbit.panthers');
  assert.equal(partial?.partial, true);
  assert.equal(bank.peek('orbit.panthers'), partial, 'the partial take still plays');
  down = false;
  const whole = await bank.buffer('orbit.panthers');
  assert.equal(whole?.partial, false);
  assert.equal(bank.peek('orbit.panthers'), whole);
  assert.equal(await bank.buffer('orbit.panthers'), whole);
});

test('the approved approach loops through the roll, hands off at idle and preserves the full siege clock', async () => {
  const passing = pulse(48_000);
  passing.buffer.getChannelData(0).fill(0.12);
  const take = await pantherSound(audio, {
    buffer: (id) => Promise.resolve(id === 'sfx/panthers' ? passing : undefined),
  });
  assert.ok(take?.approved);
  assert.equal(take.buffer.length, seconds(pantherTail - first));
  const left = take.buffer.getChannelData(0);
  const right = take.buffer.getChannelData(1);
  assert.equal(left[0], 0);
  assert.ok(left[seconds(0.5)]! > right[seconds(0.5)]!);
  assert.ok(left[seconds(5)]! > 0);
  assert.ok(left.slice(seconds(9)).every((value) => value === 0));
});
