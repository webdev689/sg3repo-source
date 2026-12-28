// How a gun's reload is heard where it is reloaded faster than its recording was made for.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { ART, type ArtName } from '../platform/art.ts';
import { SOUNDS, takesOf } from '../platform/soundSheet.ts';
import { quickened } from './quickened.ts';
import { testBuffer } from './scoreForTests.ts';

const RATE = 48_000;
const audio = { createBuffer: testBuffer } as unknown as Pick<BaseAudioContext, 'createBuffer'>;
const bufferOf = (wave: Float32Array) => {
  const buffer = testBuffer(1, wave.length, RATE) as unknown as AudioBuffer;
  buffer.getChannelData(0).set(wave);
  return buffer;
};
/** The seconds in at which each knock of `buffer` begins: over a tenth of full scale after 30 ms of less. */
function knocks(buffer: AudioBuffer): number[] {
  const wave = buffer.getChannelData(0);
  const found: number[] = [];
  for (let index = 0, last = -RATE; index < wave.length; index++)
    if (Math.abs(wave[index]!) > 0.1) {
      if (index - last > 0.03 * RATE) found.push(index / RATE);
      last = index;
    }
  return found;
}

test('a reload half as fast again has each knock once, two thirds as far in, and at its own pitch', () => {
  // Five knocks of 1 kHz, each dying away in 20 ms or so, over a low rustle.
  const times = [0.02, 0.3, 0.62, 0.9, 1.31];
  const wave = Float32Array.from({ length: 1.5 * RATE }, (_none, index) => {
    const time = index / RATE;
    const ring = times.reduce((sum, from) => (time < from ? sum : sum + Math.exp((from - time) / 0.006)), 0);
    return 0.8 * ring * Math.sin(2000 * Math.PI * time) + 0.002 * Math.sin(index * 0.9);
  });
  const whole = bufferOf(wave);
  const quick = quickened(audio, whole, 1.5);
  assert.equal(knocks(whole).length, times.length);
  const heard = knocks(quick);
  assert.equal(heard.length, times.length);
  for (const [index, from] of times.entries())
    assert.ok(Math.abs(heard[index]! - from / 1.5) < 0.05, `${from} s in is heard at ${heard[index]}`);
  assert.ok(quick.length / RATE < 1.5 / 1.5 + 0.05);
  // A knock's own swings, counted: as many in its first 10 ms.
  const swings = (buffer: AudioBuffer, from: number) => {
    const part = buffer.getChannelData(0).subarray(Math.round(from * RATE), Math.round((from + 0.01) * RATE));
    return part.reduce((sum, value, index) => sum + Number(index && value >= 0 !== part[index - 1]! >= 0), 0);
  };
  for (const [index, from] of knocks(whole).entries())
    assert.ok(Math.abs(swings(quick, heard[index]!) - swings(whole, from)) <= 1);
  assert.equal(quickened(audio, whole, 0.8), whole, 'and by slow hands it is as it was made');
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('every reload at twice its speed is over in half the time, and as loud as it was', () => {
    for (const [name, sound] of Object.entries(SOUNDS)) {
      if (!name.startsWith('reload') || !sound.recording?.startsWith('guns/')) continue;
      for (const id of takesOf(sound)) {
        const bytes = readFileSync(resolve(stage, ART[id as ArtName][0]));
        // 16-bit samples after the 44 bytes a WAV opens with.
        const wave = Float32Array.from(new Int16Array(bytes.buffer.slice(bytes.byteOffset + 44)), (x) => x / 32768);
        const quick = quickened(audio, bufferOf(wave), 2).getChannelData(0);
        assert.ok(quick.length - wave.length / 2 < 0.075 * RATE, `${id} is over in ${quick.length / RATE} s`);
        const energy = (sound: Float32Array) => sound.reduce((sum, value) => sum + value * value, 0);
        const louder = 10 * Math.log10(energy(quick) / energy(wave));
        assert.ok(Math.abs(louder) < 1.5, `${id} is ${louder} dB louder`);
      }
    }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
