import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART, type ArtName } from '../platform/art.ts';
import { AudioBank } from './audioBank.ts';
import { Score, type ScoreAudio } from './score.ts';
import { TRIM } from './scoreTables.ts';

const mix = {
  revision: 3,
  slots: {
    rotary: { gain: 1.3966836204782156, offset: 0, size: 1 },
    magout: { gain: 0.69, offset: 1, size: 1 },
    metalstep: { gain: 0.55, offset: 2, size: 1 },
    gritstep: { gain: 0.55, offset: 3, size: 1 },
    score: { gain: 0.5, file: 'audio-v3/score' },
    battle: { gain: 0.5, file: 'audio-v3/battle' },
    hum: { gain: 0.4, file: 'audio-v3/hum' },
    wind: { gain: 0.4, file: 'audio-v3/wind' },
    rumble: { gain: 0.4, file: 'audio-v3/rumble' },
  },
  routes: {
    'orbit.gatling': { slot: 'rotary' },
    'orbit.breech': { slot: 'rotary' },
    'orbit.metal': { slot: 'metalstep' },
    'orbit.dust': { slot: 'gritstep' },
    'orbit.roar': { slot: 'rotary', rate: 0.68 },
    'orbit.score.title.0': { slot: 'score' },
    'orbit.score.survey.0': { slot: 'score' },
    'orbit.score.hunt.0': { slot: 'battle' },
    'orbit.score.hunt.1': { slot: null },
    'orbit.score.bulwark.0': { slot: 'battle' },
    'orbit.room.bridge': { slot: 'hum' },
    'orbit.room.flats': { slot: 'wind' },
    'orbit.room.vault': { slot: 'rumble' },
    'sentry-aim': { slot: null },
    'panther.idle': { slot: 'hum', gain: 0.72, rate: 0.72 },
    burst: { slot: 'rotary', sequence: 'pair' },
  },
  sequences: {
    pair: {
      cues: [
        { id: 'rotary', atMs: 240 },
        { id: 'rotary', atMs: 360 },
      ],
    },
  },
};

class Param {
  value = 0;
  targets: number[] = [];
  cancelScheduledValues() {}
  setValueAtTime(value: number) {
    this.value = value;
  }
  linearRampToValueAtTime(value: number) {
    this.value = value;
  }
  setTargetAtTime(value: number) {
    this.targets.push(value);
  }
}

class Node {
  gain = new Param();
  pan = new Param();
  delayTime = new Param();
  frequency = new Param();
  // eslint-disable-next-line id-length -- BiquadFilterNode.Q is a Web Audio property.
  Q = new Param();
  playbackRate = new Param();
  loop = false;
  buffer?: { code: number; numberOfChannels: number };
  next?: Node;
  startTime?: number;
  stopTime?: number;
  connect(next: Node) {
    this.next = next;
  }
  start(time: number) {
    this.startTime = time;
  }
  stop(time: number) {
    this.stopTime = time;
  }
}

function studio() {
  const voices: Node[] = [];
  const files: ArtName[] = [];
  const decoded: number[] = [];
  const make = () => new Node();
  const context = {
    currentTime: 1,
    state: 'running',
    destination: make,
    createGain: make,
    createWaveShaper: make,
    createBiquadFilter: make,
    createStereoPanner: make,
    createDelay: make,
    createBufferSource() {
      const voice = make();
      voices.push(voice);
      return voice;
    },
    decodeAudioData(bytes: ArrayBuffer) {
      const code = new Uint8Array(bytes)[0] ?? 0;
      decoded.push(code);
      // The metal step is mono, as most of the mix is; the rest are stereo.
      return Promise.resolve({ code, numberOfChannels: code === 3 ? 1 : 2 });
    },
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    },
    resume() {
      this.state = 'running';
      return Promise.resolve();
    },
  };
  function load(name: ArtName) {
    files.push(name);
    if (name === 'audio-v3/index') return Promise.resolve(new TextEncoder().encode(JSON.stringify(mix)).buffer);
    if (name === 'audio-v3/effects') {
      const bytes = new Uint8Array(ART[name][2]);
      bytes.set([1, 2, 3, 4]);
      return Promise.resolve(bytes.buffer);
    }
    return Promise.resolve(new Uint8Array([10 + files.length]).buffer);
  }
  return { load, files, voices, decoded, context, audio: context as unknown as ScoreAudio };
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test('aliases share one decode, inherit final levels once and respect intentional silence', async () => {
  const { audio, load, files, decoded } = studio();
  const bank = new AudioBank(audio, load);
  const [first, alias, adjusted] = await Promise.all(
    ['orbit.gatling', 'orbit.breech', 'panther.idle'].map((id) => bank.buffer(id)),
  );
  assert.ok(first);
  assert.equal(first.buffer, alias?.buffer);
  assert.equal(first.gain, mix.slots.rotary.gain);
  assert.equal(adjusted?.gain, 0.4 * 0.72);
  assert.equal(adjusted?.rate, 0.72);
  for (const id of ['orbit.score.hunt.1', 'sentry-aim', 'unknown', 'constructor', '__proto__']) {
    assert.equal(await bank.buffer(id), undefined);
    assert.deepEqual(await bank.strikes(id), []);
  }
  assert.deepEqual(files, ['audio-v3/index', 'audio-v3/effects', 'audio-v3/hum']);
  assert.equal(decoded.length, 2);
});

test('a partial pack can be fetched again without reloading the index or breaking the score', async () => {
  const { audio, load, files } = studio();
  let fail = true;
  const bank = new AudioBank(audio, (name) => {
    if (fail && name === 'audio-v3/effects') {
      fail = false;
      return Promise.resolve(new ArrayBuffer(1));
    }
    return load(name);
  });
  await assert.rejects(bank.buffer('magout'), /Incomplete audio pack/);
  assert.ok(await bank.buffer('score'));
  assert.ok(await bank.buffer('magout'));
  assert.equal(files.filter((name) => name === 'audio-v3/index').length, 1);
});

test('same music keeps phase across rooms, same room keeps phase across combat cues', async () => {
  const { audio, load, files, voices } = studio();
  const score = new Score(load);
  score.cue('title');
  assert.deepEqual(files, []);
  score.unlock(audio);
  await score.ready();
  assert.deepEqual(
    voices.map((src) => src.loop),
    [true, true],
  );
  const [title, bridge] = voices;
  assert.equal(title?.next?.gain.value, 0.5 * 0.58 * 0.72);
  assert.equal(bridge?.next?.gain.value, 0.4 * 0.47);
  score.cue('survey');
  await score.ready();
  assert.equal(title?.stopTime, undefined);
  assert.ok(bridge?.stopTime);
  assert.equal(voices.length, 3);
  score.cue('hunt');
  await score.ready();
  assert.ok(title?.stopTime);
  const battle = voices[3];
  score.cue('bulwark');
  await score.ready();
  assert.equal(voices.length, 5);
  assert.equal(score.state().layers, 1);
  assert.equal(score.state().location, 'vault');
  score.fx('gatling');
  const base = 0.5 * 0.58 * 0.69;
  assert.deepEqual(battle?.next?.gain.targets, [base * 1.18, base]);
  assert.equal(voices.at(-1)?.next?.next?.gain.value, mix.slots.rotary.gain * 0.9 * 0.84);
  score.fx('roar');
  assert.equal(voices.at(-1)?.playbackRate.value, 0.68);
  score.fx('awakeCut');
  assert.ok(voices.at(-1)?.stopTime);
});

test('an actual contact pans once, shares a cooldown and follows the new ground', async () => {
  const { audio, load, context, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  score.fx('step');
  score.fx('step');
  score.fx('aim');
  assert.equal(voices.length, 1);
  assert.equal(voices[0]?.buffer?.code, 3);
  assert.equal(voices[0]?.next?.pan.value, -0.16);
  assert.equal(voices[0]?.next?.next?.gain.value, mix.slots.metalstep.gain * Math.SQRT2 * 0.9 * (TRIM['step'] ?? 1));
  context.currentTime += 0.31;
  score.cue('survey');
  await score.ready();
  score.fx('step');
  assert.equal(voices.at(-1)?.buffer?.code, 4);
  assert.equal(voices.at(-1)?.next?.pan.value, 0.16);
  score.play('sentry-aim', 2);
  score.play('burst', 2);
  await settle();
  assert.deepEqual(
    voices.filter((src) => !src.loop).map((src) => src.startTime),
    [1.004, 1.314, 2.24, 2.36],
  );
});

test('stale downloads cannot restart a skipped scene or emit a burst after pause or a boss cut', async () => {
  for (const cancel of ['skip', 'pause', 'cut', 'late']) {
    const { audio, load, context, voices } = studio();
    const score = new Score(load);
    score.cue('title');
    score.unlock(audio);
    score.fx('roar');
    if (cancel === 'skip') score.cue('hunt');
    if (cancel === 'pause') {
      score.pause(true);
      score.pause(false);
    }
    if (cancel === 'cut') score.fx('awakeCut');
    if (cancel === 'late') context.currentTime += 1;
    await score.ready();
    await settle();
    assert.equal(score.state().current, cancel === 'skip' ? 'hunt' : 'title');
    assert.equal(voices.length, 2, cancel);
    assert.equal(score.state().effects, 0);
    assert.equal(score.state().error, '');
  }
});
