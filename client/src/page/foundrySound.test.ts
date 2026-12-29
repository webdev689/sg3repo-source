import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOUNDS, takesOf } from '../platform/soundSheet.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { SoundHost } from './sound.ts';

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 2));

/** The host of a Claret's range film, its gun's recordings fetched once `held` lets them go. */
function range(held = Promise.resolve()) {
  const { audio, voices, files, load } = studio();
  const score = new Score((name) => (name.startsWith('guns/') ? held.then(() => load(name)) : load(name)));
  const host = new SoundHost(() => Object.assign(audio, { close: () => Promise.resolve() }), score);
  host.heard({ type: 'pointerup' });
  return { host, score, voices, files };
}

const film = {
  ...({ id: 7, mode: 'weapon', paused: false, sound: true } as const),
  ...({ faction: 'Crimson', variant: 0 } as const),
};
const shot = () =>
  ({ kind: 'foundryShot', id: 7, at: performance.timeOrigin + performance.now() + 1, voice: 'fireClaret0' }) as const;

test('only a selected, unpaused, audible weapon clip can request a fresh report', async (context) => {
  context.mock.method(performance, 'now', () => 0);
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
  await settle();
  assert.equal(voices.length, 0);
  const cue = shot();
  host.run([cue, cue]);
  await settle();
  assert.equal(voices.length, 1);
  assert.match(voices[0]!.buffer!.file, /^guns\/claret\.autoFire/);
  host.reports.select(null);
  assert.ok(voices.every((voice) => voice.stopTime === 0));
});

test('a cold report resolving during a burst never stacks delayed attacks', async (context) => {
  context.mock.method(performance, 'now', () => 0);
  let finish!: () => void;
  const promise = new Promise<void>((resolve) => (finish = resolve));
  const { host, voices } = range(promise);
  host.reports.select(film);
  const cue = shot();
  host.run([cue, { ...cue, at: cue.at + 76 }]);
  finish();
  await settle();
  assert.equal(voices.length, 1);
});

test('a report decoded over 120 ms late stays silent and the next shot still plays', async (context) => {
  let now = 0;
  context.mock.method(performance, 'now', () => now);
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => (finish = resolve));
  const { host, voices } = range(pending);
  host.reports.select(film);
  host.run([shot()]);
  now = 122;
  finish();
  await settle();
  assert.equal(voices.length, 0);
  host.run([shot()]);
  await settle();
  assert.equal(voices.length, 1);
});

test('closing a film cancels its pending decode and leaves the field gun alone', async (context) => {
  context.mock.method(performance, 'now', () => 0);
  let finish!: () => void;
  const promise = new Promise<void>((resolve) => (finish = resolve));
  const { host, score, voices } = range(promise);
  host.reports.select(film);
  host.run([shot()]);
  host.reports.select(null);
  finish();
  await settle();
  assert.equal(voices.length, 0);
  score.fx('fireClaret0');
  host.reports.select({ ...film, id: 8 });
  host.run([{ ...shot(), id: 8 }]);
  await settle();
  host.reports.select(null);
  assert.deepEqual(
    voices.map((voice) => voice.stopTime),
    [undefined, 0],
  );
});

test('muting, hiding, pausing, an alert or shutdown immediately stops the shot', async (context) => {
  context.mock.method(performance, 'now', () => 0);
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
    await settle();
    assert.equal(score.state().effects, 1);
    stop(host);
    host.run([shot()]);
    await settle();
    assert.equal(voices.length, 1);
    assert.equal(score.state().effects, 0);
    assert.ok(voices.every((voice) => voice.stopTime === 0));
  }
});

test('a film can only play its own reload and stops the take when the player leaves', async (context) => {
  context.mock.method(performance, 'now', () => 0);
  const { host, voices } = range();
  host.reports.select(film);
  const cue = { ...shot(), voice: 'reloadClaret0' };
  host.run([{ ...cue, voice: 'reloadHorizon0' }, { ...cue, voice: 'fireHorizonHigh' }, cue, cue]);
  await settle();
  assert.equal(voices.length, 1);
  assert.match(voices[0]!.buffer!.file, /^guns\/claret\.auto\./);
  host.reports.select(null);
  assert.equal(voices[0]!.stopTime, 0);
});

test("a range film readies only its own gun's shot and reload", async () => {
  const { host, files } = range();
  const guns = () => files.filter((name) => name.startsWith('guns/'));
  await settle();
  assert.deepEqual(guns(), []);
  host.reports.select({ ...film, faction: 'Jovian', variant: 0 });
  await settle();
  assert.deepEqual(guns(), [...takesOf(SOUNDS.fireHorizonHigh!), ...takesOf(SOUNDS.reloadHorizon0!)]);
});

test('a new loop ends the previous reload but leaves the new shot playing', async (context) => {
  let now = 0;
  context.mock.method(performance, 'now', () => now);
  const { host, voices } = range();
  host.reports.select(film);
  const reload = { ...shot(), voice: 'reloadClaret0' };
  host.run([reload]);
  await settle();
  now = 2800;
  host.run([shot(), reload]);
  await settle();
  assert.deepEqual(
    voices.map((source) => source.stopTime),
    [0, undefined],
  );
});

test('switching to the ship during a cold reload prevents any late sound', async (context) => {
  context.mock.method(performance, 'now', () => 0);
  let finish!: () => void;
  const { host, voices } = range(new Promise<void>((resolve) => (finish = resolve)));
  host.reports.select(film);
  host.run([{ ...shot(), voice: 'reloadClaret0' }]);
  host.reports.select({ ...film, mode: 'ship' });
  finish();
  await settle();
  assert.deepEqual(voices, []);
});

test('a reload decoded after its visible action does not start late', async (context) => {
  let now = 0;
  context.mock.method(performance, 'now', () => now);
  let finish!: () => void;
  const { host, voices } = range(new Promise<void>((resolve) => (finish = resolve)));
  host.reports.select(film);
  host.run([{ ...shot(), voice: 'reloadClaret0' }]);
  now = 122;
  finish();
  await settle();
  assert.equal(voices.length, 0);
  host.run([{ ...shot(), voice: 'reloadClaret0' }]);
  await settle();
  assert.equal(voices.length, 1);
  host.hidden(true);
  assert.equal(voices[0]!.stopTime, 0);
});
