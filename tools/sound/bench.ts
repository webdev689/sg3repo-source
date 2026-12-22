// The sound bench, opened in a browser by measure.ts: each moment of moments.ts played by the game's own score, or
// the opening film's, on an offline clock, so it sounds and measures the same on any machine and as fast as it can.
// The clock stops at each command and goes on once all the command asked for is fetched and decoded.
import { fetchAudio, type LoadAudio } from '../../client/src/page/audioBank.ts';
import { A_END, A_START } from '../../client/src/page/openingClock.ts';
import { openingScore, scoreLevel } from '../../client/src/page/openingScore.ts';
import { PantherTrack } from '../../client/src/game/pantherTrack.ts';
import { SurveyTrack } from '../../client/src/game/surveyTrack.ts';
import { listen } from '../../client/src/page/placedSound.ts';
import { Score, type ScoreAudio } from '../../client/src/page/score.ts';
import type { ArtName } from '../../client/src/platform/art.ts';
import type { ScoreCommand } from '../../client/src/platform/messages.ts';
import { pantherLine, siegeSpan } from '../../client/src/platform/panthers.ts';
import type { MissionState } from '../../client/src/rules/mission.ts';
import { defaultVolume } from '../../client/src/platform/preferences.ts';
import { EFFECT_SECONDS, EFFECTS, MOMENTS, type Told } from './moments.ts';

const RATE = 48_000;
/** A command the bench tells the score: a moment's, or one of the game's own trackers'. */
type Said = Told | Extract<ScoreCommand, { kind: 'survey' | 'panthers' }>;
/** An effect alone is asked for once the mixer has settled: in its first tenth of a second its levels still rise to
 *  the player's, and a sound measures up to 5 dB low. */
const SETTLED = 1;
/** The survey shot's length, seconds, and the game's frames a second, at which it follows the camera. */
const [SURVEY, FRAMES] = [21, 60];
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
  const score = new Score(load);
  // The offline clock's suspend takes a time; the score's own pause, the one call it makes without, is never sent.
  score.unlock(audio as unknown as ScoreAudio);
  score.volume(defaultVolume, 1, {});
  const tell = (command: Said) =>
    command.kind === 'cue'
      ? score.cue(command.name)
      : command.kind === 'rescue'
        ? // The cable to the right, the casualty ahead.
          score.rescue({
            phase: command.phase,
            age: 0,
            wire: { pan: 0.4, gain: 0.58 },
            body: { pan: 0, gain: 1 },
          })
        : command.kind === 'ear'
          ? listen(audio, command.ear)
          : command.kind === 'fx'
            ? score.fx(command.voice, command.pan, command.gain, command.at)
            : command.kind === 'home'
              ? score.home(command.action)
              : command.kind === 'blurb'
                ? score.blurb(command.line, 0)
                : command.kind === 'aftermath'
                  ? score.aftermath(command.cue)
                  : command.kind === 'panthers'
                    ? score.panthers(command.offset, command.pan, command.rear)
                    : score.survey(command.cues);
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
      commands.forEach(tell);
      await settle();
    };
    if (stop === 0) await say();
    else void audio.suspend(stop).then(() => say().then(() => audio.resume()));
  }
  await settle();
  return () => score.state().error;
}

/** What the game tells the score as the survey shot plays, frame by frame. */
function flyover(): [number, Said][] {
  const said: [number, Said][] = [];
  let age = 0;
  const track = new SurveyTrack((command) => said.push([age, command]));
  for (let frame = 0; frame <= SURVEY * FRAMES; frame++) {
    age = frame / FRAMES;
    track.follow({ step: 'survey', age, paused: false }, false);
  }
  return said;
}

/** What the game tells the score of the armoured pass from second `from` on, fifteen times a second as it does. */
function armour(from: number, to: number): [number, Said][] {
  const said: [number, Said][] = [];
  const track = new PantherTrack((command) => said.push([from + age, command]));
  let age = 0;
  const still = { x: 0, z: 0, yaw: 0 } as MissionState['p'];
  for (let tick = 0; from + tick / 15 < to; tick++) {
    age = tick / 15;
    const clock = age + pantherLine[0].start;
    const passing = clock >= siegeSpan;
    track.follow({
      step: passing ? 'strafe' : 'siege',
      age: passing ? clock - siegeSpan : clock,
      dead: false,
      paused: false,
      p: still,
    });
  }
  return said;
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
  for (let side = 0; side < pcm.numberOfChannels; side++)
    for (const value of pcm.getChannelData(side)) most = Math.max(most, Math.abs(value));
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

/** The last moment rendered, kept for its sound to be read in parts. */
let heard: AudioBuffer | null = null;

/** Plays the moment `name`, or `effects`, each effect alone, one after another, and measures it. */
async function render(name: string) {
  if (name === 'effects') {
    const each: Record<string, { peak: number; loudest: number }> = {};
    heard = new AudioBuffer({ numberOfChannels: 2, length: EFFECTS.length * EFFECT_SECONDS * RATE, sampleRate: RATE });
    for (const [index, effect] of EFFECTS.entries()) {
      const audio = clock(EFFECT_SECONDS);
      const failed = await scored(audio, [[SETTLED, { kind: 'fx', voice: effect, pan: 0 }]]);
      const pcm = await audio.startRendering();
      if (failed()) throw Error(`${effect}: ${failed()}`);
      each[effect] = { peak: peakOf(pcm), loudest: loudestOf(pcm) };
      for (let side = 0; side < 2; side++) heard.copyToChannel(pcm.getChannelData(side), side, index * pcm.length);
    }
    return { peak: peakOf(heard), each };
  }
  const moment = MOMENTS[name];
  if (!moment) throw Error(`no moment ${name}`);
  const audio = clock(moment.seconds);
  const told = [
    ...moment.at,
    ...(moment.flyover ? flyover() : []),
    ...(moment.armour === undefined ? [] : armour(moment.armour, moment.seconds)),
  ];
  const failed = moment.opening ? await opening(audio) : await scored(audio, told);
  heard = await audio.startRendering();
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

Object.assign(globalThis, { bench: { render, pcmOf, loaded: () => [...fetched.keys()].sort() } });
