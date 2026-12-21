import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pantherLine, pantherTail, passSpan, siegeSpan } from '../platform/panthers.ts';
import { AssaultSound } from './assaultSound.ts';
import type { Sample } from './audioBank.ts';
import type { Effect } from './scoreMixer.ts';
import { effectGain } from './soundMeasure.ts';

const launch = siegeSpan - pantherLine[0].start;
function clip(channels: number, length: number, sampleRate: number) {
  const pcm = Array.from({ length: channels }, (_entry, i) => new Float32Array(length).fill(i + 1));
  return {
    getChannelData: (index: number) => pcm[index]!,
    numberOfChannels: channels,
    length,
    sampleRate,
    duration: length / sampleRate,
  } as AudioBuffer;
}

function rig() {
  const engine = { buffer: clip(2, Math.ceil(100 * (pantherTail - pantherLine[0].start)), 100), rate: 1, gain: 1 };
  const jet = { ...engine, buffer: clip(2, 100 * passSpan, 100) };
  const takes = new Map<string, Sample>([
    ['orbit.panthers', engine],
    ['orbit.strafe', jet],
  ]);
  const active = new Map<AudioBufferSourceNode, Effect>();
  const audio = { currentTime: 0, createBuffer: clip };
  const heading = new AssaultSound();
  const loads: string[] = [];
  const stopped: string[] = [];
  const sounds: { name: string; side: number; sample: Sample & { offset: number } }[] = [];
  const targets: number[] = [];
  const param = () => ({
    value: 0,
    cancelScheduledValues() {},
    setValueAtTime() {},
    setTargetAtTime(value: number) {
      targets.push(value);
    },
    linearRampToValueAtTime() {},
  });
  const bank = {
    peek: (id: string) => takes.get(id),
    buffer: (id: string) => {
      loads.push(id);
      return Promise.resolve(takes.get(id));
    },
  };
  function frame(time: number, offset: number, pan = 0, rear = false) {
    audio.currentTime = time;
    heading.follow(audio, bank, active, offset, pan, rear, (name, side, sample, when) => {
      sounds.push({ name, side, sample });
      const src = { buffer: sample.buffer, stop: () => stopped.push(name) } as unknown as AudioBufferSourceNode;
      active.set(src, {
        src,
        start: when - sample.offset,
        effect: name,
        pan: param(),
        gain: { gain: param() },
      } as unknown as Effect);
    });
    return sounds.splice(0);
  }
  return { frame, engine, jet, takes, active, stopped, loads, targets };
}

test('joining during fire seeks both takes and a frame stall resynchronizes without adding voices', () => {
  const { frame, stopped, active } = rig();
  assert.deepEqual(
    frame(0, launch + 1.5).map(({ sample }) => sample.offset),
    [launch + 1.5, 1.5],
  );
  assert.deepEqual(frame(0.55, launch + 2.05), []);
  assert.deepEqual(
    frame(0.99, launch + 2.25).map(({ sample }) => sample.offset),
    [launch + 2.25, 2.25],
  );
  assert.deepEqual(stopped, ['panthers', 'strafe']);
  assert.equal(active.size, 2);
  assert.deepEqual(frame(2.5, launch + 3.76), []);
  assert.equal(active.size, 1);
  assert.equal([...active.values()][0]?.effect, 'strafe');
  frame(5.5, launch + passSpan);
  assert.equal(active.size, 0);
});

test('a reverse view swaps the two engines without altering the master or amplifying a turn', () => {
  const { frame, engine } = rig();
  const front = frame(1, 4)[0]!.sample;
  const back = frame(1.5, 4.5, 0.76, true)[0]!.sample;
  assert.equal(front.buffer, engine.buffer);
  assert.equal(front.buffer.getChannelData(0)[0], 1);
  assert.equal(back.buffer.getChannelData(1)[0], 1);
  assert.equal(back.buffer.getChannelData(0)[0], 2);
  assert.ok(back.gain < front.gain && back.gain > 0.65);
  assert.equal(frame(2, 5)[0]!.sample.buffer, front.buffer);
  assert.equal(frame(2.5, 5.5, 0, true)[0]!.sample.buffer, back.buffer);
});

test('cold audio joins on its own clock and a rewind immediately retires the aircraft', () => {
  const { frame, takes, jet, stopped, loads } = rig();
  takes.delete('orbit.strafe');
  assert.equal(frame(1, launch)[0]?.name, 'panthers');
  assert.deepEqual(frame(1.5, launch + 0.5), []);
  assert.deepEqual(loads, ['orbit.strafe']);
  takes.set('orbit.strafe', jet);
  assert.equal(frame(2, launch + 1)[0]!.sample.offset, 1);
  assert.equal(frame(2.5, 1)[0]!.name, 'panthers');
  assert.deepEqual(stopped, ['panthers', 'strafe']);
});

test("a followed voice keeps the level it started at, the levelling rule's", () => {
  const { frame, targets } = rig();
  const [started] = frame(1, 4, 0.4);
  targets.length = 0;
  assert.deepEqual(frame(1.075, 4.075, 0.4), []);
  // The pan's target, then the gain's.
  assert.equal(targets[1], effectGain('panthers', started!.sample, true));
});
