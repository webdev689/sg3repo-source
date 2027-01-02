import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HeldSound } from '../platform/strikeSounds.ts';
import { HeldSounds, seamless } from './heldSound.ts';
import { Score } from './score.ts';
import { axisWind, busOf, busOfHeld, SpeechFocus, wire, type Loop } from './scoreMixer.ts';
import { AXIS, HEARD } from '../platform/introStage.ts';
import { studio, testBuffer } from './scoreForTests.ts';

const ring = (fields: Partial<HeldSound> = {}): HeldSound => ({
  ...{ id: 'ring', voice: 'ring.hold', gain: 1, pan: 0, rate: 1 },
  ...fields,
});

test('only the film wind drops at the flash, returns with the front and can join after a slow decode', () => {
  const { audio } = studio();
  const ramps = (settled: number) => {
    const gain = audio.createGain();
    axisWind({ gain, settled, base: 0.5 } as Loop, 0);
    return (gain.gain as unknown as { ramps: [number, number][] }).ramps;
  };
  const all = ramps(1.1);
  assert.ok(all.find(([, time]) => time === HEARD)![0] < 0.01);
  assert.ok(all.find(([, time]) => time === AXIS.struck)![0] > 0.5);
  const late = ramps(AXIS.strikes + 0.2);
  assert.ok(late[0]![0] < 0.01);
  assert.ok(late.every(([, time], i) => time > (late[i - 1]?.[1] ?? AXIS.strikes)));
});

test('a film whose music was missing starts it again without drawing its wind a second time', async () => {
  const { audio, context, load, voices } = studio();
  let online = false;
  const score = new Score((id) => (id === 'music/axis' && !online ? Promise.reject(Error('lost')) : load(id)));
  score.unlock(audio);
  score.cue('axis');
  await score.ready();
  assert.match(score.state().error, /lost/);
  const wind = voices.find((voice) => voice.gain.ramps.length || voice.next?.gain.ramps.length)!;
  const ramps = () => (wind.gain.ramps.length ? wind : wind.next!).gain.ramps.length;
  const drawn = ramps();
  assert.ok(drawn > 1);
  context.currentTime += 2;
  online = true;
  score.unlock(audio);
  await score.ready();
  assert.equal(score.state().error, '');
  assert.equal(ramps(), drawn);
});

test('the Axis keeps its midrange under speech and shares the effects limiter with the dry strike', () => {
  const { audio } = studio();
  const buses = wire(audio, 1, 1);
  assert.equal(busOfHeld(buses, 'hullFlex', 'axis'), buses.axis);
  assert.equal(busOfHeld(buses, 'drive.motor'), buses.motors);
  assert.equal(busOfHeld(buses, 'air.rain'), buses.roomBus);
  assert.equal(busOf(buses, 'axis.strike'), buses.dry);
  assert.equal((buses.axis as unknown as { next: AudioNode }).next, buses.dry);
  new SpeechFocus().line(buses, 1, 1, 1, 3);
  const targets = (filter: BiquadFilterNode) => (filter.gain as unknown as { targets: [number, number][] }).targets;
  assert.ok(targets(buses.motors)[0]![0] < 0);
  assert.deepEqual(targets(buses.axis), []);
  assert.ok(buses.axis.gain.value > 0);
});

test('skipping the Axis releases held sounds and the active metal impact before the next score arrives', async () => {
  const { audio, voices, load } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.cue('axis');
  await score.ready();
  score.held([ring({ bus: 'axis' })]);
  const hum = voices.at(-1)!;
  score.fx('doorHit1');
  const hit = voices.at(-1)!;
  assert.notEqual(hum, hit);
  score.cue('elegy');
  assert.ok(hum.stopTime && hit.stopTime);
  await score.ready();
});

test('an Axis impact belongs to the film even if its music is still decoding when skipped', async () => {
  const { audio, voices, load } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.cue('tank');
  await score.ready();
  score.cue('axis');
  assert.equal(score.state().current, 'tank');
  const before = voices.length;
  score.fx('doorHit1');
  assert.equal(voices.length, before + 1);
  const hit = voices.at(-1)!;
  score.cue('elegy');
  assert.ok(hit.stopTime);
  await score.ready();
});

test('a cut while paused releases the Axis loops and the score duck under the last impact', async () => {
  const { audio, voices, load } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.cue('axis');
  await score.ready();
  const music = voices.find((voice) => voice.buffer?.file === 'music/axis')!;
  const bus = music.next!.next!.gain;
  score.held([ring({ bus: 'axis' })]);
  const hum = voices.at(-1)!;
  score.fx('doorHit1');
  assert.ok(bus.targets.at(-1)![1] > audio.currentTime);
  score.pause(true);
  score.cue('elegy');
  assert.ok(hum.stopTime);
  assert.deepEqual(bus.targets.at(-1), [1, audio.currentTime]);
  score.pause(false);
  await score.ready();
});

test('a loop runs into its own start without a step', () => {
  const pcm = testBuffer(1, 48_000, 48_000) as unknown as AudioBuffer;
  const data = pcm.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = i / data.length;
  const audio = { createBuffer: testBuffer } as unknown as BaseAudioContext;
  const loop = seamless(audio, pcm);
  const out = loop.getChannelData(0);
  assert.ok(loop.length < pcm.length);
  assert.ok(Math.abs(out[0]! - out[out.length - 1]!) < 0.001, 'the end meets the start');
  assert.equal(seamless(audio, pcm), loop, 'made once');
});

test('a held sound starts once, follows what it is told, and ends when it is left out', async () => {
  const { audio, voices, load } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.cue('siege');
  await score.ready();
  const before = voices.length;
  score.held([ring()]);
  score.held([ring({ gain: 0.5, pan: 0.4, rate: 1.2 })]);
  assert.equal(voices.length, before + 1);
  const voice = voices.at(-1)!;
  assert.equal(voice.loop, true);
  assert.equal(voice.next?.pan.targets.at(-1)?.[0], 0.4);
  score.pause(true);
  score.held([]);
  assert.equal(voice.stopTime, undefined, 'a pause holds it');
  score.pause(false);
  score.held([]);
  assert.ok(voice.stopTime);
  score.held([ring()]);
  assert.equal(voices.length, before + 2);
});

test('a held sound switches once to its own full loop and follows live speed without legacy pitch', () => {
  const { audio, voices } = studio();
  const buses = wire(audio, 1, 1);
  const holding = new HeldSounds();
  const old = { buffer: audio.createBuffer(1, 12_000, 48_000), gain: 1, rate: 1 };
  const take = { ...old, buffer: audio.createBuffer(1, 12_000, 48_000), approved: true };
  let ready = false;
  const bank = { peek: (id: string) => (id === 'hum' ? old : id === 'sfx/ring.hold' && ready ? take : undefined) };
  const follow = (rate: number) => holding.follow(audio, bank, buses, [ring({ rate })]);
  follow(1);
  const fallback = voices.at(-1)!;
  assert.equal(fallback.playbackRate.targets.at(-1)![0], 1.5);
  ready = true;
  follow(1);
  const selected = voices.at(-1)!;
  assert.ok(fallback.stopTime);
  assert.equal(selected.buffer, take.buffer);
  assert.equal(selected.playbackRate.value, 1);
  follow(1.2);
  assert.equal(voices.at(-1), selected);
  assert.equal(selected.playbackRate.targets.at(-1)![0], 1.2);
  holding.follow(audio, bank, buses, []);
  assert.ok(selected.stopTime);
});

test('the Axis blends the tails of its held one-shots without editing the original take', () => {
  const { audio, voices } = studio();
  const buses = wire(audio, 1, 1);
  const holding = new HeldSounds();
  const buffer = audio.createBuffer(1, 48_000, 48_000);
  const take = { buffer, gain: 1, rate: 1, approved: true };
  for (const voice of ['hullFlex', 'hatchDrag', 'axis.wave']) {
    const bank = { peek: (key: string) => (key === 'sfx/' + voice ? take : undefined) };
    holding.follow(audio, bank, buses, [ring({ voice, id: voice, bus: 'axis' })]);
    assert.equal(voices.at(-1)!.buffer, seamless(audio, buffer));
  }
  assert.equal(buffer.length, 48_000);
});
