// Record mix reads and playback commands without a browser audio device.
import { ART, type ArtName } from '../platform/art.ts';
import type { ScoreAudio } from './score.ts';

const rate = 48_000;
const phrases = ['survey', 'wreck', 'signal', 'identity', 'sky', 'arrival', 'release', 'aftermath'];
// A small v3 mix: effects as slices of its one pack, music and rooms as files of their own.
export const mix = {
  revision: 3,
  slots: {
    rotary: { gain: 0.29, offset: 0, size: 8 },
    growl: { gain: 0.79, offset: 8, size: 8 },
    metalstep: { gain: 0.27, offset: 16, size: 8 },
    gritstep: { gain: 0.26, offset: 24, size: 8 },
    seed: { gain: 0.64, offset: 32, size: 8 },
    death: { gain: 0.67, offset: 40, size: 8 },
    magout: { gain: 0.37, offset: 48, size: 8 },
    magin: { gain: 0.37, offset: 56, size: 8 },
    cloth: { gain: 0.15, offset: 64, size: 8 },
    engine: { gain: 0.4, file: 'audio-v3/engine' },
    score: { gain: 0.5, file: 'audio-v3/score' },
    ...Object.fromEntries(phrases.map((cue) => [cue, { gain: 0.5, file: 'audio-v3/theme-' + cue }])),
    battle: { gain: 0.5, file: 'audio-v3/battle' },
    drums: { gain: 0.5, file: 'audio-v3/drill' },
    hum: { gain: 0.4, file: 'audio-v3/hum' },
    wind: { gain: 0.4, file: 'audio-v3/wind' },
    cave: { gain: 0.4, file: 'audio-v3/cave' },
    rumble: { gain: 0.4, file: 'audio-v3/rumble' },
  },
  routes: {
    'orbit.auto': { slot: 'rotary' },
    'orbit.reloadDorset': { slot: 'magin' },
    // A reload on a turned-down take, as the Crimson's is on the vent's.
    'orbit.reloadCrimson': { slot: 'cloth' },
    'orbit.gatling': { slot: 'rotary' },
    'orbit.roar': { slot: 'growl', rate: 0.68 },
    'orbit.metal': { slot: 'metalstep' },
    'orbit.dust': { slot: 'gritstep' },
    'orbit.bwSeed': { slot: 'seed' },
    'orbit.bwDeath': { slot: 'death' },
    'orbit.score.title.0': { slot: 'score' },
    ...Object.fromEntries(phrases.map((cue) => ['orbit.score.' + cue + '.0', { slot: cue }])),
    'orbit.score.hunt.0': { slot: 'battle' },
    'orbit.score.hunt.1': { slot: null, reason: 'merged percussion' },
    'orbit.score.bulwark.0': { slot: 'battle' },
    'orbit.score.bulwark.1': { slot: null, reason: 'merged percussion' },
    // Only this fixture gives a cue percussion of its own, to keep that path tested.
    'orbit.score.siege.0': { slot: 'battle' },
    'orbit.score.siege.1': { slot: 'drums' },
    'orbit.room.bridge': { slot: 'hum' },
    'orbit.room.flats': { slot: 'wind' },
    'orbit.room.gallery': { slot: 'cave' },
    'orbit.room.vault': { slot: 'rumble' },
    'sentry-aim': { slot: null },
    'panther.idle': { slot: 'engine', gain: 0.72, rate: 0.72 },
    rotary: { slot: 'rotary' },
    cloth: { slot: 'cloth' },
  },
};
// Studio locations and contacts have independent entries, as in the published index.
const studioMix = {
  revision: 15,
  slots: {
    'hull.doorHit1': { gain: 0.5, file: 'studio/hull.doorHit1' },
    ...Object.fromEntries(
      ['bridge', 'flats', 'gallery', 'vault'].map((name) => [
        'orbit.room.' + name,
        { gain: 0.5957, loop: 25.6, file: 'studio/orbit.room.' + name },
      ]),
    ),
  },
  routes: {},
};
const LENGTHS: Readonly<Record<string, number>> = {
  'audio-v3/score': 19.2,
  'audio-v3/battle': 38.4,
  'audio-v3/drill': 38.4,
  'audio-v3/hum': 25.6,
  'freesound/hum': 12.5,
  'freesound/survey.room': 25.6,
  'audio-v3/wind': 25.6,
  'audio-v3/rumble': 25.6,
};

export function testBuffer(numberOfChannels: number, length: number, sampleRate: number) {
  const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  return {
    numberOfChannels,
    length,
    sampleRate,
    duration: length / sampleRate,
    getChannelData: (side: number) => data[side]!,
  };
}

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
  type?: BiquadFilterType;
  gain = new Param();
  pan = new Param();
  delayTime = new Param();
  frequency = new Param();
  // eslint-disable-next-line id-length -- BiquadFilterNode.Q is a Web Audio property.
  Q = new Param();
  playbackRate = new Param();
  refDistance = 1;
  positionX = new Param();
  positionZ = new Param();
  threshold = new Param();
  knee = new Param();
  ratio = new Param();
  attack = new Param();
  release = new Param();
  loop = false;
  loopEnd = 0;
  buffer?: { file: string };
  next?: Node;
  startTime?: number;
  offset?: number;
  stopTime?: number;
  onended?: () => void;
  disconnect() {}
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

/** A stand-in mixer, each file recorded at the level `recorded` gives it, 0.063 where none: the rule's own, so it is
 *  levelled by 1. */
export function studio(recorded: Readonly<Record<string, number>> = {}) {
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
    createDynamicsCompressor: make,
    createWaveShaper: make,
    createBiquadFilter: make,
    createStereoPanner: make,
    createPanner: make,
    createDelay: make,
    createBufferSource() {
      const voice = make();
      voices.push(voice);
      return voice;
    },
    createBuffer: testBuffer,
    decodeAudioData(bytes: ArrayBuffer) {
      const file = labels[new Uint8Array(bytes)[0]!]!;
      decoded.push(file);
      if (file.startsWith('v6/')) {
        const take = this.createBuffer(2, 20 * rate, rate);
        for (const side of [0, 1]) take.getChannelData(side)[Math.round(0.05 * rate)] = 1;
        return Promise.resolve({ ...take, file });
      }
      const duration =
        LENGTHS[file] ?? (file.startsWith('studio/orbit.room.') ? 25.6 : file.startsWith('audio-v3/theme-') ? 19.2 : 1);
      const length = Math.round(duration * rate);
      // The metal step is mono, as most of the mix is; the rest are stereo.
      const numberOfChannels = file === 'effects:metalstep' ? 1 : 2;
      const getChannelData = () => new Float32Array(2048).fill(recorded[file] ?? 0.063);
      return Promise.resolve({ file, duration, length, sampleRate: rate, numberOfChannels, getChannelData });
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

export const manifest = (data: unknown) => new TextEncoder().encode(JSON.stringify(data)).buffer;
