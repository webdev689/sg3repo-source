import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ClockSaid } from '../platform/messages.ts';
import { AUDIO_LATENCY_S, MOST_RATE, openAudio, SoundHost } from './sound.ts';

/** An audio context as the host uses it, resting until woken, which records what is asked of it in `calls`. */
class FakeAudio extends EventTarget {
  readonly calls: string[] = [];
  readonly currentTime = 2;
  readonly baseLatency = 0.005;
  state: AudioContextState = 'suspended';

  resume(): Promise<void> {
    this.calls.push('resume');
    this.state = 'running';
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.calls.push('close');
    return Promise.resolve();
  }
}

function fakeAudio() {
  const audio = new FakeAudio();
  return { audio, calls: audio.calls };
}

test('the audio is made at the first key or press, woken where it rests, and its clock told the game', () => {
  const { audio, calls } = fakeAudio();
  const told: ClockSaid[] = [];
  let made = 0;
  const host = new SoundHost(
    (clock) => told.push(clock),
    () => (made++, audio),
    () => 5000,
  );
  host.heard({ type: 'mousemove' });
  host.heard({ type: 'keyup' });
  assert.equal(made, 0, 'only a key or a button going down lets a browser start sound');
  host.heard({ type: 'keydown' });
  assert.equal(made, 1);
  assert.deepEqual(calls, ['resume']);
  assert.deepEqual(told.at(-1), { time: 2, at: 5000, running: true, step: 0.005 });
  host.heard({ type: 'mousedown' });
  assert.equal(made, 1, 'made once');
  assert.deepEqual(calls, ['resume'], 'one running is not woken again');
});

test('the clock is told every sixty page frames, and only once there is audio', () => {
  const { audio } = fakeAudio();
  const told: ClockSaid[] = [];
  const host = new SoundHost(
    (clock) => told.push(clock),
    () => audio,
    () => 0,
  );
  for (let frame = 0; frame < 60; frame++) host.frame();
  assert.equal(told.length, 0, 'no audio before a gesture, no clock');
  host.heard({ type: 'keydown' });
  for (let frame = 0; frame < 60; frame++) host.frame();
  assert.equal(told.length, 2);
});

test('a page without Web Audio plays the game silent, and lets the press through', () => {
  const host = new SoundHost(
    () => assert.fail('no clock without audio'),
    () => {
      throw new ReferenceError('AudioContext is not defined');
    },
  );
  const warned = console.warn;
  console.warn = () => undefined;
  try {
    assert.doesNotThrow(() => host.heard({ type: 'keydown' }));
    assert.doesNotThrow(() => host.run([{ kind: 'play', sound: 'none yet', at: 0 }]));
  } finally {
    console.warn = warned;
  }
});

test('once the game has stopped its sound is shut, and no press wakes it again', () => {
  const { audio, calls } = fakeAudio();
  let made = 0;
  const host = new SoundHost(
    () => undefined,
    () => (made++, audio),
  );
  host.heard({ type: 'keydown' });
  host.close();
  host.heard({ type: 'keydown' });
  assert.deepEqual([made, calls], [1, ['resume', 'close']]);
});

test("the page's audio makes 20 ms of sound ahead, at the device's rate up to 48 kHz", () => {
  const asked: (AudioContextOptions | undefined)[] = [];
  const closed: number[] = [];
  const device = (rate: number) => (options?: AudioContextOptions) => {
    asked.push(options);
    const sampleRate = options?.sampleRate ?? rate;
    const close = () => {
      closed.push(sampleRate);
      return Promise.resolve();
    };
    return { sampleRate, close } as unknown as AudioContext;
  };
  assert.equal(openAudio(device(44_100)).sampleRate, 44_100);
  assert.deepEqual(asked, [{ latencyHint: AUDIO_LATENCY_S }]);
  asked.length = 0;
  assert.equal(openAudio(device(192_000)).sampleRate, MOST_RATE, 'a device set faster is resampled to');
  assert.deepEqual(asked, [{ latencyHint: AUDIO_LATENCY_S }, { latencyHint: AUDIO_LATENCY_S, sampleRate: MOST_RATE }]);
  assert.deepEqual(closed, [192_000], 'the first made let go');
  const older = (options?: AudioContextOptions) => {
    if (options) throw new TypeError('no options');
    return { sampleRate: 96_000 } as AudioContext;
  };
  assert.equal(openAudio(older).sampleRate, 96_000, 'a browser that takes no asks plays as it can');
});
