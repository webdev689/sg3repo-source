import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { AudioBank, loadEarly, MOMENT } from './audioBank.ts';
import { Score } from './score.ts';
import { wire } from './scoreMixer.ts';
import { manifest, mix, studio } from './scoreForTests.ts';
import { BAR, EFFECTS_LIFT, FIGHT_LEVEL, RELOAD_LEVEL, STEP_LEVEL, trimOf } from './scoreTables.ts';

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
    new Set(files.filter((file) => !MOMENT.test(file.replace('freesound/', '')))),
    new Set(['audio-v3/index', 'studio/index', 'audio-v3/effects', 'freesound/gritstep', 'freesound/hull.doorHit1']),
  );
  assert.ok(bank.peek('fight.near'), 'a moment no rule sends a sound for');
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
  assert.ok(title?.stopTime);
  assert.ok(bridge?.stopTime);
  const survey = voices[2]!;
  assert.equal(survey.buffer?.file, 'audio-v3/theme-survey');
  assert.equal(voices.length, 4);
  // The fake parameter records the entire envelope. At 3.383 s the opening
  // fade has settled and the final bar's fade has not started yet.
  survey.next!.gain.value = survey.next!.gain.ramps[15]![0];
  context.currentTime = 3.383;
  score.cue('hunt');
  await score.ready();
  assert.equal(score.state().layers, 1);
  assert.equal(score.state().error, '');
  const [, , , , hunt, vault] = voices;
  assert.ok(hunt && vault);
  assert.equal(hunt.buffer?.file, 'audio-v3/battle');
  assert.equal(hunt.startTime, 2.512 + 1);
  assert.equal(hunt.offset, 1);
  assert.equal(vault.startTime, context.currentTime + 0.012);
  assert.ok(survey.stopTime);
  // Mid-fade the squared normalized gains sum to one.
  const outgoing = survey.next!.gain.ramps.at(-9)![0] / (0.58 * 0.56 * 0.5);
  const incoming = hunt.next!.gain.ramps[7]![0] / (0.58 * 0.67 * 0.5);
  assert.ok(Math.abs(outgoing ** 2 + incoming ** 2 - 1) < 1e-9);
  context.currentTime = 4.35;
  score.fx('gatling');
  const shot = voices.at(-1)!;
  assert.equal(shot.buffer?.file, 'effects:rotary');
  // Levelled by the rule, not by its take's gain in the mix: the rotary's +6 dB trim no longer lifts it over the rest.
  assert.ok(Math.abs(shot.next!.next!.gain.value - FIGHT_LEVEL * EFFECTS_LIFT * (0.9 * trimOf('gatling'))) < 1e-6);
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
  score.cue('wreck');
  await score.ready();
  const cut = context.currentTime + 0.012;
  assert.deepEqual(holds, [cut]);
  assert.deepEqual(titleGain.ramps.slice(previousRamps), [[0, cut + 0.71]]);
  assert.ok(voices[0]!.stopTime! > cut + 0.71);
  assert.equal(score.state().layers, 1);
});

test("the owner's turn-down of gear rustle holds under the rule, where a gun's and a reload's do not", async () => {
  const { audio, load } = studio();
  const bank = new AudioBank(audio, load);
  const [cloth, rifle, reload] = await Promise.all([
    bank.buffer('cloth'),
    bank.buffer('orbit.auto'),
    bank.buffer('orbit.reloadCrimson'),
  ]);
  assert.ok(Math.abs(cloth!.route! - 10 ** (-11 / 20)) < 1e-9);
  assert.equal(rifle?.route, 1);
  assert.equal(reload?.route, 1);
});

test("a reload plays at its own share of the rule's level", async () => {
  const { audio, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  score.fx('reloadCrimson');
  score.fx('cloth');
  const [reload, rustle] = voices;
  assert.equal(reload?.buffer, rustle?.buffer);
  const ratio = reload!.next!.next!.gain.value / trimOf('reloadCrimson') / rustle!.next!.next!.gain.value;
  assert.ok(Math.abs(ratio - (RELOAD_LEVEL / FIGHT_LEVEL) * 10 ** (11 / 20)) < 1e-6);
});

test('a footstep recorded loud plays under a rifle recorded quiet, whatever their takes are set to in the mix', async () => {
  const { audio, load, voices } = studio({ 'effects:metalstep': 0.8, 'effects:rotary': 0.05 });
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  score.fx('step');
  score.fx('auto');
  const [step, shot] = voices;
  // The step is mono, turned up by the 3 dB its centred panner takes back.
  const heard = (voice: typeof step, recorded: number, channels: number) =>
    (voice!.next!.next!.gain.value * recorded) / (channels === 1 ? Math.SQRT2 : 1);
  const [stepped, fired] = [heard(step, 0.8, 1), heard(shot, 0.05, 2)];
  assert.ok(Math.abs(stepped / fired - STEP_LEVEL / FIGHT_LEVEL) < 1e-6);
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
  // A footstep plays at a third of the rule's level, under every other sound's half as loud again.
  const stepped = STEP_LEVEL * EFFECTS_LIFT * Math.SQRT2 * 0.9 * trimOf('step');
  assert.ok(Math.abs(voices[0].next.next!.gain.value - stepped) < 1e-6);
  context.currentTime += 0.31;
  score.cue('survey');
  await score.ready();
  score.fx('step');
  assert.equal(voices.at(-1)?.buffer?.file, 'freesound/gritstep');
  assert.equal(voices.at(-1)?.next?.pan.value, 0.16);
  await settle();
  assert.deepEqual(
    voices
      .filter((src) => ['effects:metalstep', 'freesound/gritstep'].includes(src.buffer?.file ?? ''))
      .map((src) => src.startTime),
    [1.004, 1.314],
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

test('after a skirmish the sky starts over on the battle’s bar line, and a new fight before it rejoins in time', async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.cue('siege');
  await score.ready();
  const first = voices.find((voice) => voice.buffer?.file === 'audio-v3/battle')!.startTime!;
  context.currentTime += 3;
  let before = voices.length;
  score.cue('sky');
  await score.ready();
  const sky = voices.slice(before).find((voice) => voice.buffer?.file === 'audio-v3/theme-sky')!;
  assert.equal(sky.offset, 0);
  assert.ok(Math.abs(sky.startTime! - (first + 2 * BAR)) < 1e-9, `${sky.startTime} after ${first}`);
  context.currentTime += 0.5;
  before = voices.length;
  score.cue('siege');
  await score.ready();
  for (const voice of voices.slice(before)) {
    if (!/battle|drill/.test(voice.buffer!.file)) continue;
    assert.ok(voice.offset! >= 0, `${voice.buffer!.file} from ${voice.offset}`);
    const beat = (voice.startTime! - voice.offset! - first) / BAR;
    assert.ok(Math.abs(beat - Math.round(beat)) < 1e-6, `${voice.buffer!.file} is ${beat} bars in`);
  }
  assert.equal(score.state().error, '');
});

test('a passage starts its piece on the bar line of the fight before it, and at once out of silence', async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  const play = async (name: string) => {
    context.currentTime += 3.1;
    const before = voices.length;
    score.cue(name);
    await score.ready();
    return voices.slice(before).find((voice) => voice.offset === 0 && !voice.loop)?.startTime ?? NaN;
  };
  await play('hunt');
  const first = voices.find((voice) => voice.buffer?.file.startsWith('audio-v3/'))!.startTime!;
  for (const name of ['pumps', 'quarantine']) {
    const bars = ((await play(name)) - first) / BAR;
    assert.ok(Math.abs(bars - Math.round(bars)) < 1e-6, `${name} is ${bars} bars in`);
  }
  await play('triage');
  assert.ok((await play('pumps')) - context.currentTime < 0.22);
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
  assert.ok(!files.some((name) => name.startsWith('freesound/dialogue.')));
  score.blurb(recording, 0);
  await settle();
  const [speech, noise, cry] = voices;
  assert.equal(voices.length, 3);
  assert.equal(speech?.next?.next?.next?.gain.value, 0);
  assert.equal(noise?.next?.next?.next?.gain.value, 0.946);
  assert.equal(cry?.next?.next?.next, noise?.next?.next?.next);
  assert.equal(noise?.buffer?.file, 'freesound/dialogue.static');
  assert.equal(noise.startTime, speech?.startTime);
  assert.ok(Math.abs(cry.startTime! - (1 + 4.6 - 0.76)) < 1e-8);
  score.pause(true);
  score.pause(false);
  assert.equal(voices.length, 3);
  context.currentTime += 0.4;
  score.blurb(null, 0);
  assert.ok(cry.stopTime! < cry.startTime!);
  score.blurb(recording, 4.04);
  await settle();
  assert.equal(voices.length, 5);
  assert.equal(voices.at(-1)?.buffer?.file, 'freesound/dialogue.screech');
  assert.ok(Math.abs(voices.at(-1)!.offset! - 0.2) < 1e-8);
  assert.equal(files.filter((file) => file === 'freesound/dialogue.screech').length, 1);
});

test('interrupted decodes cannot revive a line and a late layer seeks to the shared clock', async () => {
  const { audio, load, context, voices } = dialogueStudio();
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const score = new Score((name) =>
    name === 'freesound/dialogue.static' ? pending.then(() => load(name)) : load(name),
  );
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
  const active = voices.filter((source) => source.buffer?.file === 'freesound/dialogue.static');
  assert.equal(active.length, 1);
  assert.equal(active[0]!.offset, 0.25);
});

test('a failed take can retry without silencing its partner or changing the score', async () => {
  const { audio, load, voices } = dialogueStudio();
  let attempts = 0;
  const score = new Score((name) =>
    name === 'freesound/dialogue.lattice' && ++attempts <= 2 ? Promise.reject(Error('cold')) : load(name),
  );
  score.unlock(audio);
  await score.ready();
  const line = { ...recording, script: 'Please *Lattice screeching and human scream*' };
  score.blurb(line, 0);
  await settle();
  assert.equal(voices.at(-1)?.buffer?.file, 'freesound/dialogue.scream');
  assert.equal(score.state().error, '');
  score.blurb(line, 0);
  await settle();
  assert.equal(attempts, 3);
  const monster = voices.find((voice) => voice.buffer?.file === 'freesound/dialogue.lattice');
  const human = voices.filter((voice) => voice.buffer?.file === 'freesound/dialogue.scream').at(-1);
  assert.ok(Math.abs(human!.startTime! - monster!.startTime! - 0.18) < 1e-8);
});

test('a distant Dorset volley uses the same rifle, lower gain and independent cooldown', async () => {
  const { audio, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  score.fx('dorsetShot', 0.7);
  score.fx('auto');
  score.fx('dorsetShot', -0.7);
  score.fx('dorsetReload', -0.2);
  assert.equal(voices.length, 3);
  assert.equal(voices[0]?.buffer, voices[1]?.buffer);
  assert.equal(voices[0]?.next?.pan.value, 0.7);
  assert.ok(voices[0].next.next!.gain.value < voices[1]!.next!.next!.gain.value);
  assert.equal(voices[2]?.buffer?.file, 'effects:magin');
});

function foleyBank(): ArrayBuffer {
  const takes = {
    reach: [200, 0, 200, 0, 0, 0, 0, 0, 0],
    interrupt: [200, 400, 400, 400, 400, 400, 400, 400, 400],
  };
  const index = JSON.stringify({ takes, contacts: {} });
  const count = index.length + (index.length % 2);
  const pack = new ArrayBuffer(4 + count + 1200);
  new DataView(pack).setUint32(0, count, true);
  new Uint8Array(pack, 4).set(new TextEncoder().encode(index.padEnd(count)));
  const pcm = new Int16Array(pack, 4 + count);
  pcm[0] = 12300;
  pcm[200] = 12300 ^ -23400;
  pcm[400] = 321;
  return new Uint8Array(deflateSync(new Uint8Array(pack))).buffer;
}

test('a finish fades its own long take, keeps the adjacent soldier audible and cuts all on exit', async () => {
  const { audio, context, load, voices } = studio();
  let reads = 0;
  const samples: Float32Array[] = [];
  let ready!: () => void;
  const decoded = new Promise<void>((resolve) => {
    ready = resolve;
  });
  Object.assign(context, {
    createBuffer: (channels: number, n: number, rate: number) => {
      const pcm = new Float32Array(n);
      samples.push(pcm);
      if (samples.length === 2) ready();
      return { numberOfChannels: channels, duration: n / rate, getChannelData: () => pcm };
    },
  });
  const score = new Score((key) => {
    if (key !== 'mission/aftermath/foley') return load(key);
    return ++reads === 1 ? Promise.resolve(new ArrayBuffer(0)) : Promise.resolve(foleyBank());
  });
  score.unlock(audio);
  await score.ready();
  assert.equal(reads, 0);
  const shot = { actor: 6, take: 'reach', direction: 0, at: [-3, -4], gain: 0.45 } as const;
  score.aftermath('prepare');
  score.aftermath(shot);
  score.aftermath({ ...shot, direction: 1, actor: 7 });
  await decoded;
  await settle();
  assert.equal(reads, 2);
  assert.equal(samples[0]?.[0], 12300 / 32768);
  assert.equal(samples[1]?.[0], -23400 / 32768);
  assert.equal(voices.length, 2);
  // One level for both directions of the take, by the louder: the quieter keeps its recorded difference.
  const level = 0.45 * (0.3 / (23400 / 32768)) * FIGHT_LEVEL * EFFECTS_LIFT * Math.SQRT2 * 0.9;
  for (const voice of voices) assert.ok(Math.abs(voice.next!.next!.gain.value - level) < 1e-6);
  assert.deepEqual([voices[0]!.next!.positionX.value, voices[0]!.next!.positionZ.value], [-3, -4]);
  context.currentTime += 0.1;
  score.aftermath({ ...shot, take: 'interrupt' });
  await settle();
  assert.equal(voices.length, 3);
  assert.ok(voices[0]?.stopTime);
  assert.equal(voices[1]?.stopTime, undefined);
  assert.equal(samples[2]?.[0], 321 / 32768);
  // These two rounds match each other but not the older cue of actor 7.
  score.aftermath({ ...shot, direction: 1, actor: 8 });
  score.aftermath({ ...shot, direction: 1, actor: 9 });
  await settle();
  assert.equal(voices.length, 4);
  assert.equal(voices[1]?.buffer, voices[3]?.buffer);
  score.aftermath({ ...shot, actor: 10 });
  score.aftermath(null);
  await settle();
  assert.equal(score.state().effects, 0);
  assert.equal(voices.length, 4);
  assert.ok(voices[1]?.stopTime);
  assert.ok(voices[2]?.stopTime);
});

test("a gun's reload sounds, and its next shot cuts it", async () => {
  const { audio, load, voices, context } = studio();
  const header = new TextEncoder().encode(
    JSON.stringify({
      takes: { bolt: [0, 1] },
      events: { reloadOracle0: [['bolt', 200, 1, 1]], fireOracle0: [['bolt', 0, 1, 1]] },
    }),
  );
  const sheet = new ArrayBuffer(6 + header.length);
  new DataView(sheet).setUint32(0, header.length, true);
  new Uint8Array(sheet, 4).set(header);
  Object.assign(context, { createBuffer: () => ({ getChannelData: () => new Float32Array(1) }) });
  const score = new Score((name) => (name === 'mission/arms/cues' ? Promise.resolve(sheet) : load(name)));
  score.unlock(audio);
  await score.ready();
  const before = voices.length;
  score.fx('reloadOracle0');
  await settle();
  assert.equal(voices.length, before + 1);
  context.currentTime += 0.3;
  score.fx('fireOracle0');
  await settle();
  assert.ok(voices[before]?.stopTime);
  assert.equal(voices.length, before + 2);
});

test('the first sounds start downloading as the page opens, and each is fetched once', async () => {
  const { audio, load, files } = studio();
  const score = new Score(loadEarly(load));
  assert.deepEqual(
    files,
    [
      'audio-v3/index',
      'audio-v3/effects',
      'audio-v3/theme-title',
      'freesound/hum',
      'audio-v3/thruster',
      'studio/index',
      'freesound/survey.room',
    ],
    'asked before any press',
  );
  score.unlock(audio);
  await score.ready();
  for (const name of ['audio-v3/index', 'audio-v3/effects'] as const)
    assert.equal(files.filter((file) => file === name).length, 1, name);
});

test('the relay lift keeps cold contact sounds, and a retry cuts the rifle section only', async () => {
  const { audio, load, voices, context } = dialogueStudio();
  const score = new Score(load);
  score.cue('sky');
  score.unlock(audio);
  score.fx('dorsetShot', 0.42);
  score.cue('siege');
  await score.ready();
  const round = voices.find((src) => src.buffer?.file === 'effects:rotary');
  assert.ok(round);
  score.fx('dorsetReload');
  score.fx('auto');
  const own = voices.at(-1)!;
  const latch = voices.at(-2)!;
  assert.equal(latch.buffer?.file, 'effects:magin');
  const dry = own.next!.next!.next!;
  const rifles = round.next!.next!.next!;
  const field = rifles.next!;
  assert.equal(field.next, dry);
  score.blurb({ speaker: 'Venn', channel: 'radio', text: 'Get down!', duration: 2 }, 0.5);
  assert.deepEqual(field.gain.targets.at(-2), [0.81, 1]);
  assert.deepEqual(rifles.gain.targets.at(-2), [0.36, 1]);
  assert.deepEqual(field.gain.targets.at(-1), [1, 2.5]);
  assert.deepEqual(dry.gain.targets, []);
  context.currentTime = 1.4;
  score.volume(1, 0);
  assert.deepEqual(rifles.gain.targets.at(-1), [1, 1.4]);
  assert.deepEqual(field.gain.targets.at(-1), [1, 1.4]);
  score.volume(1, 1);
  assert.deepEqual(field.gain.targets.at(-2), [0.81, 1.4]);
  score.blurb(null, 0);
  assert.deepEqual(field.gain.targets.at(-1), [1, 1.4]);
  score.aftermath(null);
  assert.ok(round.stopTime);
  assert.ok(latch.stopTime);
  assert.equal(own.stopTime, undefined);
  assert.equal(score.state().effects, 1);
  score.fx('dorsetShot');
  assert.equal(score.state().effects, 2);
});

test('device gains leave rescue, dialogue and field automation independent', () => {
  const { audio } = studio();
  const buses = wire(audio, 0.75, 0.4, { music: 0.5, effects: 0, ambience: 0.2 });
  assert.equal(buses.effects.gain.value, 0);
  assert.equal(buses.speech.gain.value, 0.4);
  assert.equal(buses.home.gain.value, 0.275);
  assert.equal(buses.music.gain.value, 0.5);
  assert.equal(buses.roomBus.gain.value, 0.2);
  for (const bus of [buses.field, buses.rifles, buses.environment, buses.focus, buses.score])
    assert.equal(bus.gain.value, 1);
});

test('device mix survives unlock and live updates without changing authored score automation', async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.volume(0.75, 0.4, { music: 0.2, effects: 0.1, ambience: 0 });
  score.cue('title');
  score.unlock(audio);
  await score.ready();
  const scoreBus = voices[0]?.next?.next;
  const music = scoreBus?.next;
  const room = voices[1]?.next?.next;
  assert.ok(music && room && scoreBus);
  assert.equal(music.next, room.next, 'both channels still pass through the rescue blast envelope');
  assert.equal(music.gain.value, 0.2);
  assert.equal(room.gain.value, 0);
  assert.equal(scoreBus.gain.value, 1);
  const time = context.currentTime;
  score.volume(0.2, 0.15, { music: 0, ambience: 0.45, effects: 0.72 });
  assert.deepEqual(music.gain.targets.at(-1), [0, time]);
  assert.deepEqual(room.gain.targets.at(-1), [0.45, time]);
  score.volume(0.78, 1, {});
  assert.deepEqual(music.gain.targets.at(-1), [1, time]);
  assert.deepEqual(room.gain.targets.at(-1), [1, time]);
  assert.equal(voices.length, 2);
});
