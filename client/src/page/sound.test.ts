import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ClockSaid } from '../platform/messages.ts';
import { type Audio, AUDIO_LATENCY_S, MOST_RATE, openAudio, type Scored, SoundHost } from './sound.ts';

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

/** A fake audio, and what is asked of it; the score's buses are not made on it, so the score plays nothing. */
function fakeAudio() {
  const audio = new FakeAudio();
  return { audio: audio as unknown as Audio, calls: audio.calls };
}

/** A score that records what the host asks of it. */
function fakeScore() {
  const asked: unknown[][] = [];
  const score: Scored = {
    blurb: (line, offset, gain = 1, pan = 0) => asked.push(['blurb', line, offset, gain, pan]),
    blurbMove: (gain, pan) => asked.push(['blurbMove', gain, pan]),
    unlock: (audio) => asked.push(['unlock', audio]),
    home: (action) => asked.push(['home', action]),
    cue: (name) => asked.push(['cue', name]),
    fx: (name, pan) => asked.push(['fx', name, pan]),
    survey: (cues) => asked.push(['survey', cues]),
    panthers: (offset, pan) => asked.push(['panthers', offset, pan]),
    rescue: (cue) => asked.push(['rescue', cue]),
    aftermath: (cue) => asked.push(['aftermath', cue]),
    pause: (flag) => asked.push(['pause', flag]),
    volume: (level) => asked.push(['volume', level]),
  };
  return { score, asked };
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
  host.heard({ type: 'pointermove' });
  assert.equal(made, 0, 'only a key or a press lets a browser start sound');
  host.heard({ type: 'keydown' });
  assert.equal(made, 1);
  assert.deepEqual(calls, ['resume']);
  assert.deepEqual(told.at(-1), { time: 2, at: 5000, running: true, step: 0.005 });
  host.heard({ type: 'mousedown' });
  assert.equal(made, 1, 'made once');
  assert.deepEqual(calls, ['resume'], 'one running is not woken again');
});

test('a finger wakes the sound as it touches, as the reference wakes its score, or as it lifts', () => {
  for (const type of ['pointerdown', 'pointerup']) {
    let made = 0;
    const host = new SoundHost(
      () => undefined,
      () => (made++, fakeAudio().audio),
      () => 0,
    );
    host.heard({ type });
    assert.equal(made, 1, type);
  }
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
    assert.doesNotThrow(() => host.run([{ kind: 'fx', voice: 'none yet', pan: 0 }]));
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

test("the mission's score plays on the page's one audio, and is asked what the game asks", () => {
  const { audio } = fakeAudio();
  const { score, asked } = fakeScore();
  const host = new SoundHost(
    () => undefined,
    () => audio,
    () => 0,
    score,
  );
  host.run([{ kind: 'cue', name: 'title' }]);
  host.heard({ type: 'keydown' });
  host.heard({ type: 'mousedown' });
  host.run([
    { kind: 'volume', level: 0.78 },
    { kind: 'fx', voice: 'bwCrack', pan: -0.5 },
    { kind: 'aftermath', cue: 'prepare' },
    { kind: 'rescue', cue: null },
    { kind: 'survey', cues: [{ id: 'orbit.blast', gain: 0.3, pan: -0.5, rate: 1 }] },
    { kind: 'panthers', offset: 1.25, pan: 0.15 },
    { kind: 'home', action: 51 },
  ]);
  assert.deepEqual(asked, [
    ['cue', 'title'],
    ['unlock', audio],
    ['unlock', audio],
    ['volume', 0.78],
    ['fx', 'bwCrack', -0.5],
    ['aftermath', 'prepare'],
    ['rescue', null],
    ['survey', [{ id: 'orbit.blast', gain: 0.3, pan: -0.5, rate: 1 }]],
    ['panthers', 1.25, 0.15],
    ['home', 51],
  ]);
});

test('the score pauses while the page is hidden or the game pauses it, and plays on once neither holds', () => {
  const { score, asked } = fakeScore();
  const host = new SoundHost(
    () => undefined,
    () => fakeAudio().audio,
    () => 0,
    score,
  );
  host.hidden(true);
  host.run([{ kind: 'pause', paused: false }]);
  host.hidden(false);
  host.run([{ kind: 'pause', paused: true }]);
  host.hidden(true);
  host.hidden(false);
  host.run([{ kind: 'pause', paused: false }]);
  assert.deepEqual(
    asked.map(([, flag]) => flag),
    [true, true, false, true, true, true, false],
  );
});

test('the host carries caption offsets and silence to the same score while suspended', () => {
  const { score, asked } = fakeScore();
  const host = new SoundHost(
    () => undefined,
    () => fakeAudio().audio,
    () => 0,
    score,
  );
  const line = { speaker: 'Venn', text: 'Easy.', duration: 1, channel: 'near' } as const;
  host.run([
    { kind: 'blurb', line, offset: 0.35 },
    { kind: 'pause', paused: true },
    { kind: 'blurb', line: null, offset: 0 },
  ]);
  assert.deepEqual(asked, [
    ['blurb', line, 0.35, 1, 0],
    ['pause', true],
    ['blurb', null, 0, 1, 0],
  ]);
});

test('the crossing sounds on the unlocked opening clock before another press and closes it only once', () => {
  const { audio, calls } = fakeAudio();
  const { score, asked } = fakeScore();
  const times: ClockSaid[] = [];
  const host = new SoundHost(
    (clock) => times.push(clock),
    () => assert.fail('a second context'),
    () => 1000,
    score,
  );
  host.adopt(audio);
  host.adopt(audio);
  host.run([
    { kind: 'cue', name: 'title' },
    { kind: 'fx', voice: 'flyby', pan: 0 },
  ]);
  host.frame();
  assert.deepEqual(asked, [
    ['unlock', audio],
    ['cue', 'title'],
    ['fx', 'flyby', 0],
  ]);
  assert.equal(times[0]?.time, audio.currentTime);
  host.heard({ type: 'pointerdown' });
  host.close();
  host.close();
  assert.deepEqual(calls, ['close']);
});
