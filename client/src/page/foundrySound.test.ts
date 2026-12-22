import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { SoundHost } from './sound.ts';

// A two-layer R5 report, including a delayed take scheduled in advance.
function report() {
  const header = new TextEncoder().encode(
    JSON.stringify({
      takes: { body: [0, 2] },
      events: {
        fireClaret0: [
          ['body', 0, 1, 1],
          ['body', 80, 0.6, 1],
        ],
      },
    }),
  );
  const bytes = new ArrayBuffer(header.length + 8);
  new DataView(bytes).setUint32(0, header.length, true);
  new Uint8Array(bytes, 4).set(header);
  new DataView(bytes).setInt16(header.length + 4, 16384, true);
  return bytes;
}

function range(kit = Promise.resolve(report())) {
  const { audio, voices, load } = studio();
  const score = new Score((name) => (name === 'mission/arms/cues' ? kit : load(name)));
  const host = new SoundHost(() => Object.assign(audio, { close: () => Promise.resolve() }), score);
  host.heard({ type: 'pointerup' });
  return { host, score, voices };
}

const film = { id: 7, mode: 'weapon', paused: false, sound: true } as const;
const shot = () =>
  ({ kind: 'foundryShot', id: 7, at: performance.timeOrigin + performance.now() + 1, voice: 'fireClaret0' }) as const;

test('only a selected, unpaused, audible weapon clip can request a fresh report', async () => {
  const { host, voices } = range();
  host.run([shot()]);
  for (const blocked of [
    { ...film, sound: false },
    { ...film, paused: true },
    { ...film, mode: 'ship' as const },
    null,
  ]) {
    host.reports.select(blocked);
    host.run([shot()]);
  }
  host.reports.select(film);
  host.run([
    { ...shot(), id: 6 },
    { ...shot(), at: 0 },
    { ...shot(), voice: 'roar' },
  ]);
  await setImmediate();
  assert.equal(voices.length, 0);
  const cue = shot();
  host.run([cue, cue]);
  await setImmediate();
  assert.equal(voices.length, 2);
  assert.ok(Math.abs(voices[1]!.startTime! - voices[0]!.startTime! - 0.08) < 1e-6);
  host.reports.select(null);
  assert.ok(voices.every((voice) => voice.stopTime === 0));
});

test('a cold report resolving during a burst never stacks delayed attacks', async () => {
  let finish!: (data: ArrayBuffer) => void;
  const { host, voices } = range(
    new Promise<ArrayBuffer>((resolve) => {
      finish = resolve;
    }),
  );
  host.reports.select(film);
  const cue = shot();
  host.run([cue, { ...cue, at: cue.at + 76 }]);
  finish(report());
  await setImmediate();
  assert.equal(voices.length, 2);
});

test('closing a film cancels its pending decode and leaves the field gun alone', async () => {
  let finish!: (data: ArrayBuffer) => void;
  const kit = new Promise<ArrayBuffer>((resolve) => {
    finish = resolve;
  });
  const { host, score, voices } = range(kit);
  host.reports.select(film);
  host.run([shot()]);
  host.reports.select(null);
  finish(report());
  await setImmediate();
  assert.equal(voices.length, 0);
  score.fx('fireClaret0');
  host.reports.select({ ...film, id: 8 });
  host.run([{ ...shot(), id: 8 }]);
  await setImmediate();
  host.reports.select(null);
  assert.deepEqual(
    voices.map((voice) => voice.stopTime),
    [undefined, undefined, 0, 0],
  );
});

test('muting, hiding, pausing, an alert or shutdown immediately stops both layers', async () => {
  for (const stop of [
    (host: SoundHost) => host.run([{ kind: 'volume', level: 0 }]),
    (host: SoundHost) => host.run([{ kind: 'volume', level: 1, effects: 0 }]),
    (host: SoundHost) => host.run([{ kind: 'pause', paused: true }]),
    (host: SoundHost) => host.hidden(true),
    (host: SoundHost) => host.notice('rejoining', true),
    (host: SoundHost) => host.close(),
  ]) {
    const { host, voices, score } = range();
    host.reports.select(film);
    host.run([shot()]);
    await setImmediate();
    assert.equal(score.state().effects, 2);
    stop(host);
    host.run([shot()]);
    await setImmediate();
    assert.equal(voices.length, 2);
    assert.equal(score.state().effects, 0);
    assert.ok(voices.every((voice) => voice.stopTime === 0));
  }
});
