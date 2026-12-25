import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HomeScore } from './homeScore.ts';
import { Score } from './score.ts';
import { type Audio, SoundHost } from './sound.ts';

function player() {
  const starts: { at: number; offset: number; loop: boolean; length: number }[] = [];
  const stops: number[] = [];
  const sources: { onended: (() => void) | undefined }[] = [];
  const loads: string[] = [];
  const audio = {
    currentTime: 1,
    destination: {},
    createBufferSource() {
      const source = {
        buffer: { duration: 0 },
        loop: false,
        onended: undefined,
        connect() {},
        disconnect() {},
        start(when: number, offset: number) {
          starts.push({ at: when, offset, loop: this.loop, length: this.buffer.duration });
        },
        stop(when: number) {
          stops.push(when);
        },
      };
      sources.push(source);
      return source;
    },
    createGain() {
      return {
        connect() {},
        disconnect() {},
        gain: {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          cancelScheduledValues() {},
        },
      };
    },
    decodeAudioData(data: ArrayBuffer) {
      return Promise.resolve({ sampleRate: 48000, length: data.byteLength * 4800, duration: data.byteLength / 10 });
    },
  };
  const files = { 'raum/arrival': 570, 'raum/court': 960, 'raum/transmit': 35 };
  const score = new HomeScore(audio as unknown as BaseAudioContext, undefined, (name) => {
    loads.push(name);
    return Promise.resolve(new ArrayBuffer(files[name]));
  });
  return { audio, score, starts, stops, sources, loads };
}
test('the court follows the film on the same clock and the transfer sounds only when requested', async () => {
  const { score, starts, stops, audio } = player();
  await score.prepare();
  score.play();
  await Promise.resolve();
  assert.deepEqual(starts, [
    { at: 1, offset: 0, loop: false, length: 57 },
    { at: 58, offset: 0, loop: true, length: 96 },
  ]);
  assert.deepEqual(stops, [58]);
  audio.currentTime = 9;
  score.play(51);
  await Promise.resolve();
  assert.deepEqual(starts.slice(2), [
    { at: 9, offset: 51, loop: false, length: 57 },
    { at: 15, offset: 0, loop: true, length: 96 },
  ]);
  score.transmit();
  await Promise.resolve();
  assert.deepEqual(starts.at(-1), { at: 9, offset: 0, loop: false, length: 3.5 });
});
test('a late decode catches up to the image and a cancelled decode stays silent', async () => {
  const { score, starts, audio } = player();
  score.play();
  audio.currentTime = 3;
  await score.prepare();
  assert.equal(starts[0]?.offset, 2);
  assert.equal(starts[1]?.at, 58);
  score.play(51);
  score.stop();
  await Promise.resolve();
  assert.equal(starts.length, 2);
});
test("the descent's music is let go once it has ended, and the city's kept for the next visit", async () => {
  const { score, starts, sources, loads } = player();
  await score.prepare();
  score.play();
  await Promise.resolve();
  score.play(51);
  // A skip stops the first of them, which ends a moment later, with the second already playing.
  await Promise.resolve();
  sources[0]!.onended!();
  assert.deepEqual(
    starts.map(({ offset, length }) => [offset, length]),
    [
      [0, 57],
      [0, 96],
      [51, 57],
      [0, 96],
    ],
  );
  sources[2]!.onended!();
  score.stop();
  sources[3]!.onended!();
  const again = loads.length;
  await score.prepare();
  assert.deepEqual(loads.slice(again), ['raum/arrival']);
});
test('a debrief pre-roll moves both score cues together', async () => {
  const { score, audio, starts } = player();
  await score.prepare();
  const anchor = audio.currentTime;
  audio.currentTime += 0.019;
  score.play(-10, anchor);
  await Promise.resolve();
  assert.deepEqual(
    starts.map((start) => start.at),
    [11, 68],
  );
});
test('returning from the deck starts only the court loop and keeps the tail of the transfer', async () => {
  const { score, starts, stops, audio } = player();
  await score.prepare();
  score.transmit();
  await Promise.resolve();
  audio.currentTime += 1.5;
  score.play(57);
  await Promise.resolve();
  assert.deepEqual(starts, [
    { at: 1, offset: 0, loop: false, length: 3.5 },
    { at: 2.5, offset: 0, loop: true, length: 96 },
  ]);
  assert.deepEqual(stops, []);
});

test('preloading preserves Venn’s line, flight ends it and the court tracks one moving speaker', () => {
  const { audio, starts, stops } = player();
  const envelopes: [number, number][][] = [];
  const pans: number[] = [];
  const context = {
    ...audio,
    state: 'running',
    addEventListener() {},
    createGain() {
      const node = audio.createGain();
      const targets: [number, number][] = [];
      envelopes.push(targets);
      return {
        ...node,
        gain: { ...node.gain, setTargetAtTime: (value: number, when: number) => targets.push([value, when]) },
      };
    },
    createWaveShaper: () => audio.createGain(),
    createDynamicsCompressor: () => ({
      ...audio.createGain(),
      threshold: {},
      knee: {},
      ratio: {},
      attack: {},
      release: {},
    }),
    createBiquadFilter() {
      return { ...this.createGain(), frequency: {}, Q: {} };
    },
    createDelay: () => ({ ...audio.createGain(), delayTime: {} }),
    createStereoPanner() {
      const record = (value: number) => pans.push(value);
      return { ...audio.createGain(), pan: { setValueAtTime: record, setTargetAtTime: record } };
    },
    createBuffer(_channels: number, length: number, rate: number) {
      return { duration: length / rate, getChannelData: () => new Float32Array(length) };
    },
  };
  // Hold back the music banks. Even before the decode completes, the cut has to silence the last line.
  const score = new Score(() => new Promise<ArrayBuffer>(() => undefined));
  const host = new SoundHost(() => context as unknown as Audio, score);
  host.heard({ type: 'keydown' });
  assert.equal(score.state().error, '');
  const line = { speaker: 'Venn', text: 'Easy.', duration: 1, channel: 'near' } as const;
  host.run([
    { kind: 'blurb', line, offset: 0.2 },
    { kind: 'home', action: 'prepare' },
  ]);
  assert.deepEqual(
    starts.map((source) => source.offset),
    [0.2],
  );
  assert.equal(stops.length, 0);
  host.run([
    { kind: 'home', action: 0 },
    { kind: 'home', action: 51 },
  ]);
  assert.deepEqual(stops, [1.022]);
  for (const track of envelopes) track.length = 0;
  host.run([
    { kind: 'blurb', line: { ...line, speaker: 'Kit Alam' }, offset: 0, gain: 0.4, pan: -0.6 },
    { kind: 'blurbMove', gain: 0.23, pan: 0.51 },
    { kind: 'home', action: 'transmit' },
  ]);
  assert.equal(starts.length, 2);
  // Track each gain independently. Moving the speaker must not restart the line or delay either release.
  const dip = (depth: number, base = 1) => [
    [base - depth * 0.4, 1],
    [base, 2],
    [base - depth * 0.23, 1],
    [base, 2],
  ];
  assert.deepEqual(
    new Set(envelopes.filter((track) => track.length)),
    new Set([
      [
        [0.4, 1],
        [0.23, 1],
      ],
      dip(0.46),
      dip(0.19),
      dip(0.64),
      dip(6.5, 0),
    ]),
  );
  assert.deepEqual(pans.slice(-2), [-0.6, 0.51]);
  host.run([{ kind: 'home', action: 'stop' }]);
  assert.deepEqual(stops, [1.022, 1.022]);
});

test('the first lost transfer automatically recovers in place at the correct offset', async () => {
  const { audio, starts } = player();
  let attempts = 0;
  const score = new HomeScore(audio as unknown as BaseAudioContext, undefined, (piece) => {
    assert.equal(piece, 'raum/transmit');
    if (++attempts === 1) {
      audio.currentTime += 0.125;
      return Promise.reject(Error('lost transfer'));
    }
    return Promise.resolve(new ArrayBuffer(35));
  });
  score.transmit();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(attempts, 2);
  assert.deepEqual(starts, [{ at: 1.125, offset: 0.125, loop: false, length: 3.5 }]);
});

test('a direct visit preloads just the square and transmit without replaying the arrival', async () => {
  const { audio, starts } = player();
  const loaded: string[] = [];
  const score = new HomeScore(audio as unknown as BaseAudioContext, undefined, (name) => {
    loaded.push(name);
    return Promise.resolve(new ArrayBuffer(name === 'raum/court' ? 960 : 35));
  });
  await score.warmCourt();
  score.play(57);
  score.transmit();
  await score.warmCourt();
  assert.deepEqual(loaded.sort(), ['raum/court', 'raum/transmit']);
  assert.deepEqual(starts, [
    { at: 1, offset: 0, loop: true, length: 96 },
    { at: 1, offset: 0, loop: false, length: 3.5 },
  ]);
});
