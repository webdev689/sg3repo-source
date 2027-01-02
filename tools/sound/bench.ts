// The sound bench, opened in a browser by measure.ts: each moment of moments.ts played by the game's own score, or
// the opening film's, on an offline clock, so it sounds and measures the same on any machine and as fast as it can.
// The clock stops at each command and goes on once all the command asked for is fetched and decoded.
import { sfxBytes } from '../../client/src/page/sfx.ts';
import { AudioBank, fetchAudio, type LoadAudio } from '../../client/src/page/audioBank.ts';
import { DialogueEffects } from '../../client/src/page/dialogueEffects.ts';
import { A_END, A_START } from '../../client/src/page/openingClock.ts';
import { openingScore, scoreLevel } from '../../client/src/page/openingScore.ts';
import type { AskMusic } from '../../client/src/page/soundThread.ts';
import { isSting } from '../../client/src/page/planetScore.ts';
import { Score, type ScoreAudio } from '../../client/src/page/score.ts';
import { Composer, type FromMusic } from '../../client/src/music/composer.ts';
import type { PlanetMusic } from '../../client/src/platform/planetMusic.ts';
import { ART, type ArtName } from '../../client/src/platform/art.ts';
import { defaultVolume } from '../../client/src/platform/preferences.ts';
import { SOUNDS, type Sound, type Take } from '../../client/src/platform/soundSheet.ts';
import { MASTIFF_SHEET, STRIKE_SOUNDS } from '../../client/src/platform/strikeSounds.ts';
import { heardOf, NOTED, type Heard } from './heard.ts';
import { asked, EFFECT_SECONDS, MOMENTS, onlyTake, STRIKE_AFTER, TAKES } from './moments.ts';
import { saidIn, tell, type Said } from './tell.ts';

const RATE = 48_000;
/** An effect alone is asked for once the mixer has settled: in its first tenth of a second its levels still rise to
 *  the player's, and a sound measures up to 5 dB low. */
const SETTLED = 1;
/** The art loaded, by name, each fetched once. */
const fetched = new Map<ArtName, Promise<ArrayBuffer>>();
/** Fetches and decodes not yet done. */
let busy = 0;
const track = <T>(work: Promise<T>): Promise<T> => {
  busy++;
  return work.finally(() => busy--);
};
const load: LoadAudio = (name) => {
  if (!fetched.has(name)) fetched.set(name, fetchAudio(name));
  // A decode takes the bytes it is given, so each gets its own copy.
  return track(fetched.get(name)!.then((bytes) => bytes.slice(0)));
};
const turn = () => new Promise((done) => setTimeout(done, 0));
/** The planets' music, composed here where the game has a thread for it, each piece of it once. */
const composer = new Composer();
const composed = new Map<string, FromMusic>();
const compose: AskMusic = (ask) => {
  const { turn: mine, ...what } = ask,
    key = JSON.stringify(what);
  const answer = async () => {
    // Nothing else runs while it composes, so art still on its way would be given up as late.
    await turn();
    await Promise.allSettled(fetched.values());
    if (!composed.has(key)) composed.set(key, composer.answer(ask));
    return { ...composed.get(key)!, turn: mine };
  };
  return track(answer());
};
/** Where a sound that only the planets have is heard alone: on one whose ground has it. */
const planetOf = ({ on: grounds }: Sound): PlanetMusic => ({
  ...{ id: 'briar', ground: typeof grounds === 'object' ? grounds[0]! : 'spore', seed: 4 },
});

/** Waits until nothing asked is still fetching or decoding, and all that waited on it has run. */
async function settle(): Promise<void> {
  for (;;) {
    await turn();
    if (busy === 0) {
      await turn();
      if (busy === 0) return;
    }
  }
}

function clock(seconds: number): OfflineAudioContext {
  const audio = new OfflineAudioContext({ numberOfChannels: 2, length: Math.ceil(seconds * RATE), sampleRate: RATE });
  const decode = audio.decodeAudioData.bind(audio);
  audio.decodeAudioData = (bytes: ArrayBuffer) => track(decode(bytes));
  return audio;
}

/** The game's score on `audio`, at the fresh settings' volume, `told` each command at its second; what it failed at,
 *  read once it played. */
async function scored(audio: OfflineAudioContext, told: readonly (readonly [number, Said])[]) {
  const score = new Score(load, compose);
  // The offline clock's suspend takes a time; the score's own pause, the one call it makes without, is never sent.
  score.unlock(audio as unknown as ScoreAudio);
  score.volume(defaultVolume, 1, {});
  // The clock stops once each render quantum, so commands in one quantum are told together.
  const quantum = 128 / RATE;
  const stops = new Map<number, Said[]>();
  for (const [second, command] of told) {
    const stop = Math.round(second / quantum) * quantum;
    stops.set(stop, [...(stops.get(stop) ?? []), command]);
  }
  await score.ready();
  for (const [stop, commands] of stops) {
    const say = async () => {
      for (const command of commands) tell(score, audio, command);
      await settle();
    };
    if (stop === 0) await say();
    else void audio.suspend(stop).then(() => say().then(() => audio.resume()));
  }
  await settle();
  return () => score.state().error;
}

/** The opening film's score as the film plays it: from its start, looping its title, at the fresh settings. */
async function opening(audio: OfflineAudioContext) {
  const music = await openingScore(audio, load);
  const voice = audio.createBufferSource();
  const level = audio.createGain();
  voice.buffer = music;
  voice.loop = true;
  voice.loopStart = A_START;
  voice.loopEnd = Math.min(A_END, music.duration);
  level.gain.value = scoreLevel();
  voice.connect(level).connect(audio.destination);
  voice.start(0);
  return () => '';
}

const decibels = (value: number) => Math.max(-120, Math.round(200 * Math.log10(value)) / 10);
/** The loudest of each sample, of both sides, in dBFS. */
function peakOf(pcm: AudioBuffer): number {
  let most = 0;
  for (let side = 0; side < pcm.numberOfChannels; side++) {
    const data = pcm.getChannelData(side);
    for (let index = 0; index < data.length; index++) most = Math.max(most, Math.abs(data[index]!));
  }
  return decibels(most);
}
/** The mean power of both sides from sample `from` to `to`, in dBFS. */
function rmsOf(pcm: AudioBuffer, from = 0, to = pcm.length): number {
  let sum = 0;
  for (let side = 0; side < pcm.numberOfChannels; side++) {
    const data = pcm.getChannelData(side);
    for (let index = from; index < to; index++) sum += data[index]! ** 2;
  }
  return decibels(Math.sqrt(sum / Math.max(1, (to - from) * pcm.numberOfChannels)));
}
/** The loudest 50 ms, as a hit is levelled, in 10 ms steps, in dBFS. */
function loudestOf(pcm: AudioBuffer): number {
  const [span, hop] = [RATE / 20, RATE / 100];
  let most = -120;
  for (let from = 0; from + span <= pcm.length; from += hop) most = Math.max(most, rmsOf(pcm, from, from + span));
  return most;
}

/** Does `work` with `line` in the place of the sheet's for the sound `name`. */
async function instead<Made>(name: string, line: Sound, work: () => Promise<Made>): Promise<Made> {
  const now = SOUNDS[name]!;
  SOUNDS[name] = line;
  try {
    return await work();
  } finally {
    SOUNDS[name] = now;
  }
}

/** The sound `name` alone, once the mixer has settled, and how the ear hears it. */
async function alone(name: string) {
  const audio = clock(EFFECT_SECONDS);
  // A soldier falls where that soldier stands, at the game's own loudness for a fall.
  const said: Said =
    name === 'soldierFall'
      ? { kind: 'aftermath', cue: { actor: 1, take: 'chest', direction: 0, at: [0, -5], gain: 0.56 } }
      : STRIKE_SOUNDS.has(name)
        ? { kind: 'strike', sound: { voice: name, far: 0, pan: 0, after: STRIKE_AFTER[name] ?? 0, exact: true } }
        : { kind: 'fx', voice: asked(name), pan: 0 };
  const ready: [number, Said][] =
    said.kind === 'strike'
      ? [
          [0, { kind: 'strike', sound: name.startsWith('mastiff') ? MASTIFF_SHEET : 'prepare' }],
          [0, { kind: 'guns', names: [name] }],
        ]
      : isSting(name)
        ? [[0, { kind: 'planet', planet: planetOf(SOUNDS[name]!) }]]
        : [];
  const failed = await scored(audio, [...ready, [SETTLED, said]]);
  const pcm = await audio.startRendering();
  if (failed()) throw Error(`${name}: ${failed()}`);
  return { pcm, found: heardOf([pcm.getChannelData(0), pcm.getChannelData(1)], SETTLED) };
}

/** Fits a recording, `bytes` in base 64, to the sound `name`'s place: the level that has the ear hear it as loud as the
 *  sheet gives the sound, and its timing there. */
async function fit(name: string, bytes: string, set: Partial<Sound>) {
  const now = NOTED[name]!;
  const file = `freesound/${set.recording}` as ArtName;
  fetched.set(file, Promise.resolve(Uint8Array.from(atob(bytes), (letter) => letter.charCodeAt(0)).buffer));
  (ART as Record<string, unknown>)[file] = ['', '', 0];
  const kept = { ...now };
  // The old recording's speed and takes go with it.
  for (const gone of ['rate', 'takes', 'sfx']) delete (kept as Record<string, unknown>)[gone];
  // One the sheet gives no loudness is held to what plays now.
  const wanted = now.heard ?? (await alone(name)).found.heard;
  if (wanted < -100) throw Error(`${name} plays silence now, so nothing can be fitted to it`);
  let level = now.level;
  for (let pass = 0; ; pass++) {
    const { found } = await instead(name, { ...kept, ...set, level }, () => alone(name));
    const off = wanted - found.heard;
    if (pass === 3 || Math.abs(off) < 0.2) return { level: Math.round(level * 100) / 100, ...found };
    level += off;
  }
}

/** How loud, long and quick a recording is by itself, a `take` of the recorders', a file of the art or `bytes` in base
 *  64: a recorder's sounds play at their own level under its voice, so an option is matched to the one it stands in
 *  for. */
async function itself({ take, file, bytes, sfx }: { take?: Take; file?: ArtName; bytes?: string; sfx?: string }) {
  const audio = clock(1);
  const pcm = take
    ? await new DialogueEffects(audio, audio.destination, new AudioBank(audio, load), load).clip(take)
    : await audio.decodeAudioData(
        sfx
          ? await sfxBytes(load, sfx)
          : file
            ? await load(file)
            : Uint8Array.from(atob(bytes!), (letter) => letter.charCodeAt(0)).buffer,
      );
  const side = new Float32Array(pcm.length + RATE);
  side.set(pcm.getChannelData(0));
  return { ...heardOf([side]), seconds: pcm.duration, loudest: loudestOf(pcm) };
}

/** The last moment rendered, kept for its sound to be read in parts. */
let heard: AudioBuffer | null = null;

/** Plays the moment `name`, or `effects`, each take of each effect alone, one after another, and measures it. */
async function render(name: string, from = 0, count = TAKES.length, keep = false) {
  if (name === 'effects') {
    const each: Record<string, { peak: number; loudest: number } & Heard> = {};
    const batch = TAKES.slice(from, from + count);
    heard = keep
      ? new AudioBuffer({ numberOfChannels: 2, length: batch.length * EFFECT_SECONDS * RATE, sampleRate: RATE })
      : null;
    let peak = -120;
    for (const [index, [key, effect, take]] of batch.entries()) {
      const { pcm, found } = await instead(effect, onlyTake(effect, take), () => alone(effect));
      each[key] = { peak: peakOf(pcm), loudest: loudestOf(pcm), ...found };
      peak = Math.max(peak, each[key].peak);
      if (heard)
        for (let side = 0; side < 2; side++) heard.copyToChannel(pcm.getChannelData(side), side, index * pcm.length);
    }
    return { peak, each };
  }
  const moment = MOMENTS[name];
  if (!moment) throw Error(`no moment ${name}`);
  const audio = clock(moment.seconds);
  const failed = moment.opening ? await opening(audio) : await scored(audio, saidIn(moment));
  heard = await audio.startRendering();
  composed.clear();
  if (failed()) throw Error(`${name}: ${failed()}`);
  const curve = [...Array(moment.seconds).keys()].map((second) => rmsOf(heard!, second * RATE, (second + 1) * RATE));
  return { peak: peakOf(heard), rms: rmsOf(heard), curve };
}

/** Seconds `from` to `to` of the last moment rendered, as 16-bit stereo samples in base 64. */
function pcmOf(from: number, to: number): string {
  if (!heard) return '';
  const [first, last] = [from * RATE, Math.min(heard.length, to * RATE)];
  const sides = [heard.getChannelData(0), heard.getChannelData(1)];
  const out = new Int16Array(Math.max(0, last - first) * 2);
  for (let index = first; index < last; index++)
    for (const [side, data] of sides.entries())
      out[(index - first) * 2 + side] = Math.max(-32768, Math.min(32767, Math.round(data[index]! * 32767)));
  let text = '';
  const bytes = new Uint8Array(out.buffer);
  for (let index = 0; index < bytes.length; index += 0x8000)
    text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(text);
}

Object.assign(globalThis, { bench: { render, fit, itself, pcmOf, loaded: () => [...fetched.keys()].sort() } });
