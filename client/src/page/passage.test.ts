import assert from 'node:assert/strict';
import { test } from 'node:test';
import { passage } from './passage.ts';

function createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBuffer {
  const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  return {
    length,
    numberOfChannels,
    sampleRate,
    getChannelData: (channel: number) => channels[channel],
  } as AudioBuffer;
}

test('each v6 phrase starts after the pilot and keeps both sides for eight bars at device rate', () => {
  for (const rate of [44_100, 48_000]) {
    const input = createBuffer(2, 20 * rate, rate);
    const marker = Math.round(0.062 * rate);
    const first = marker + Math.round(0.3 * rate);
    input.getChannelData(0)[marker] = 1;
    input.getChannelData(0)[first] = 0.25;
    input.getChannelData(1)[first] = -0.25;
    input.getChannelData(1)[first - 1] = -0.125;
    const cue = passage({ createBuffer }, input);
    assert.equal(cue.length, Math.round(19.2 * rate));
    assert.equal(cue.getChannelData(0)[0], 0.25);
    assert.equal(cue.getChannelData(1)[0], -0.25);
    assert.equal(cue.getChannelData(1).at(-1), -0.125);
    assert.ok(!cue.getChannelData(0).includes(1));
    assert.equal(input.getChannelData(0)[marker], 1);
  }
});

test('an invalid or cut v6 recording cannot leak its pilot into the room', () => {
  const short = createBuffer(2, 48_000, 48_000);
  assert.throws(() => passage({ createBuffer }, short), /pilot/);
  short.getChannelData(0)[3000] = 1;
  assert.throws(() => passage({ createBuffer }, short), /Incomplete/);
});
