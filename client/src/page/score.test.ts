import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArtName } from '../platform/art.ts';
import { AudioBank } from './audioBank.ts';
import { Score, type ScoreAudio } from './score.ts';
import { TRIM } from './scoreTables.ts';

const rate = 48_000;
const mix = {
  revision: 15,
  slots: {
    'orbit.breech0': { gain: 0.29, file: 'studio/orbit.breech0' },
    'orbit.roar': { gain: 0.79, file: 'studio/orbit.roar' },
    'orbit.metal0': { gain: 0.27, file: 'studio/orbit.metal0' },
    'orbit.dust1': { gain: 0.26, file: 'studio/orbit.dust1' },
    'orbit.bwSeed': { gain: 0.64, file: 'studio/orbit.bwSeed' },
    'orbit.bwDeath': { gain: 0.67, file: 'studio/orbit.bwDeath' },
    magout: { gain: 0.37, file: 'studio/magout' },
    engine: { gain: 0.4, file: 'studio/engine' },
    'orbit.score.title.0': { gain: 0.87, file: 'studio/orbit.score.title.0', loop: 38.4 },
    'orbit.score.hunt.0': { gain: 0.87, file: 'studio/orbit.score.hunt.0', loop: 38.4 },
    'orbit.score.hunt.1': { gain: 0.87, file: 'studio/orbit.score.hunt.1', loop: 38.4 },
    'orbit.score.bulwark.0': { gain: 0.87, file: 'studio/orbit.score.bulwark.0', loop: 38.4 },
    'orbit.score.bulwark.1': { gain: 0.87, file: 'studio/orbit.score.bulwark.1', loop: 38.4 },
    'orbit.room.bridge': { gain: 0.59, file: 'studio/orbit.room.bridge', loop: 25.6 },
    'orbit.room.flats': { gain: 0.59, file: 'studio/orbit.room.flats', loop: 25.6 },
    'orbit.room.vault': { gain: 0.59, file: 'studio/orbit.room.vault', loop: 25.6 },
  },
  routes: {
    'orbit.score.survey.0': { slot: 'orbit.score.title.0' },
    'orbit.roar': { slot: 'orbit.roar', rate: 0.68 },
    'sentry-aim': { slot: null },
    'panther.idle': { slot: 'engine', gain: 0.72, rate: 0.72 },
    rotary: { slot: 'orbit.breech0' },
    burst: { slot: 'orbit.breech0', sequence: 'pair' },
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
  buffer?: { file: ArtName };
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
  const decoded: ArtName[] = [];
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
      const file = files[new Uint8Array(bytes)[0]!]!;
      decoded.push(file);
      const duration = file.startsWith('studio/orbit.score.') ? 38.4 : file.startsWith('studio/orbit.room.') ? 25.6 : 1;
      const length = Math.round(duration * rate);
      return Promise.resolve({ file, duration, length, sampleRate: rate, numberOfChannels: 2 });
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
    if (name === 'studio/index') return Promise.resolve(manifest(mix));
    return Promise.resolve(Uint8Array.of(files.length - 1).buffer);
  }
  return { load, files, voices, decoded, context, audio: context as unknown as ScoreAudio };
}

const manifest = (data: unknown) => new TextEncoder().encode(JSON.stringify(data)).buffer;
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test('aliases share one decode, inherit final levels once and respect intentional silence', async () => {
  const { audio, load, files, decoded } = studio();
  const bank = new AudioBank(audio, load);
  const [first, alias, adjusted] = await Promise.all(
    ['orbit.breech0', 'rotary', 'panther.idle'].map((id) => bank.buffer(id)),
  );
  assert.ok(first);
  assert.equal(first.buffer, alias?.buffer);
  assert.equal(first.gain, mix.slots['orbit.breech0'].gain);
  assert.equal(adjusted?.gain, 0.4 * 0.72);
  assert.equal(adjusted?.rate, 0.72);
  for (const id of ['sentry-aim', 'unknown', 'constructor', '__proto__']) {
    assert.equal(await bank.buffer(id), undefined);
    assert.deepEqual(await bank.strikes(id), []);
  }
  assert.deepEqual(files, ['studio/index', 'studio/orbit.breech0', 'studio/engine']);
  assert.equal(decoded.length, 2);
});

test('a stale manifest and a failed individual file can be retried independently', async () => {
  const { audio, load, files } = studio();
  let stale = true;
  let offline = true;
  const bank = new AudioBank(audio, (name) => {
    if (stale && name === 'studio/index') {
      stale = false;
      return Promise.resolve(manifest({ ...mix, revision: 3 }));
    }
    if (offline && name === 'studio/magout') {
      offline = false;
      return Promise.reject(Error('offline'));
    }
    return load(name);
  });
  await assert.rejects(bank.buffer('magout'), /Expected the v15 mix/);
  await assert.rejects(bank.buffer('magout'), /offline/);
  assert.equal(bank.count, 0);
  assert.ok(await bank.buffer('orbit.score.title.0'));
  assert.ok(await bank.buffer('magout'));
  assert.equal(files.filter((name) => name === 'studio/index').length, 1);
});

test('bank rejects a truncated timed recording and a file outside the studio catalog', async () => {
  const { audio, load, files } = studio();
  const slots = {
    badLength: { file: 'studio/orbit.score.title.0', gain: 1, loop: 38.6 },
    badPath: { file: 'raum/court', gain: 1 },
  };
  const bank = new AudioBank(audio, (name) =>
    name === 'studio/index' ? Promise.resolve(manifest({ ...mix, slots })) : load(name),
  );
  await assert.rejects(bank.buffer('badLength'), /Wrong length for timed sound/);
  await assert.rejects(bank.buffer('badPath'), /Unknown studio sound/);
  assert.equal(bank.count, 0);
  assert.deepEqual(files, ['studio/orbit.score.title.0']);
});

test('seven recent loops stay decoded, aliases expire together and warm effects survive eviction', async () => {
  const { audio, load, files } = studio();
  const bank = new AudioBank(audio, load);
  await bank.warm();
  const effects = bank.count;
  assert.ok(bank.peek('orbit.breech0'));
  assert.ok(files.every((name) => !name.includes('.room.') && !name.includes('.score.')));
  const title = await bank.buffer('orbit.score.title.0');
  assert.ok(title);
  assert.equal((await bank.buffer('orbit.score.survey.0'))?.buffer, title.buffer);
  for (const [key, slot] of Object.entries(mix.slots)) {
    if ('loop' in slot && key !== 'orbit.score.title.0') await bank.buffer(key);
  }
  assert.equal(bank.count, effects + 7);
  assert.equal(bank.peek('orbit.score.title.0'), undefined);
  assert.equal(bank.peek('orbit.score.survey.0'), undefined);
  assert.ok(bank.peek('orbit.breech0'));
  assert.notEqual((await bank.buffer('orbit.score.survey.0'))?.buffer, title.buffer);
  assert.equal(bank.count, effects + 7);
});

test('shared takes keep phase, combat stems enter on the sixteenth and both crossfade on a boss cut', async () => {
  const { audio, load, files, voices, context } = studio();
  const score = new Score(load);
  score.cue('title');
  assert.deepEqual(files, []);
  score.unlock(audio);
  await score.ready();
  assert.equal(score.state().error, '');
  assert.deepEqual(
    voices.map((src) => src.loopEnd),
    [38.4, 25.6],
  );
  const [title, bridge] = voices;
  assert.equal(title?.next?.gain.value, 0.65 * 0.72 * 0.87);
  assert.equal(bridge?.next?.gain.value, 0.42 * 0.59);
  context.currentTime = 2.5;
  score.cue('survey');
  await score.ready();
  assert.equal(title?.stopTime, undefined);
  assert.ok(bridge?.stopTime);
  assert.equal(voices.length, 3);
  context.currentTime = 3.383;
  score.cue('hunt');
  await score.ready();
  assert.equal(score.state().layers, 2);
  const [, , , hunt, vault, rhythm] = voices;
  assert.ok(hunt && vault && rhythm);
  assert.equal(hunt.startTime, 2.512 + 1);
  assert.equal(hunt.offset, 1);
  assert.equal(rhythm.startTime, hunt.startTime);
  assert.equal(rhythm.offset, hunt.offset);
  assert.equal(vault.startTime, context.currentTime + 0.012);
  assert.ok(title?.stopTime);
  // Mid-fade the squared normalized gains sum to one.
  const outgoing = title.next.gain.ramps.at(-9)![0] / (0.65 * 0.87 * 0.87);
  const incoming = hunt.next!.gain.ramps[7]![0] / (0.65 * 0.67 * 0.87);
  assert.ok(Math.abs(outgoing ** 2 + incoming ** 2 - 1) < 1e-9);
  context.currentTime = 4.35;
  score.fx('gatling');
  const shot = voices.at(-1)!;
  assert.equal(shot.buffer?.file, 'studio/orbit.breech0');
  assert.equal(shot.next?.next?.gain.value, 0.29 * (0.9 * TRIM.gatling!));
  const base = 0.35 * 0.87;
  assert.deepEqual(rhythm.next?.gain.targets.slice(-2), [
    [base * 1.32, shot.startTime],
    [base * 0.21, shot.startTime! + 2.15],
  ]);
  assert.deepEqual(hunt.next?.gain.targets, []);
  score.cue('bulwark');
  await score.ready();
  assert.equal(score.state().layers, 2);
  assert.equal(score.state().location, 'vault');
  assert.equal(vault.stopTime, undefined);
  assert.ok(hunt.stopTime && rhythm.stopTime);
  assert.equal(voices.at(-1)?.offset, 0);
  assert.equal(voices.at(-1)?.startTime, context.currentTime + 0.012);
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
  assert.deepEqual(titleGain.ramps.slice(previousRamps), [[0, cut + 0.8]]);
  assert.ok(voices[0]!.stopTime! > cut + 0.8);
  assert.equal(score.state().layers, 2);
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
  assert.equal(voices[0]?.buffer?.file, 'studio/orbit.metal0');
  assert.equal(voices[0]?.next?.pan.value, -0.12);
  context.currentTime += 0.31;
  score.cue('survey');
  await score.ready();
  score.fx('step');
  assert.equal(voices.at(-1)?.buffer?.file, 'studio/orbit.dust1');
  assert.equal(voices.at(-1)?.next?.pan.value, 0.12);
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
    ['studio/orbit.bwDeath'],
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
    assert.equal(voices.length, cancel === 'skip' ? 3 : 2, cancel);
    assert.equal(score.state().effects, 0);
    assert.equal(score.state().error, '');
  }
});

test('cold playback retries one read and one corrupt decode, sharing the retry with warm-up', async () => {
  const { audio, load, files, context, voices } = studio();
  let readFailures = 0,
    decodeFailures = 0;
  const decode = context.decodeAudioData.bind(context);
  context.decodeAudioData = (bytes) => {
    if (files[new Uint8Array(bytes)[0]!] === 'studio/orbit.metal0' && decodeFailures++ === 0) {
      return Promise.reject(Error('bad packet'));
    }
    return decode(bytes);
  };
  const score = new Score((id) => {
    if (id === 'studio/index' && readFailures++ === 0) return Promise.reject(Error('lost request'));
    return load(id);
  });
  score.unlock(audio);
  score.fx('step');
  await score.ready();
  await settle();
  assert.equal(readFailures, 2);
  assert.equal(decodeFailures, 2);
  assert.equal(files.filter((id) => id === 'studio/orbit.metal0').length, 2);
  assert.deepEqual(
    voices.map((voice) => voice.buffer?.file),
    ['studio/orbit.metal0'],
  );
  assert.equal(score.state().error, '');
});

test('a missing room does not silence music, and a later press restores it without restarting the music', async () => {
  const { audio, context, load, voices } = studio();
  let online = false,
    reads = 0;
  const score = new Score((id) => {
    if (id === 'studio/orbit.room.vault' && !online) {
      reads++;
      return Promise.reject(Error('lost room'));
    }
    return load(id);
  });
  score.cue('hunt');
  score.unlock(audio);
  await score.ready();
  assert.equal(reads, 2);
  assert.equal(score.state().layers, 2);
  assert.match(score.state().error, /lost room/);
  assert.equal(voices.length, 2);
  context.currentTime += 2;
  online = true;
  score.unlock(audio);
  await score.ready();
  assert.equal(voices.length, 3);
  assert.equal(voices.at(-1)?.buffer?.file, 'studio/orbit.room.vault');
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
    const score = new Score((name) =>
      name === 'studio/orbit.score.hunt.1' ? waiting.then(() => load(name)) : load(name),
    );
    score.cue('hunt');
    score.unlock(audio);
    await settle();
    assert.equal(score.state().layers, 1);
    assert.equal(score.state().location, 'vault');
    const main = voices[0]!;
    context.currentTime += 0.9;
    if (skip) score.cue('title');
    allow();
    await score.ready();
    await settle();
    const percussion = voices.find((voice) => voice.buffer?.file === 'studio/orbit.score.hunt.1');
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
  const score = new Score((name) =>
    name === 'studio/orbit.score.hunt.0' ? waiting.then(() => load(name)) : load(name),
  );
  score.cue('hunt');
  score.unlock(audio);
  await settle();
  await new Promise<void>((resolve) => setTimeout(resolve, 65));
  assert.equal(voices[0]?.buffer?.file, 'studio/orbit.room.vault');
  assert.equal(score.state().location, 'vault');
  allow();
  await score.ready();
  assert.equal(score.state().layers, 2);
});

test('pumps retains musical phase during combat and the ossuary leaves only the room', async () => {
  const { audio, load, voices, context } = studio();
  const score = new Score(load);
  score.cue('pumps');
  score.unlock(audio);
  await score.ready();
  assert.equal(score.state().layers, 2);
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
  assert.equal(voices.filter((voice) => voice.stopTime !== undefined).length, 2);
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
