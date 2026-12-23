import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effectGain, levelOf } from './soundMeasure.ts';

const RATE = 48_000;
const bufferOf = (...channels: Float32Array[]) =>
  ({
    length: channels[0]!.length,
    sampleRate: RATE,
    numberOfChannels: channels.length,
    getChannelData: (channel: number) => channels[channel]!,
  }) as unknown as AudioBuffer;

test('a click is levelled by its peak, a held tone by its loudest 20 ms, whatever either was recorded at', () => {
  const click = new Float32Array(RATE / 2);
  click[100] = 0.9;
  assert.ok(Math.abs(levelOf(bufferOf(click)) * 0.9 - 0.3) < 1e-6, 'a click peaks at 0.3');
  for (const recorded of [0.05, 0.8]) {
    const held = new Float32Array(RATE / 2).fill(recorded);
    assert.ok(Math.abs(levelOf(bufferOf(held)) * recorded - 0.063) < 1e-6, `a tone at ${recorded} sits at 0.063`);
  }
});

test('a loud and a quiet recording of one footstep play alike', () => {
  const step = (scale: number) =>
    Float32Array.from({ length: RATE / 4 }, (_unused, index) => scale * Math.sin(index / 9) * Math.exp(-index / 3000));
  const [loud, quiet] = [step(0.9), step(0.09)];
  const heard = (samples: Float32Array) => levelOf(bufferOf(samples)) * Math.max(...samples.map(Math.abs));
  assert.ok(Math.abs(heard(loud) - heard(quiet)) < 1e-6);
});

test("a sound plays at the sheet's level: a step under a shot, a landing under both", () => {
  const samples = new Float32Array(RATE / 4).fill(0.4);
  for (const buffer of [bufferOf(samples), bufferOf(samples, samples)]) {
    const gain = (name: string) => 20 * Math.log10(effectGain(name, { buffer, gain: 0.55, route: 1 }));
    assert.ok(Math.abs(gain('landing') - gain('auto') + 17.5) < 0.01);
    assert.ok(Math.abs(gain('step') - gain('auto') + 13.07) < 0.01);
    assert.ok(Math.abs(gain('boot') - gain('auto')) < 1e-9);
    assert.ok(Math.abs(gain('beaconDrop') - gain('auto')) < 1e-9, "a beacon's drop, of the landing's take");
  }
});

test('a stereo sound is levelled by its louder side, and silence is not turned up past 30 times', () => {
  const left = new Float32Array(RATE / 4).fill(0.01);
  const right = new Float32Array(RATE / 4).fill(0.2);
  assert.ok(Math.abs(levelOf(bufferOf(left, right)) - 0.063 / 0.2) < 1e-6);
  assert.equal(levelOf(bufferOf(new Float32Array(RATE))), 30);
});
