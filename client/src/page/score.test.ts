import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART, type ArtName } from '../platform/art.ts';
import { AudioBank } from './audioBank.ts';
import { Score, type ScoreAudio } from './score.ts';
import { TRIM } from './scoreTables.ts';

const rate = 48_000;
// A small v3 mix: effects as slices of its one pack, music and rooms as files of their own.
const mix = {
  revision: 3,
  slots: {
    rotary: { gain: 0.29, offset: 0, size: 8 },
    growl: { gain: 0.79, offset: 8, size: 8 },
    metalstep: { gain: 0.27, offset: 16, size: 8 },
    gritstep: { gain: 0.26, offset: 24, size: 8 },
    seed: { gain: 0.64, offset: 32, size: 8 },
    death: { gain: 0.67, offset: 40, size: 8 },
    magout: { gain: 0.37, offset: 48, size: 8 },
    engine: { gain: 0.4, file: 'audio-v3/engine' },
    score: { gain: 0.5, file: 'audio-v3/score' },
    battle: { gain: 0.5, file: 'audio-v3/battle' },
    drums: { gain: 0.5, file: 'audio-v3/drill' },
    hum: { gain: 0.4, file: 'audio-v3/hum' },
    wind: { gain: 0.4, file: 'audio-v3/wind' },
    rumble: { gain: 0.4, file: 'audio-v3/rumble' },
  },
  routes: {
    'orbit.gatling': { slot: 'rotary' },
    'orbit.roar': { slot: 'growl', rate: 0.68 },
    'orbit.metal': { slot: 'metalstep' },
    'orbit.dust': { slot: 'gritstep' },
    'orbit.bwSeed': { slot: 'seed' },
    'orbit.bwDeath': { slot: 'death' },
    'orbit.score.title.0': { slot: 'score' },
    'orbit.score.survey.0': { slot: 'score' },
    'orbit.score.hunt.0': { slot: 'battle' },
    'orbit.score.hunt.1': { slot: null, reason: 'merged percussion' },
    'orbit.score.bulwark.0': { slot: 'battle' },
    'orbit.score.bulwark.1': { slot: null, reason: 'merged percussion' },
    // Only this fixture gives a cue percussion of its own, to keep that path tested.
    'orbit.score.siege.0': { slot: 'battle' },
    'orbit.score.siege.1': { slot: 'drums' },
    'orbit.room.bridge': { slot: 'hum' },
    'orbit.room.flats': { slot: 'wind' },
    'orbit.room.vault': { slot: 'rumble' },
    'sentry-aim': { slot: null },
    'panther.idle': { slot: 'engine', gain: 0.72, rate: 0.72 },
    rotary: { slot: 'rotary' },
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
// The v15 studio's index, read only for a hull contact the v3 mix has no take for.
const studioMix = {
  revision: 15,
  slots: { 'hull.doorHit1': { gain: 0.5, file: 'studio/hull.doorHit1' } },
  routes: {},
  sequences: {},
};
const LENGTHS: Readonly<Record<string, number>> = {
  'audio-v3/score': 19.2,
  'audio-v3/battle': 38.4,
  'audio-v3/drill': 38.4,
  'audio-v3/hum': 25.6,
  'freesound/hum': 12.5,
  'audio-v3/wind': 25.6,
  'audio-v3/rumble': 25.6,
};

class Param {
  value = 0;
  targets: [number, number][] = [];
  ramps: [number, number][] = [];
  cancelScheduledValues() {}
  setValueAtTime(value: number) {
    this.value = value;
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.value = value;
    this.ramps.push([value, time]);
  }
  setTargetAtTime(value: number, time: number) {
    this.targets.push([value, time]);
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
  loopEnd = 0;
  buffer?: { file: string };
  next?: Node;
  startTime?: number;
  offset?: number;
  stopTime?: number;
  connect(next: Node) {
    this.next = next;
  }
  start(time: number, offset = 0) {
    this.startTime = time;
    this.offset = offset;
  }
  stop(time: number) {
    this.stopTime = time;
  }
}

function studio() {
  const voices: Node[] = [];
  const files: ArtName[] = [];
  const decoded: string[] = [];
  const make = () => new Node();
  const context = {
    sampleRate: rate,
    currentTime: 1,
    state: 'running',
    destination: make(),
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
      const file = labels[new Uint8Array(bytes)[0]!]!;
      decoded.push(file);
      const duration = LENGTHS[file] ?? 1;
      const length = Math.round(duration * rate);
      // The metal step is mono, as most of the mix is; the rest are stereo.
      const numberOfChannels = file === 'effects:metalstep' ? 1 : 2;
      return Promise.resolve({ file, duration, length, sampleRate: rate, numberOfChannels });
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
  // What each first byte decodes as: a file, or an effect cut from the pack.
  const labels: string[] = [];
  function load(name: ArtName) {
    files.push(name);
    if (name === 'audio-v3/index') return Promise.resolve(manifest(mix));
    if (name === 'studio/index') return Promise.resolve(manifest(studioMix));
    if (name === 'audio-v3/effects') {
      const pack = new Uint8Array(ART['audio-v3/effects'][2]);
      for (const [key, slot] of Object.entries(mix.slots)) {
        if (!('offset' in slot)) continue;
        pack[slot.offset] = labels.length;
        labels.push('effects:' + key);
      }
      return Promise.resolve(pack.buffer);
    }
    labels.push(name);
    return Promise.resolve(Uint8Array.of(labels.length - 1).buffer);
  }
  return { load, files, labels, voices, decoded, context, audio: context as unknown as ScoreAudio };
}

const manifest = (data: unknown) => new TextEncoder().encode(JSON.stringify(data)).buffer;
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test('aliases share one decode, inherit final levels once and respect intentional silence', async () => {
  const { audio, load, files, decoded } = studio();
  const bank = new AudioBank(audio, load);
  const [first, alias, adjusted] = await Promise.all(
    ['orbit.gatling', 'rotary', 'panther.idle'].map((id) => bank.buffer(id)),
  );
  assert.ok(first);
  assert.equal(first.buffer, alias?.buffer);
  assert.equal(first.gain, mix.slots.rotary.gain);
  assert.equal(adjusted?.gain, 0.4 * 0.72);
  assert.equal(adjusted?.rate, 0.72);
  for (const id of ['sentry-aim', 'orbit.score.hunt.1', 'unknown', 'constructor', '__proto__']) {
    assert.equal(await bank.buffer(id), undefined);
    assert.deepEqual(await bank.strikes(id), []);
  }
  assert.deepEqual(files, ['audio-v3/index', 'audio-v3/effects', 'audio-v3/engine']);
  assert.equal(decoded.length, 2);
});

test("a slot the owner picked on Freesound plays the pick, at the take's gain, decoded once for its aliases", async () => {
  const { audio, load, files, decoded } = studio();
  const bank = new AudioBank(audio, load);
  const [own, alias] = await Promise.all(['gritstep', 'orbit.dust'].map((id) => bank.buffer(id)));
  assert.equal(own?.buffer, alias?.buffer);
  assert.equal(own?.gain, mix.slots.gritstep.gain);
  assert.deepEqual(decoded, ['freesound/gritstep']);
  assert.ok(!files.includes('audio-v3/effects'), 'the take it replaces is not read');
});

test('a stale manifest and a failed individual file can be retried independently', async () => {
  const { audio, load, files } = studio();
  let stale = true;
  let offline = true;
  const bank = new AudioBank(audio, (name) => {
    if (stale && name === 'audio-v3/index') {
      stale = false;
      return Promise.resolve(manifest({ ...mix, revision: 15 }));
    }
    if (offline && name === 'audio-v3/engine') {
      offline = false;
      return Promise.reject(Error('offline'));
    }
    return load(name);
  });
  await assert.rejects(bank.buffer('panther.idle'), /Expected the v3 mix/);
  await assert.rejects(bank.buffer('panther.idle'), /offline/);
  assert.equal(bank.count, 0);
  assert.ok(await bank.buffer('orbit.score.title.0'));
  assert.ok(await bank.buffer('panther.idle'));
  assert.equal(files.filter((name) => name === 'audio-v3/index').length, 1);
});

test('bank rejects a file outside its own mix and an incomplete pack', async () => {
  const { audio, load, files } = studio();
  const slots = {
    badPath: { file: 'raum/court', gain: 1 },
    studioPath: { file: 'studio/hull.doorHit1', gain: 1 },
    cut: { offset: 0, size: 4, gain: 1 },
  };
  const bank = new AudioBank(audio, (name) =>
    name === 'audio-v3/index'
      ? Promise.resolve(manifest({ ...mix, slots }))
      : name === 'audio-v3/effects'
        ? Promise.resolve(new ArrayBuffer(4))
        : load(name),
  );
  await assert.rejects(bank.buffer('badPath'), /Unknown audio file/);
  await assert.rejects(bank.buffer('studioPath'), /Unknown audio file/);
  await assert.rejects(bank.buffer('cut'), /Incomplete audio pack/);
  assert.equal(bank.count, 0);
  assert.deepEqual(files, []);
});

test("warm-up readies the v3 effects, the owner's picks in their place and the hull contacts, and no music", async () => {
  const { audio, load, files } = studio();
  const bank = new AudioBank(audio, load);
  await bank.warm();
  assert.ok(bank.peek('orbit.gatling'));
  assert.ok(bank.peek('magout'));
  assert.equal(bank.peek('hull.doorHit1')?.gain, 0.5);
  assert.deepEqual(
    new Set(files),
    new Set(['audio-v3/index', 'studio/index', 'audio-v3/effects', 'freesound/gritstep', 'studio/hull.doorHit1']),
  );
  assert.equal(await bank.buffer('hull.unknown'), undefined);
});

test('shared takes keep phase, the battle loop lifts on action and plays on into the boss', async () => {
  const { audio, load, files, voices, context } = studio();
  const score = new Score(load);
  score.cue('title');
  assert.deepEqual(files, []);
  score.unlock(audio);
  await score.ready();
  assert.equal(score.state().error, '');
  const [title, bridge] = voices;
  assert.equal(title?.buffer?.file, 'audio-v3/score');
  assert.equal(bridge?.buffer?.file, 'freesound/hum', "the owner's pick for the hum");
  assert.equal(title?.next?.gain.value, 0.58 * 0.72 * 0.5);
  assert.equal(bridge?.next?.gain.value, 0.47 * 0.4);
  context.currentTime = 2.5;
  score.cue('survey');
  await score.ready();
  assert.equal(title?.stopTime, undefined);
  assert.ok(bridge?.stopTime);
  assert.equal(voices.length, 3);
  context.currentTime = 3.383;
  score.cue('hunt');
  await score.ready();
  assert.equal(score.state().layers, 1);
  assert.equal(score.state().error, '');
  const [, , , hunt, vault] = voices;
  assert.ok(hunt && vault);
  assert.equal(hunt.buffer?.file, 'audio-v3/battle');
  assert.equal(hunt.startTime, 2.512 + 1);
  assert.equal(hunt.offset, 1);
  assert.equal(vault.startTime, context.currentTime + 0.012);
  assert.ok(title?.stopTime);
  // Mid-fade the squared normalized gains sum to one.
  const outgoing = title.next.gain.ramps.at(-9)![0] / (0.58 * 0.87 * 0.5);
  const incoming = hunt.next!.gain.ramps[7]![0] / (0.58 * 0.67 * 0.5);
  assert.ok(Math.abs(outgoing ** 2 + incoming ** 2 - 1) < 1e-9);
  context.currentTime = 4.35;
  score.fx('gatling');
  const shot = voices.at(-1)!;
  assert.equal(shot.buffer?.file, 'effects:rotary');
  assert.equal(shot.next?.next?.gain.value, 0.29 * (0.9 * TRIM.gatling!));
  const base = 0.58 * 0.67 * 0.5;
  assert.deepEqual(hunt.next?.gain.targets.slice(-2), [
    [base * 1.18, shot.startTime],
    [base, shot.startTime! + 2.1],
  ]);
  score.cue('bulwark');
  await score.ready();
  assert.equal(score.state().layers, 1);
  assert.equal(score.state().location, 'vault');
  assert.equal(vault.stopTime, undefined);
  assert.equal(hunt.stopTime, undefined);
  score.fx('roar');
  assert.equal(voices.at(-1)?.playbackRate.value, 0.68);
  score.fx('awakeCut');
  assert.ok(voices.at(-1)?.stopTime);
});

test('a cut during the attack holds the playing level before fading to zero', async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.cue('title');
  score.unlock(audio);
  await score.ready();
  const titleGain = voices[0]?.next?.gain;
  assert.ok(titleGain);
  const holds: number[] = [];
  Object.assign(titleGain, { cancelAndHoldAtTime: (time: number) => holds.push(time) });
  const previousRamps = titleGain.ramps.length;
  context.currentTime += 0.13;
  score.cue('bulwark');
  await score.ready();
  const cut = context.currentTime + 0.012;
  assert.deepEqual(holds, [cut]);
  assert.deepEqual(titleGain.ramps.slice(previousRamps), [[0, cut + 0.55]]);
  assert.ok(voices[0]!.stopTime! > cut + 0.55);
  assert.equal(score.state().layers, 1);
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
  assert.equal(voices[0]?.buffer?.file, 'effects:metalstep');
  assert.equal(voices[0]?.next?.pan.value, -0.16);
  assert.equal(voices[0]?.next?.next?.gain.value, mix.slots.metalstep.gain * Math.SQRT2 * 0.9 * (TRIM['step'] ?? 1));
  context.currentTime += 0.31;
  score.cue('survey');
  await score.ready();
  score.fx('step');
  assert.equal(voices.at(-1)?.buffer?.file, 'freesound/gritstep');
  assert.equal(voices.at(-1)?.next?.pan.value, 0.16);
  score.play('sentry-aim', 2);
  score.play('burst', 2);
  await settle();
  assert.deepEqual(
    voices.filter((src) => !src.loop).map((src) => src.startTime),
    [1.004, 1.314, 2.24, 2.36],
  );
});

test('a boss death cancels pending seeding and only high-priority sounds tolerate a 200 ms cold start', async () => {
  const { audio, load, context, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.fx('bwSeed');
  score.fx('bwDeath');
  score.fx('step');
  context.currentTime += 0.2;
  await score.ready();
  await settle();
  assert.deepEqual(
    voices.map((src) => src.buffer?.file),
    ['effects:death'],
  );
  assert.equal(voices[0]?.startTime, context.currentTime + 0.002);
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

test('cold playback retries one read and one corrupt decode, sharing the retry with warm-up', async () => {
  const { audio, load, files, labels, context, voices } = studio();
  let readFailures = 0,
    decodeFailures = 0;
  const decode = context.decodeAudioData.bind(context);
  context.decodeAudioData = (bytes) => {
    if (labels[new Uint8Array(bytes)[0]!] === 'effects:metalstep' && decodeFailures++ === 0) {
      return Promise.reject(Error('bad packet'));
    }
    return decode(bytes);
  };
  const score = new Score((id) => {
    if (id === 'audio-v3/index' && readFailures++ === 0) return Promise.reject(Error('lost request'));
    return load(id);
  });
  score.unlock(audio);
  score.fx('step');
  await score.ready();
  await settle();
  assert.equal(readFailures, 2);
  assert.equal(decodeFailures, 2);
  assert.equal(files.filter((id) => id === 'audio-v3/effects').length, 1);
  assert.deepEqual(
    voices.map((voice) => voice.buffer?.file),
    ['effects:metalstep'],
  );
  assert.equal(score.state().error, '');
});

test('a missing room does not silence music, and a later press restores it without restarting the music', async () => {
  const { audio, context, load, voices } = studio();
  let online = false,
    reads = 0;
  const score = new Score((id) => {
    if (id === 'audio-v3/rumble' && !online) {
      reads++;
      return Promise.reject(Error('lost room'));
    }
    return load(id);
  });
  score.cue('hunt');
  score.unlock(audio);
  await score.ready();
  assert.equal(reads, 2);
  assert.equal(score.state().layers, 1);
  assert.match(score.state().error, /lost room/);
  assert.equal(voices.length, 1);
  context.currentTime += 2;
  online = true;
  score.unlock(audio);
  await score.ready();
  assert.equal(voices.length, 2);
  assert.equal(voices.at(-1)?.buffer?.file, 'audio-v3/rumble');
  assert.equal(score.state().error, '');
  assert.equal(score.state().location, 'vault');
});

test('slow percussion joins a running pair in phase, then cannot leak into a skipped cue', async () => {
  for (const skip of [false, true]) {
    const { audio, context, load, voices } = studio();
    let allow!: () => void;
    const waiting = new Promise<void>((resolve) => {
      allow = resolve;
    });
    const score = new Score((name) => (name === 'audio-v3/drill' ? waiting.then(() => load(name)) : load(name)));
    score.cue('siege');
    score.unlock(audio);
    await settle();
    assert.equal(score.state().layers, 1);
    assert.equal(score.state().location, 'flats');
    const main = voices[0]!;
    context.currentTime += 0.9;
    if (skip) score.cue('title');
    allow();
    await score.ready();
    await settle();
    const percussion = voices.find((voice) => voice.buffer?.file === 'audio-v3/drill');
    if (skip) assert.equal(percussion, undefined);
    else {
      assert.ok(percussion);
      assert.equal(percussion.offset, main.offset! + percussion.startTime! - main.startTime!);
      assert.equal(score.state().layers, 2);
    }
  }
});

test('an interrupted suspend resolves to the most recent pause state', async () => {
  const { audio, context, load } = studio();
  let finish!: () => void;
  context.suspend = () =>
    new Promise<void>((resolve) => {
      finish = () => {
        context.state = 'suspended';
        resolve();
      };
    });
  const score = new Score(load);
  score.unlock(audio);
  score.pause(true);
  score.pause(false);
  finish();
  await settle();
  assert.equal(context.state, 'running');
  assert.equal(score.state().paused, false);
});

test('resuming a blurb reuses its buffer and the first render catches up with the caption', async () => {
  const { audio, context, voices, load } = studio();
  let renders = 0;
  Object.assign(context, {
    createBuffer(_channels: number, length: number, sampleRate: number) {
      renders++;
      context.currentTime += 0.0625;
      return { duration: length / sampleRate, getChannelData: () => new Float32Array(length) };
    },
  });
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  const line = { speaker: 'Iles', channel: 'radio', text: 'Four on the ground.', duration: 1.2 } as const;
  score.blurb(line, 0);
  assert.equal(voices.at(-1)?.offset, 0.0625);
  const first = voices.at(-1)?.buffer;
  score.blurb({ ...line }, 0.5);
  assert.equal(voices.at(-1)?.buffer, first);
  assert.equal(voices.at(-1)?.offset, 0.5);
  score.blurb({ ...line, channel: 'near' }, 0);
  assert.equal(renders, 2);
});

test('a slow main track lets ambience fill the gap while live', async () => {
  const { audio, load, voices } = studio();
  let allow!: () => void;
  const waiting = new Promise<void>((resolve) => {
    allow = resolve;
  });
  const score = new Score((name) => (name === 'audio-v3/battle' ? waiting.then(() => load(name)) : load(name)));
  score.cue('hunt');
  score.unlock(audio);
  await settle();
  await new Promise<void>((resolve) => setTimeout(resolve, 65));
  assert.equal(voices[0]?.buffer?.file, 'audio-v3/rumble');
  assert.equal(score.state().location, 'vault');
  allow();
  await score.ready();
  assert.equal(score.state().layers, 1);
});

test('pumps retains musical phase during combat and the ossuary leaves only the room', async () => {
  const { audio, load, voices, context } = studio();
  const score = new Score(load);
  score.cue('pumps');
  score.unlock(audio);
  await score.ready();
  assert.equal(score.state().layers, 1);
  const count = voices.length;
  for (const name of ['hunt', 'pumps']) {
    context.currentTime += 3;
    score.cue(name);
    await score.ready();
    assert.equal(voices.length, count);
    assert.equal(score.state().error, '');
  }
  context.currentTime += 3;
  score.cue('ossuary');
  await score.ready();
  assert.equal(score.state().layers, 0);
  assert.equal(score.state().location, 'vault');
  assert.equal(score.state().error, '');
  assert.equal(voices.filter((voice) => voice.stopTime !== undefined).length, 1);
});

function dialogueStudio() {
  const rig = studio();
  Object.assign(rig.context, {
    createBuffer(_channels: number, length: number, sampleRate: number) {
      const samples = new Float32Array(length);
      return { duration: length / sampleRate, getChannelData: () => samples };
    },
  });
  return rig;
}
const recording = {
  text: '[Radio static] Seek us. [Screech]',
  script: '*static* Seek us. *screeching*',
  channel: 'recording',
  speaker: 'Reyes',
  duration: 4.6,
} as const;

test('a muted speaker retains both recording effects on the dry bus, with pause, seek and cut', async () => {
  const { audio, load, context, voices, files } = dialogueStudio();
  const score = new Score(load);
  score.volume(1, 0);
  score.unlock(audio);
  await score.ready();
  assert.ok(!files.some((name) => name.startsWith('dialogue/')));
  score.blurb(recording, 0);
  await settle();
  const [speech, noise, cry] = voices;
  assert.equal(voices.length, 3);
  assert.equal(speech?.next?.next?.next?.gain.value, 0);
  assert.equal(noise?.next?.next?.next?.gain.value, 0.946);
  assert.equal(cry?.next?.next?.next, noise?.next?.next?.next);
  assert.equal(noise?.buffer?.file, 'dialogue/static');
  assert.equal(noise.startTime, speech?.startTime);
  assert.ok(Math.abs(cry.startTime! - (1 + 4.6 - 1.05)) < 1e-8);
  score.pause(true);
  score.pause(false);
  assert.equal(voices.length, 3);
  context.currentTime += 0.4;
  score.blurb(null, 0);
  assert.ok(cry.stopTime! < cry.startTime!);
  score.blurb(recording, 3.75);
  await settle();
  assert.equal(voices.length, 5);
  assert.equal(voices.at(-1)?.buffer?.file, 'dialogue/screech');
  assert.ok(Math.abs(voices.at(-1)!.offset! - 0.2) < 1e-8);
  assert.equal(files.filter((file) => file === 'dialogue/screech').length, 1);
});

test('interrupted decodes cannot revive a line and a late layer seeks to the shared clock', async () => {
  const { audio, load, context, voices } = dialogueStudio();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const score = new Score((name) => (name === 'dialogue/static' ? pending.then(() => load(name)) : load(name)));
  score.unlock(audio);
  await score.ready();
  score.blurb(recording, 0);
  await settle();
  score.blurb(null, 0);
  context.currentTime += 0.1;
  score.blurb(recording, 0);
  context.currentTime += 0.25;
  finish();
  await settle();
  const active = voices.filter((source) => source.buffer?.file === 'dialogue/static');
  assert.equal(active.length, 1);
  assert.equal(active[0]!.offset, 0.25);
});

test('a failed take can retry without silencing its partner or changing the score', async () => {
  const { audio, load, voices } = dialogueStudio();
  let attempts = 0;
  const score = new Score((name) =>
    name === 'dialogue/lattice' && ++attempts <= 2 ? Promise.reject(Error('cold')) : load(name),
  );
  score.unlock(audio);
  await score.ready();
  const line = { ...recording, script: 'Please *Lattice screeching and human scream*' };
  score.blurb(line, 0);
  await settle();
  assert.equal(voices.at(-1)?.buffer?.file, 'dialogue/scream');
  assert.equal(score.state().error, '');
  score.blurb(line, 0);
  await settle();
  assert.equal(attempts, 3);
  const monster = voices.find((voice) => voice.buffer?.file === 'dialogue/lattice');
  const human = voices.filter((voice) => voice.buffer?.file === 'dialogue/scream').at(-1);
  assert.ok(Math.abs(human!.startTime! - monster!.startTime! - 0.18) < 1e-8);
});
