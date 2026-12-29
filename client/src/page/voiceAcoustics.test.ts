import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { BlurbLine } from '../platform/messages.ts';
import { BlurbPlayer } from './blurb.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { type Audio, SoundHost } from './sound.ts';

const near: BlurbLine = { channel: 'near', speaker: 'Venn', text: 'Easy.', duration: 0.6 };

test('the host routes wall changes to the active speaker without creating a second voice', () => {
  const { audio, voices } = studio();
  const host = new SoundHost(() => audio as Audio, new Score(() => new Promise(() => undefined)));
  host.adopt(audio as Audio);
  host.run([
    { kind: 'blurb', line: near, offset: 0 },
    { kind: 'blurbMove', pan: -0.4, gain: 0.8, obstruction: 1.75 },
    { kind: 'blurbMove', pan: 0.6, gain: 0.7, obstruction: 0 },
  ]);
  assert.equal(voices.length, 1);
  const filter = voices[0]!.next!;
  assert.equal(filter.frequency.targets.length, 2);
  assert.ok(Math.abs(filter.frequency.targets[0]![0] - 880) < 0.1);
  assert.deepEqual(filter.frequency.targets[1], [17500, 1]);
  const level = filter.next!.next!;
  assert.deepEqual(level.gain.targets, [
    [1, 1],
    [0.8 * 10 ** -0.5, 1],
    [0.7, 1],
  ]);
  assert.deepEqual(level.next!.pan.targets, [
    [-0.4, 1],
    [0.6, 1],
  ]);
});

test('each room has its own response once per context, gated at the caption and released on interruption', () => {
  const { audio, context, voices } = studio();
  let released = 0;
  const impulses: AudioBuffer[] = [];
  Object.assign(context, {
    createConvolver: () => {
      context.currentTime += 0.035;
      return Object.assign(context.createGain(), {
        disconnect: () => released++,
      });
    },
  });
  const speaker = new BlurbPlayer(audio, audio.destination);
  const sample = audio.createBuffer(1, 48_000, 48_000);
  for (const room of ['cabin', 'cabin', 'cavern'] as const) {
    speaker.playBuffer(sample, 0.25, 1, 0, 1, 1, { ...near, room });
    const source = voices.at(-1)!;
    assert.ok(Math.abs(source.offset! - (context.currentTime - 1 + 0.25)) < 1e-7);
    const chamber = source.next!;
    assert.equal((chamber as unknown as ConvolverNode).normalize, false);
    impulses.push((chamber as unknown as ConvolverNode).buffer!);
    const gate = chamber.next!.next!.gain.ramps[0]!;
    assert.ok(gate[0] === 0 && Math.abs(gate[1] - 1.75) < 1e-7);
    speaker.stop(1.2);
    assert.equal(source.stopTime, 1.222);
    source.onended!();
  }
  assert.equal(released, 3);
  assert.equal(impulses[0], impulses[1]);
  assert.notEqual(impulses[1], impulses[2]);
  const cabin = impulses[0]!.getChannelData(0);
  const cave = impulses[2]!.getChannelData(0);
  assert.ok(cave.length > 3 * cabin.length);
  assert.ok(cabin[0]! > 0.8 && cave[0]! > 0.8);
  assert.ok(cabin.slice(1, 900).some((x) => Math.abs(x) > 0.1));
  assert.ok(cave.slice(1, 900).every((x) => x === 0));
  for (const impulse of [cabin, cave]) {
    const energy = impulse.reduce((sum, x) => sum + x * x, 0);
    assert.ok(energy > 0.72 && energy < 1);
  }
});

test('receiver dips keep the caption clock through a seek and never affect in-person or effect samples', () => {
  const { audio, context, voices } = studio();
  // The mixer stub's value is the end of its last scheduled ramp. Capture the
  // starting value separately to compare a seek into the middle of a lost packet.
  const make = context.createGain;
  const first = new Map<ReturnType<typeof make>['gain'], number>();
  context.createGain = () => {
    const node = make();
    const set = node.gain.setValueAtTime.bind(node.gain);
    node.gain.setValueAtTime = (value) => {
      const key = node.gain;
      if (!first.has(key)) first.set(key, value);
      set(value);
    };
    return node;
  };
  const player = new BlurbPlayer(audio, audio.destination);
  const sample = audio.createBuffer(1, 2 * 48000, 48000);
  const line: BlurbLine = { ...near, channel: 'radio', duration: 2, take: 4, interference: 1, obstruction: 1 };
  player.playBuffer(sample, 0, 1, 0, 1, 1, line);
  const radio = voices[0]!.next!;
  assert.equal(radio.type, 'lowpass');
  assert.ok(Math.abs(radio.frequency.value - 1890) < 1);
  const dips = radio.next!.gain.ramps;
  assert.ok(dips.length > 5 && dips.every(([value]) => value > 0 && value <= 1));
  assert.equal(player.through, 1);
  const seek = dips[0]![1] - 1 + 0.002;
  player.stop(1 + seek);
  player.playBuffer(sample, seek, 1, 0, 1 + seek, 1, line);
  const resumed = voices[1]!.next!.next!.gain;
  const halfway = first.get(resumed)!;
  assert.ok(Math.abs(halfway - (1 + dips[1]![0]) / 2) < 1e-7);
  assert.equal(resumed.ramps.length, dips.length - 1);
  for (const [index, [gain, time]] of resumed.ramps.entries()) {
    const [volume, moment] = dips[index + 1]!;
    assert.ok(Math.abs(time - moment) < 1e-7 && volume === gain);
  }
  player.playBuffer(sample, 0, 1, 0, 1, 1, { ...near, interference: 1, room: 'helmet' });
  const shell = voices[2]!.next!;
  assert.equal(shell.type, 'peaking');
  assert.deepEqual(shell.next!.next!.next!.gain.ramps, [[0, 3]]);
  player.playBuffer(sample, 0, 1, 0, 1);
  assert.equal(voices[3]!.next!.next!.next, audio.destination);
});

test('a running context adopted behind a paused page cannot spend the next caption while hidden', async () => {
  const { audio, context, voices } = studio();
  const host = new SoundHost(() => audio as Audio, new Score(() => new Promise(() => undefined)));
  host.hidden(true);
  host.adopt(audio as Audio);
  host.run([{ kind: 'blurb', line: near, offset: 0.15 }]);
  assert.equal(context.state, 'suspended');
  host.hidden(false);
  await Promise.resolve();
  assert.equal(context.state, 'running');
  assert.equal(voices.length, 1);
  assert.equal(voices[0]!.offset, 0.15);
});
