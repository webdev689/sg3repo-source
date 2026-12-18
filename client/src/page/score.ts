// The Hollow Orbit's sound as ChatGPT built it (`sound/mixer.js`), line for line, on the page's one audio context:
// each cue's looped music over its room's own loop, the effects with the room's echoes, all through a soft limiter.
// The game's thread says what to play (`SoundHost`). The banks the reference carries inside its script come from
// the art, fetched as the sound wakes; an effect asked for before its bank has come is not heard.
import { artAt, type ArtName } from '../platform/art.ts';
import {
  DEPTH,
  DUCK,
  ECHOES,
  EFFECT_RATE,
  LIFTS,
  LIMITER,
  type Loop,
  MOST_VOICES,
  MUSIC,
  ROOMS,
  RoundRobin,
  SPACE,
  TRIM,
  VARIATION,
  WEIGHTS,
  Wobble,
  floorPassed,
  interrupts,
  uncompand,
  victim,
} from './scoreTables.ts';

/** The audio the score plays on: the page's one context. */
export type ScoreAudio = BaseAudioContext & Pick<AudioContext, 'resume' | 'suspend'>;

/** A sound playing through a gain of its own: a cue's loop, a room's, or an effect, which `effect` names. */
interface Voice {
  readonly src: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly effect?: string;
}

/** Each effect in the effects' pack: its channels, where its bytes start, and how many there are. */
type EffectsIndex = Readonly<Record<string, readonly [number, number, number]>>;

/** What the score is doing, as the reference tells it. */
export interface ScoreState {
  readonly target: string;
  readonly current: string;
  readonly location: string;
  readonly decoded: number;
  readonly volume: number;
  readonly paused: boolean;
  readonly context: string;
  readonly layers: number;
  readonly effects: number;
  readonly error: string;
}

/** The score's buses: the master and its limiter's input `out`, the effects dry and into the room's echoes, the
 *  music, the rooms' loops. */
interface Buses {
  readonly master: GainNode;
  readonly dry: GainNode;
  readonly score: GainNode;
  readonly roomBus: GainNode;
  readonly wet: GainNode;
}

/** A file of the art's bytes, fetched. */
async function fetchArt(name: ArtName): Promise<ArrayBuffer> {
  const answer = await fetch(artAt(name));
  if (!answer.ok) throw new Error(`${name} was not fetched: ${answer.status}`);
  return answer.arrayBuffer();
}

const link = <T extends AudioNode>(node: T, to: AudioNode): T => {
  node.connect(to);
  return node;
};

function gainOn(audio: BaseAudioContext, value: number, to: AudioNode): GainNode {
  const made = link(audio.createGain(), to);
  made.gain.value = value;
  return made;
}

/** The score's buses on `audio`, its master at `level`. */
function wire(audio: BaseAudioContext, level: number): Buses {
  const master = gainOn(audio, level, audio.destination);
  // Preserve transients up to 2.5 full-scale at the bus before limiting.
  const shaper = link(audio.createWaveShaper(), master);
  shaper.curve = LIMITER;
  shaper.oversample = '2x';
  const out = gainOn(audio, 0.4, shaper);
  const dry = gainOn(audio, 0.946, out);
  const score = gainOn(audio, 1, out);
  const roomBus = gainOn(audio, 1, out);
  const wet = audio.createGain();
  wet.gain.value = 0;
  const filter = link(audio.createBiquadFilter(), wet);
  filter.type = 'lowpass';
  filter.frequency.value = 2530;
  filter.Q.value = -1.5;
  dry.connect(filter);
  for (const [delay, level, pan] of ECHOES) {
    const echo = gainOn(audio, level, out);
    const panner = link(audio.createStereoPanner(), echo);
    panner.pan.value = pan;
    const line = link(audio.createDelay(0.33), panner);
    line.delayTime.value = delay;
    wet.connect(line);
  }
  return { master, dry, score, roomBus, wet };
}

/** Fades each of `voices` out from `t` over `fade` seconds, stops it, and lets them all go. */
function release(voices: Set<Voice>, t: number, fade: number): void {
  for (const { src, gain } of voices) {
    const param = gain.gain;
    if (Reflect.has(param, 'cancelAndHoldAtTime')) param.cancelAndHoldAtTime(t);
    else {
      const value = param.value;
      param.cancelScheduledValues(t);
      param.setValueAtTime(value, t);
    }
    param.linearRampToValueAtTime(0, t + fade);
    src.stop(t + fade + 0.027);
  }
  voices.clear();
}

/** The mission's score: its cues, its effects, its rooms, as `window.Score` plays them in The Hollow Orbit. */
export class Score {
  private audio: ScoreAudio | null = null;
  private buses: Buses | null = null;
  private effects: { readonly index: EffectsIndex; readonly pack: Uint8Array } | null = null;
  private readonly active = new Map<AudioBufferSourceNode, Voice & { readonly effect: string }>();
  private readonly playing = new Set<Voice>();
  private readonly rooms = new Set<Voice>();
  private readonly cache = new Map<string, AudioBuffer>();
  private readonly last = new Map<string, number>();
  private readonly previews = new Map<string, Promise<AudioBuffer>>();
  private readonly files = new Map<ArtName, Promise<ArrayBuffer>>();
  private readonly roll = new RoundRobin();
  private readonly wobble = new Wobble();
  private paused = false;
  private level = 1;
  private target = '';
  private current = '';
  private place = '';
  private seq = 0;
  private pressure: AudioParam | null = null;
  private convoy: Voice | null = null;
  private pending: Promise<void> = Promise.resolve();
  private failure = '';
  private duckUntil = 0;
  private readonly load: (name: ArtName) => Promise<ArrayBuffer>;

  /** A score whose banks are fetched by `load`. */
  constructor(load: (name: ArtName) => Promise<ArrayBuffer> = fetchArt) {
    this.load = load;
  }

  /** Plays on `audio`, the page's one context, from the player's first key or press: the buses made and the banks
   *  fetched the first time, and the audio woken unless the score is paused. */
  unlock(audio: ScoreAudio): void {
    if (!this.audio) {
      this.audio = audio;
      try {
        this.buses = wire(audio, this.level);
        this.fetchBanks();
        this.transition();
      } catch (error) {
        this.failure = String(error);
      }
    }
    if (!this.paused) this.resume();
  }

  /** Changes to the cue `name`. */
  cue(name: string): void {
    if (!Object.hasOwn(MUSIC, name) || name === this.target) return;
    const audio = this.audio;
    if (audio && (name === 'title' || name === 'identity' || name === 'signal')) {
      // Do not let a skipped wake, late weapon or patrol eat the next line.
      for (const [src, voice] of this.active)
        if (voice.effect !== 'click' && voice.effect !== 'buzz' && voice.effect !== 'comm') {
          release(new Set([voice]), audio.currentTime, 0.084);
          this.active.delete(src);
        }
    }
    this.target = name;
    this.seq++;
    if (this.convoy && audio && name !== 'survey') {
      release(new Set([this.convoy]), audio.currentTime, 0.11);
      this.convoy = null;
    }
    this.transition();
  }

  /** Plays the effect `name` at `pan`, from -1, left, to 1; `awakeCut` cuts the awakening and the roar short. */
  // eslint-disable-next-line id-length -- The Hollow Orbit's own name for it, `Score.fx`.
  fx(name: string, pan = 0): void {
    const audio = this.audio;
    const buses = this.buses;
    if (name === 'awakeCut') {
      if (!audio || !buses) return;
      const t = audio.currentTime + 0.004;
      for (const [src, voice] of this.active)
        if (voice.effect === 'awakening' || voice.effect === 'roar') {
          release(new Set([voice]), t, 0.092);
          this.active.delete(src);
        }
      this.last.delete('awakening');
      this.last.delete('roar');
      this.duckUntil = t;
      buses.score.gain.cancelScheduledValues(t);
      buses.score.gain.setTargetAtTime(1, t, 0.12);
      return;
    }
    if (!audio || !buses || this.paused || !this.effects || !Object.hasOwn(this.effects.index, name)) return;
    const t = audio.currentTime + 0.004;
    if (!floorPassed(this.last, name, t)) return;
    for (const [src, voice] of this.active)
      if (interrupts(name, voice.effect)) {
        release(new Set([voice]), t, 0.041);
        this.active.delete(src);
      }
    const [sample, offset] = this.roll.next(name, SPACE[this.target]);
    const y = this.decodeFX(sample);
    if (!y) return;
    // Keep the Fletcher pass and staged Bulwark collapse intact when many
    // contacts land in a single video frame. Choose the oldest lowest rank.
    if (this.active.size >= MOST_VOICES) {
      const oldest = victim(
        Array.from(this.active, ([src, voice]) => [src, voice.effect] as const),
        name,
      );
      const voice = oldest && this.active.get(oldest);
      if (!oldest || !voice) return;
      release(new Set([voice]), t, 0.013);
      this.active.delete(oldest);
    }
    const gain = gainOn(audio, TRIM[name] || 1, buses.dry);
    const side = Math.max(-1, Math.min(1, (Number.isFinite(pan) ? pan : 0) + offset));
    // Mono sources must be compensated for equal-power stereo panning
    // so a centered body impact remains the same level as a direct signal.
    const panner = side ? link(audio.createStereoPanner(), gain) : null;
    if (panner) {
      panner.pan.value = side;
      if (y.numberOfChannels === 1) gain.gain.value *= Math.SQRT2;
    }
    const src = link(audio.createBufferSource(), panner || gain);
    src.buffer = y;
    const stray = VARIATION[name];
    if (stray) src.playbackRate.value = 1 + (this.wobble.next() - 0.5) * 2 * stray;
    const voice = { src, gain, effect: name };
    this.active.set(src, voice);
    if (name === 'convoy') this.convoy = voice;
    if (LIFTS.includes(name)) this.surge(t);
    const ducked = DUCK[name];
    if (ducked) {
      const param = buses.score.gain;
      param.cancelScheduledValues(t);
      param.setTargetAtTime(0.57, t, 0.055);
      this.duckUntil = Math.max(this.duckUntil, t + ducked);
      param.setTargetAtTime(1, this.duckUntil, 0.34);
    }
    src.onended = () => {
      src.disconnect();
      panner?.disconnect();
      gain.disconnect();
      this.active.delete(src);
      if (this.convoy?.src === src) this.convoy = null;
    };
    src.start(t);
  }

  /** Pauses the score, suspending its audio, or plays on. */
  pause(flag: boolean): void {
    if (flag === this.paused) return;
    this.paused = flag;
    if (!this.audio) return;
    if (flag) {
      this.seq++;
      void this.audio.suspend().catch(() => undefined);
    } else {
      this.resume();
      this.transition();
    }
  }

  /** Sets the master volume, from 0 to 1. */
  volume(level: number): void {
    if (!Number.isFinite(level)) return;
    this.level = Math.max(0, Math.min(1, level));
    if (this.audio && this.buses) this.buses.master.gain.setTargetAtTime(this.level, this.audio.currentTime, 0.023);
  }

  /** What the score is doing now. */
  state(): ScoreState {
    return {
      target: this.target,
      current: this.current,
      location: this.place,
      decoded: this.cache.size,
      volume: this.level,
      paused: this.paused,
      context: this.audio?.state || 'locked',
      layers: this.playing.size,
      effects: this.active.size,
      error: this.failure,
    };
  }

  /** The last change of cue, settled once its loops play or it is given up. */
  ready(): Promise<void> {
    return this.pending;
  }

  private resume(): void {
    if (this.audio && this.audio.state !== 'running') void this.audio.resume().catch(() => undefined);
  }

  /** Fetches the effects first, then every loop, so a cue waits on its decoding only, as the reference's does. */
  private fetchBanks(): void {
    void Promise.all([this.bytes('mission/score/effects-index'), this.bytes('mission/score/effects')]).then(
      ([index, pack]) => {
        this.effects = {
          index: JSON.parse(new TextDecoder().decode(index)) as EffectsIndex,
          pack: new Uint8Array(pack),
        };
      },
      (error: unknown) => {
        this.failure = String(error);
        console.warn('Score effects failed', error);
      },
    );
    for (const [file] of [...Object.values(MUSIC).flat(), ...Object.values(ROOMS)])
      void this.bytes(file).catch(() => undefined);
  }

  /** The bytes of `name`, fetched once; fetched again after a failure. */
  private bytes(name: ArtName): Promise<ArrayBuffer> {
    let file = this.files.get(name);
    if (!file) {
      file = this.load(name);
      this.files.set(name, file);
      void file.catch(() => this.files.delete(name));
    }
    return file;
  }

  private decodeFX(name: string): AudioBuffer | undefined {
    const cached = this.cache.get(name);
    if (cached) return cached;
    const entry = this.effects?.index[name];
    if (!entry || !this.effects || !this.audio) return undefined;
    const [channels, start, length] = entry;
    const y = this.audio.createBuffer(channels, length / channels, EFFECT_RATE);
    uncompand(this.effects.pack.subarray(start, start + length), channels).forEach((plane, k) =>
      y.copyToChannel(plane, k),
    );
    this.cache.set(name, y);
    return y;
  }

  private decodeLoop([file, dur]: Loop): Promise<AudioBuffer> {
    // decodeAudioData resamples to the context rate and may leave encoder
    // delay. Locate the pilot's energy centroid and retain exactly N beats.
    const audio = this.audio;
    if (!audio) return Promise.reject(new Error('No audio'));
    return this.bytes(file)
      .then((bytes) => audio.decodeAudioData(bytes.slice(0)))
      .then((b) => {
        const rate = b.sampleRate;
        const inp = b.getChannelData(0);
        let sum = 0;
        let t = 0;
        for (let i = 0; i < Math.round(0.14 * rate); i++) {
          const energy = (inp[i] ?? 0) * (inp[i] ?? 0);
          sum += energy;
          t += i * energy;
        }
        if (!(sum > 0.001)) throw Error('No audio pilot');
        const start = Math.round(t / sum + 0.3 * rate);
        const n = Math.round(dur * rate);
        if (start + n > b.length) throw Error('Short score buffer');
        const y = audio.createBuffer(b.numberOfChannels, n, rate);
        const blend = Math.floor(0.018 * rate);
        for (let k = 0; k < b.numberOfChannels; k++) {
          const a = b.getChannelData(k);
          const kept = y.getChannelData(k);
          kept.set(a.subarray(start, start + n));
          // Blend two matching passes across the outside codec frame.
          for (let j = 0; j < blend; j++) {
            const w = 0.5 + 0.5 * Math.cos((j * Math.PI) / blend);
            kept[n - 1 - j] = (kept[n - 1 - j] ?? 0) + ((a[start - j - 1] ?? 0) - (kept[n - 1 - j] ?? 0)) * w;
          }
        }
        return y;
      });
  }

  // Keep the last decoded location only and share a pending decode
  // when two gates in the same room are traversed in quick succession.
  private locationLoop(id: string): Promise<AudioBuffer> {
    let loop = this.previews.get(id);
    if (!loop) {
      this.previews.clear();
      const room = ROOMS[id];
      loop = (room ? this.decodeLoop(room) : Promise.reject(new Error(`No room ${id}`))).catch((error: unknown) => {
        this.previews.delete(id);
        throw error;
      });
      this.previews.set(id, loop);
    }
    return loop;
  }

  private environment(id: string, buffer: AudioBuffer | undefined, t: number): void {
    const audio = this.audio;
    if (id === this.place || !audio || !this.buses) return;
    this.place = id;
    release(this.rooms, t, 0.69);
    const gain = gainOn(audio, 0, this.buses.roomBus);
    const src = link(audio.createBufferSource(), gain);
    src.buffer = buffer ?? null;
    src.loop = true;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + 0.69);
    this.buses.wet.gain.setTargetAtTime(DEPTH[id] ?? 0, t, 0.12);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };
    this.rooms.add({ src, gain });
    src.start(t);
  }

  private transition(): void {
    const audio = this.audio;
    const buses = this.buses;
    const layers = MUSIC[this.target];
    if (!audio || !buses || this.paused || this.target === this.current || !layers) return;
    const ticket = ++this.seq;
    const name = this.target;
    const room = SPACE[name] ?? '';
    this.pending = Promise.all([...layers.map((layer) => this.decodeLoop(layer)), this.locationLoop(room)])
      .then((decoded) => {
        if (ticket !== this.seq || this.paused || this.target !== name) return;
        const t = audio.currentTime + 0.022;
        const fade =
          name === 'release' ? 0.29 : name === 'wreck' ? 0.71 : name === 'sky' ? 0.36 : name === 'signal' ? 1.05 : 0.55;
        release(this.playing, t, fade);
        this.environment(room, decoded.pop(), t);
        this.current = name;
        this.pressure = null;
        for (let i = 0; i < decoded.length; i++) {
          const gain = gainOn(audio, 0, buses.score);
          const src = link(audio.createBufferSource(), gain);
          src.buffer = decoded[i] ?? null;
          src.loop = true;
          const level = (WEIGHTS[name] ?? 0) * (i ? (name === 'hunt' ? 0.48 : 0.84) : 1);
          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(level, t + (i ? 0.048 : 0.136));
          if (i) this.pressure = gain.gain;
          src.onended = () => {
            src.disconnect();
            gain.disconnect();
          };
          this.playing.add({ src, gain });
          src.start(t);
        }
        if (name === 'survey') this.fx('convoy');
        this.failure = '';
      })
      .catch((error: unknown) => {
        this.failure = String(error);
        console.warn('Score decode failed', error);
      });
  }

  /** Brings the cue's second layer up, and lets it fall back. */
  private surge(t: number): void {
    if (!this.pressure) return;
    const level = WEIGHTS[this.current] ?? 0;
    this.pressure.cancelScheduledValues(t);
    this.pressure.setTargetAtTime(level, t, 0.115);
    this.pressure.setTargetAtTime(level * (this.current === 'hunt' ? 0.48 : 0.74), t + 2.1, 0.89);
  }
}
