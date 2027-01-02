import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ArtNotLoaded } from '../platform/fetchArt.ts';
import { gainOf, MUSIC, soundOf, takesOf } from '../platform/soundSheet.ts';
import { AudioBank, loadEarly, retryAudio } from './audioBank.ts';
import { Score } from './score.ts';
import { wire } from './scoreMixer.ts';
import { manifest, mix, studio } from './scoreForTests.ts';
import { BAR } from './scoreTables.ts';

/** The gain the sheet's sound `name` plays a stereo take recorded at the rule's own level at. */
const levelOf = (name: string) => gainOf(soundOf(name).level);
const music = (name: string) => gainOf(MUSIC[name]!.level!);
const near = (value: number | undefined, wanted: number) =>
  assert.ok(Math.abs(value! - wanted) < 1e-6, `${value}, not ${wanted}`);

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
  for (const id of ['sentry-aim', 'album/unknown', 'unknown', 'constructor', '__proto__']) {
    assert.equal(await bank.buffer(id), undefined);
  }
  assert.deepEqual(files, ['audio-v3/index', 'audio-v3/effects', 'audio-v3/engine']);
  assert.equal(decoded.length, 2);
});

test("the owner's pick plays its own file: a sound's at the sheet's level, a room's once for the mix's aliases", async () => {
  const { audio, load, files, decoded } = studio();
  const bank = new AudioBank(audio, load);
  assert.equal((await bank.buffer('heal.patch'))?.gain, 1);
  const [own, alias] = await Promise.all(['hum', 'orbit.room.bridge'].map((id) => bank.buffer(id)));
  assert.equal(own?.buffer, alias?.buffer);
  assert.equal(alias?.gain, mix.slots.hum.gain);
  assert.deepEqual(decoded, ['freesound/heal.patch', 'freesound/hum']);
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
  assert.ok(await bank.buffer('album/title'));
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
  assert.ok(bank.peek('ballistic'));
  assert.ok(bank.peek('magout'));
  assert.ok(bank.peek('hull.doorHit1'));
  assert.deepEqual(
    new Set(files.filter((file) => !file.startsWith('freesound/'))),
    new Set(['audio-v3/index', 'studio/index', 'audio-v3/effects', 'axis/pressure', 'axis/front', 'sfx-01/bank']),
  );
  assert.ok(bank.peek('fight.near') && bank.peek('step.flats'));
  assert.ok(!files.some((file) => file.startsWith('freesound/menu.')), 'the menus play on their own context');
  assert.equal(await bank.buffer('hull.unknown'), undefined);
});

test('the bridge hum recedes under the vessel theme and returns for the Foundries without restarting', async () => {
  const { audio, load, voices, context } = studio();
  const score = new Score(load);
  score.cue('elegy');
  score.unlock(audio);
  await score.ready();
  const hum = voices.find((voice) => voice.buffer?.file === 'freesound/hum');
  assert.ok(hum);
  const room = gainOf(-6.56) * 0.4;
  near(hum.next?.gain.value, room);
  context.currentTime = 42;
  score.cue('vessel');
  await score.ready();
  near(hum.next?.gain.value, room * gainOf(-5.5));
  context.currentTime = 55;
  score.cue('terms');
  await score.ready();
  near(hum.next?.gain.value, room);
  assert.equal(voices.filter((voice) => voice.buffer?.file === 'freesound/hum').length, 1);
  assert.ok(!hum.stopTime);
});

test('each place plays its own music, crossfaded in time, and a fight lifts its on action', async () => {
  const { audio, load, files, decoded, voices, context } = studio();
  const score = new Score(load);
  score.cue('title');
  assert.deepEqual(files, []);
  score.unlock(audio);
  await score.ready();
  assert.equal(score.state().error, '');
  const [title, bridge] = voices;
  assert.equal(title?.buffer?.file, 'album/title');
  assert.equal(bridge?.buffer?.file, 'freesound/hum', "the owner's pick for the hum");
  near(title?.next?.gain.value, music('title'));
  near(bridge?.next?.gain.value, gainOf(-6.56) * 0.4);
  context.currentTime = 2.5;
  score.cue('survey');
  await score.ready();
  assert.ok(title?.stopTime);
  assert.ok(bridge?.stopTime);
  const survey = voices[2]!;
  assert.equal(survey.buffer?.file, 'album/survey');
  assert.equal(voices.length, 4);
  context.currentTime = 3.383;
  score.cue('siege');
  await score.ready();
  assert.equal(score.state().layers, 1);
  assert.equal(score.state().error, '');
  const [, , , , siege, wind] = voices;
  assert.ok(siege && wind);
  assert.equal(siege.buffer?.file, 'album/siege');
  assert.ok(decoded.includes('album/siege.drums'), 'with its drums');
  assert.equal(siege.startTime, 2.512 + 1);
  assert.equal(siege.offset, 1);
  assert.equal(wind.startTime, context.currentTime + 0.012);
  assert.ok(survey.stopTime);
  // Mid-fade the squared normalized gains sum to one.
  const outgoing = survey.next!.gain.ramps.at(-9)![0] / music('survey');
  const incoming = siege.next!.gain.ramps[7]![0] / music('siege');
  assert.ok(Math.abs(outgoing ** 2 + incoming ** 2 - 1) < 1e-9);
  context.currentTime = 4.35;
  score.guns(['gatling']);
  await settle();
  score.fx('gatling');
  const shot = voices.at(-1)!;
  assert.match(shot.buffer!.file, /^guns\/gatling\.fire/);
  const base = music('siege');
  assert.deepEqual(siege.next?.gain.targets.slice(-2), [
    [base * 1.18, shot.startTime],
    [base, shot.startTime! + 2.1],
  ]);
  score.cue('bulwark');
  await score.ready();
  assert.equal(score.state().layers, 1);
  assert.equal(score.state().location, 'vault');
  assert.ok(siege.stopTime && wind.stopTime);
  score.fx('roar');
  assert.equal(voices.at(-1)?.buffer?.file, 'freesound/roar');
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

test("each sound plays at the sheet's level for it, whatever its take is set to in the mix", async () => {
  const { audio, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  await score.ready();
  for (const name of ['reloadCrimson', 'cloth', 'auto', 'roar']) {
    score.fx(name);
    near(voices.at(-1)!.next!.next!.gain.value, levelOf(name));
  }
});

test('a sustained Gatling burst plays one take per round with the firing trim applied once', async () => {
  const { audio, load, context, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.guns(['gatling']);
  await score.ready();
  await settle();
  const line = soundOf('gatling');
  const files = takesOf(line);
  for (let round = 0; round < files.length; round++) {
    score.fx('gatling');
    context.currentTime += 0.12;
  }
  assert.equal(voices.length, 8);
  assert.deepEqual(new Set(voices.map((shot) => shot.buffer!.file)), new Set(files));
  for (const shot of voices) {
    const take = files.indexOf(shot.buffer!.file);
    near(shot.next!.next!.gain.value, gainOf(line.level + line.takes![take]!));
  }
});

test('a footstep recorded loud plays under a rifle recorded quiet, whatever their takes are set to in the mix', async () => {
  const { audio, load, voices } = studio({ 'effects:metalstep': 0.8, 'effects:ballistic': 0.05 });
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
  near(stepped / fired, levelOf('step') / levelOf('auto'));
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
  near(voices[0].next.next!.gain.value, levelOf('step') * Math.SQRT2);
  context.currentTime += 0.31;
  score.cue('survey');
  await score.ready();
  score.fx('step');
  assert.equal(voices.at(-1)?.buffer?.file, 'freesound/step.flats');
  assert.equal(voices.at(-1)?.next?.pan.value, 0.16);
  await settle();
  assert.deepEqual(
    voices
      .filter((src) => ['effects:metalstep', 'freesound/step.flats'].includes(src.buffer?.file ?? ''))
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
    ['freesound/bwDeath'],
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
    if (cancel === 'skip') score.cue('bulwark');
    if (cancel === 'pause') {
      score.pause(true);
      score.pause(false);
    }
    if (cancel === 'cut') score.fx('awakeCut');
    if (cancel === 'late') context.currentTime += 1;
    await score.ready();
    await settle();
    assert.equal(score.state().current, cancel === 'skip' ? 'bulwark' : 'title');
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
  score.cue('bulwark');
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

test('after a skirmish the sky starts over on the battle’s bar line, and a new fight before it rejoins in time', async () => {
  const { audio, context, load, voices } = studio();
  const score = new Score(load);
  score.unlock(audio);
  score.cue('siege');
  await score.ready();
  const first = voices.find((voice) => voice.buffer?.file === 'album/siege')!.startTime!;
  context.currentTime += 3;
  let before = voices.length;
  score.cue('sky');
  await score.ready();
  const sky = voices.slice(before).find((voice) => voice.buffer?.file === 'album/sky')!;
  assert.equal(sky.offset, 0);
  assert.ok(Math.abs(sky.startTime! - (first + 2 * BAR)) < 1e-9, `${sky.startTime} after ${first}`);
  context.currentTime += 0.5;
  before = voices.length;
  score.cue('siege');
  await score.ready();
  for (const voice of voices.slice(before)) {
    if (voice.buffer!.file !== 'album/siege') continue;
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
  await play('bulwark');
  const first = voices.find((voice) => voice.buffer?.file === 'album/bulwark')!.startTime!;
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
  const score = new Score((name) => (name === 'album/bulwark' ? waiting.then(() => load(name)) : load(name)));
  score.cue('bulwark');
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
  assert.ok(Math.abs(cry.startTime! - (1 + 4.6 - 0.75)) < 1e-8);
  score.pause(true);
  score.pause(false);
  assert.equal(voices.length, 3);
  context.currentTime += 0.4;
  score.blurb(null, 0);
  assert.ok(cry.stopTime! < cry.startTime!);
  score.blurb(recording, 4.05);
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

/** A score with the Oracle in play. */
async function withOracle() {
  const { audio, load, voices, context, files } = studio();
  const score = new Score(load);
  score.guns(['fireOracle0', 'reloadOracle0']);
  score.unlock(audio);
  await score.ready();
  await settle();
  return { score, voices, context, files };
}

test('the guns in play alone are fetched, once the page may sound, and heard at once', async () => {
  const { score, voices, files } = await withOracle();
  const guns = () => files.filter((name) => name.startsWith('guns/'));
  assert.equal(guns().length, 6);
  assert.ok(guns().every((name) => name.startsWith('guns/oracle.')));
  score.guns(['fireRouge1']);
  const fetched = guns().length;
  assert.ok(fetched > 6);
  await settle();
  score.fx('fireRouge1');
  assert.match(voices.at(-1)!.buffer!.file, /^guns\/rouge\./);
  assert.equal(guns().length, fetched);
});

test("a gun's reload sounds until its next shot, and another commander's gun is heard apart, from its place", async () => {
  const { score, voices, context } = await withOracle();
  const before = voices.length;
  score.fx('reloadOracle0');
  await settle();
  assert.equal(voices.length, before + 1);
  context.currentTime += 0.3;
  score.fx('fireOracle0', 0.6, 1, [30, -40]);
  await settle();
  const [reload, theirs] = voices.slice(before);
  assert.equal(reload!.stopTime, undefined);
  assert.deepEqual([theirs!.next!.positionX.value, theirs!.next!.positionZ.value], [30, -40], 'heard from there');
  assert.equal(theirs!.next!.refDistance, 16, 'as far as any rifle carries');
  score.fx('fireOracle0');
  await settle();
  assert.ok(reload!.stopTime);
  assert.equal(voices.length, before + 3, 'the same gun at the same time is heard in both hands');
  assert.equal(theirs!.stopTime, undefined);
  // A quicker reload is no higher.
  score.fx('reloadOracle0', 0, 1, undefined, undefined, 1.5);
  assert.equal(voices.length, before + 4);
  assert.equal(voices.at(-1)!.playbackRate.value, 1);
  context.currentTime += 1;
  score.fx('fireOracle0', 0, 0.5);
  await settle();
  // Its takes are within a fifth of a decibel of each other.
  const [half, whole] = [voices.at(-1)!, voices[before + 2]!].map(({ next }) => next!.next!.gain.value);
  assert.ok(Math.abs((2 * half!) / whole! - 1) < 0.04, 'half as loud');
});

test("a friend's reload plays on whoever else fires, and the player's own stops once it is broken off", async () => {
  const { score, voices, context } = await withOracle();
  score.fx('reloadOracle0', 0.5, 1, [3, 4]);
  score.fx('reloadOracle0');
  await settle();
  const [friends, own] = voices.slice(-2);
  context.currentTime += 0.3;
  score.fx('fireOracle0', -0.4, 1, [30, -40]);
  await settle();
  assert.deepEqual([friends!.stopTime, own!.stopTime], [undefined, undefined], "a recruit's shot elsewhere");
  score.fx('reloadCut');
  assert.ok(own!.stopTime);
  assert.equal(friends!.stopTime, undefined);
});

test('the first sounds start downloading as the page opens, and each is fetched once', async () => {
  const { audio, load, files } = studio();
  const score = new Score(loadEarly(load));
  assert.deepEqual(
    files,
    [
      'audio-v3/index',
      'audio-v3/effects',
      'album/title',
      'freesound/hum',
      'audio-v3/thruster',
      'studio/index',
      'freesound/survey.room',
      'sfx-01/bank',
    ],
    'asked before any press',
  );
  score.unlock(audio);
  await score.ready();
  for (const name of ['audio-v3/index', 'audio-v3/effects'] as const)
    assert.equal(files.filter((file) => file === name).length, 1, name);
});

test('a download given up on has had its second try, and the next ask for the sound is a fresh one', async () => {
  const asked: string[] = [];
  let down = true;
  const load = (name: string) => {
    asked.push(name);
    return down ? Promise.reject(new ArtNotLoaded(name)) : Promise.resolve(new ArrayBuffer(1));
  };
  await assert.rejects(
    retryAudio(() => load('raum/court'), true),
    ArtNotLoaded,
  );
  assert.deepEqual(asked, ['raum/court']);
  const early = loadEarly(load, ['opening/score']);
  await new Promise(setImmediate);
  down = false;
  assert.equal((await early('opening/score')).byteLength, 1, 'lost as the page opened, and had once it is wanted');
});

test('the relay lift keeps cold contact sounds, and a retry cuts the rifle section only', async () => {
  const { audio, load, voices, context } = dialogueStudio();
  const score = new Score(load);
  score.cue('sky');
  score.unlock(audio);
  score.fx('dorsetShot', 0.42);
  score.cue('siege');
  await score.ready();
  const round = voices.find((src) => src.buffer?.file === 'effects:ballistic');
  assert.ok(round);
  score.fx('dorsetReload');
  score.fx('auto');
  const own = voices.at(-1)!;
  const latch = voices.at(-2)!;
  assert.equal(latch.buffer?.file, 'effects:magin');
  const crack = own.next!.next!.next!;
  assert.equal(crack.type, 'peaking');
  const dry = crack.next!.next!;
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
