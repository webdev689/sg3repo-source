import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weaponStats } from '../../../shared/armory.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';
import { MOST_VOICES, Reports } from './scoreTables.ts';
import { SoundHost } from './sound.ts';

const sentry = (shot: number) => ({ kind: 'fx', voice: 'fireSentry0', pan: 0, shot }) as const;

async function range(partial = false) {
  const { audio, context, voices, load } = studio();
  const score = new Score((name) =>
    partial && name.startsWith('guns/sentry.D.') ? new Promise<ArrayBuffer>(() => undefined) : load(name),
  );
  score.guns(['fireSentry0', 'fireSentry1']);
  score.unlock(audio);
  await score.ready();
  await new Promise<void>((resolve) => setImmediate(resolve));
  const host = new SoundHost(undefined, score);
  return { score, context, voices, host };
}

test('the page plays one attack per fired Sentry round even with three delivered in a frame', async () => {
  const { rpm, mag } = weaponStats(0, 'high');
  for (const fps of [120, 60, 30, 24, 12, 6]) {
    const { context, voices, host } = await range();
    for (let n = 0; n < mag; n++) {
      const shot = Math.ceil((n * 3600) / rpm) / 60;
      context.currentTime = 1 + Math.ceil(shot * fps) / fps;
      host.run([sentry(shot)]);
    }
    const starts = voices.filter((src) => src.buffer?.file.startsWith('guns/sentry.D')).map((src) => src.startTime!);
    assert.equal(starts.length, mag, String(fps));
    assert.equal(starts[0], 1.004);
    for (let i = 1; i < starts.length; i++) assert.ok(starts[i]! > starts[i - 1]!, String(fps));
    assert.ok(starts.at(-1)! - context.currentTime <= 0.045, String(fps));
  }
});

test('a partial bank plays only a matching loaded take and keeps a remote Sentry separate', async () => {
  const { host, context, voices } = await range(true);
  host.run([sentry(5), sentry(5.08), { kind: 'fx', voice: 'fireSentry0', pan: 0, at: [4, 3] }]);
  assert.equal(voices.length, 3);
  assert.ok(voices.every((voice) => voice.buffer?.file === 'guns/sentry.D'));
  assert.ok(voices[1]!.startTime! > voices[0]!.startTime!);
  assert.equal(voices[2]!.startTime, voices[0]!.startTime);
  context.currentTime += 0.03;
  host.run([{ kind: 'pause', paused: true }, sentry(5.16), { kind: 'pause', paused: false }, sentry(5.24)]);
  assert.equal(voices.length, 4);
  assert.equal(voices.at(-1)!.startTime, context.currentTime + 0.004);
});

test('a crowded fight protects the local attack, then releases its tail under the same voice ceiling', async () => {
  const { context, voices, score, host } = await range();
  for (let i = 0; i < MOST_VOICES; i++) {
    score.fx('auto');
    context.currentTime += 0.07;
  }
  assert.equal(score.state().effects, MOST_VOICES);
  host.run([sentry(7)]);
  const own = voices.at(-1)!;
  assert.match(own.buffer!.file, /^guns\/sentry\.D/);
  assert.ok(voices[0]!.stopTime);
  score.fx('auto');
  assert.equal(own.stopTime, undefined);
  context.currentTime += 0.07;
  score.fx('auto');
  assert.ok(own.stopTime);
  assert.equal(score.state().effects, MOST_VOICES);
});

test('a stalled frame cannot offset the rest of the magazine or a new trigger after a pause', () => {
  const clock = new Reports();
  const first = clock.start('fireSentry1', 1, 0, 0);
  const second = clock.start('fireSentry1', 1, 0.08, 0);
  assert.equal(first, 1);
  assert.ok(second > first && second <= 1.04);
  for (let i = 1; i <= 16; i++) {
    const now = 1 + i * 0.08;
    const when = clock.start('fireSentry1', now, (i + 1) * 0.08, 0);
    assert.ok(when >= now);
    if (i === 16) assert.ok(when - now < 0.001);
  }
  assert.equal(clock.start('fireSentry1', 3, 1.44, 1), 3);
});

test('one room catch-up can carry separate local rounds and two different Sentry users', async () => {
  const { host, voices } = await range();
  const other = (slot: number) => ({ ...sentry(10), at: [slot * 3, 8] as const, shot: { time: 10, slot } });
  host.run([sentry(10), other(1), sentry(10), other(2), sentry(10), other(1)]);
  assert.equal(voices.length, 6);
  const starts = voices.map((src) => src.startTime!);
  assert.equal(starts[0], starts[1]);
  assert.equal(starts[0], starts[3]);
  assert.ok(starts[0]! < starts[2]! && starts[2]! < starts[4]! && starts[4]! - starts[0]! <= 0.04);
  assert.equal(starts[5], starts[2]);
  assert.equal(voices[3]!.next!.positionX.value, 6);
});

test('queued gun attacks cannot fire after pause, resume, or leaving the mission', async () => {
  const { host, voices, context } = await range();
  host.run([sentry(2), sentry(2.08)]);
  context.currentTime += 0.01;
  host.run([
    { kind: 'pause', paused: true },
    { kind: 'pause', paused: false },
  ]);
  assert.equal(voices[0]!.stopTime, undefined);
  assert.equal(voices[1]!.stopTime, 0);
  host.run([sentry(2.16), sentry(2.24), { kind: 'fx', voice: 'planet.cut', pan: 0 }]);
  assert.equal(voices[3]!.stopTime, 0);
});

test('a wrist handoff during a cold reload cancels only the local pending recording', async () => {
  const { audio, voices, load } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  score.fx('reloadSentry0');
  score.fx('reloadSentry0', 0, 1, [3, 7]);
  score.fx('reloadCut');
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(voices.length, 1);
  assert.equal(voices[0]!.next!.positionX.value, 3);
});

test('only close discharges shape their own attack, leaving spatial fire, reloads and spin-down on the dry path', async () => {
  const { score, voices, host, context } = await range();
  score.guns(['reloadSentry0', 'gatling', 'gatlingCoast']);
  await new Promise<void>((resolve) => setImmediate(resolve));
  host.run([sentry(0), sentry(0.076), { ...sentry(0), at: [0, 0] }]);
  const dry = voices[2]!.next!.next!.next!;
  assert.ok(voices[0]!.startTime! < voices[1]!.startTime!);
  assert.notEqual(voices[0]!.next!.next!.next, voices[1]!.next!.next!.next);
  for (const name of ['auto', 'gatling']) {
    context.currentTime += 0.15;
    score.fx(name);
  }
  assert.equal(voices.length, 5);
  const boosts: number[] = [];
  for (const voice of [voices[0]!, voices[1]!, ...voices.slice(3)]) {
    const crack = voice.next!.next!.next!;
    const body = crack.next!;
    assert.equal(crack.type, 'peaking');
    assert.equal(body.type, 'peaking');
    assert.equal(body.next, dry);
    assert.ok(crack.frequency.value > 2000);
    assert.ok(body.frequency.value >= 80 && body.frequency.value <= 150);
    const [bass, start] = body.gain.scheduled[0]!;
    const [attack, snap] = crack.gain.scheduled[0]!;
    assert.equal(start, voice.startTime);
    assert.equal(snap, voice.startTime);
    assert.ok(attack > 0 && bass > attack);
    boosts.push(bass);
    const [flat, ends] = body.gain.ramps[0]!;
    assert.equal(flat, 0);
    assert.ok(crack.gain.ramps[0]![1] < ends);
    assert.ok(ends > voice.startTime! + 0.03 && ends < voice.startTime! + 60 / weaponStats(0, 'high', { rpm: 30 }).rpm);
  }
  assert.ok(boosts[3]! < boosts[0]!, 'keep the Gatling’s existing heavy bass within its loudness target');
  for (const name of ['gatlingCoast', 'reloadSentry0']) {
    context.currentTime += 1;
    score.fx(name);
    assert.equal(voices.at(-1)!.next!.next!.next, dry);
  }
  assert.equal(voices.length, 7, 'one voice per shot, reload or spin-down');
});

test('starter and handheld Gatling rounds in a single frame keep separate attacks and stop queued reports at pause', async () => {
  const { host, score, voices, context } = await range();
  score.guns(['plasma', 'gun', 'auto', 'beam', 'gatling']);
  await new Promise<void>((resolve) => setImmediate(resolve));
  for (const voice of ['plasma', 'gun', 'auto', 'beam', 'gatling']) {
    context.currentTime += 1;
    const previous = voices.length;
    host.run([0, 0.08, 0.16].map((shot) => ({ kind: 'fx' as const, voice, pan: 0, shot })));
    const shots = voices.slice(previous);
    assert.equal(shots.length, 3, voice);
    assert.ok(shots[0]!.startTime! < shots[1]!.startTime! && shots[1]!.startTime! < shots[2]!.startTime!);
    context.currentTime += 0.008;
    score.pause(true);
    assert.equal(shots[0]!.stopTime, undefined);
    assert.equal(shots[1]!.stopTime, 0);
    assert.equal(shots[2]!.stopTime, 0);
    score.pause(false);
  }
});
