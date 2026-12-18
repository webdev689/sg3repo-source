// The mission and the game share the page's context, mixer, approved samples and voice budget.
import { AudioBank, fetchAudio, type LoadAudio, type Sample } from './audioBank.ts';
import {
  Contacts,
  RANK,
  DEPTH,
  DUCK,
  ECHOES,
  LIFTS,
  LIMITER,
  MOST_VOICES,
  SPACE,
  TRIM,
  VARIATION,
  WEIGHTS,
  Wobble,
  floorPassed,
  interrupts,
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

interface Loop extends Voice {
  readonly base: number;
}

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

/** Start a fade at the value actually playing, even in the middle of another fade. */
function ease(param: AudioParam, t: number, value: number, fade: number): void {
  if (Reflect.has(param, 'cancelAndHoldAtTime')) param.cancelAndHoldAtTime(t);
  else {
    const held = param.value;
    param.cancelScheduledValues(t);
    param.setValueAtTime(held, t);
  }
  param.linearRampToValueAtTime(value, t + fade);
}

function release(voice: Voice, t: number, fade: number): void {
  ease(voice.gain.gain, t, 0, fade);
  voice.src.stop(t + fade + 0.014);
}

/** Retain phase when two narrative cues share a recording and speed. */
function blend(
  audio: ScoreAudio,
  old: Loop | null,
  sample: Sample,
  bus: GainNode,
  level: number,
  t: number,
  fade: number,
): Loop {
  const base = level * sample.gain;
  if (old && old.src.buffer === sample.buffer && Math.abs(old.src.playbackRate.value - sample.rate) < 0.0001) {
    ease(old.gain.gain, t, base, fade);
    return { ...old, base };
  }
  if (old) release(old, t, fade);
  const gain = gainOn(audio, 0, bus);
  const src = link(audio.createBufferSource(), gain);
  src.buffer = sample.buffer;
  src.loop = true;
  src.playbackRate.value = sample.rate;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(base, t + fade);
  src.onended = () => {
    src.disconnect();
    gain.disconnect();
  };
  src.start(t);
  return { src, gain, base };
}

export class Score {
  private audio: ScoreAudio | null = null;
  private buses: Buses | null = null;
  private bank: AudioBank | null = null;
  private readonly active = new Map<AudioBufferSourceNode, Voice & { readonly effect: string }>();
  private readonly last = new Map<string, number>();
  private readonly contacts = new Contacts();
  private track: Loop | null = null;
  private room: Loop | null = null;
  private generation = 0;
  private warming: Promise<void> = Promise.resolve();
  private readonly wobble = new Wobble();
  private paused = false;
  private level = 1;
  private target = '';
  private current = '';
  private place = '';
  private seq = 0;
  private pending: Promise<void> = Promise.resolve();
  private failure = '';
  private duckUntil = 0;
  private readonly load: LoadAudio;

  constructor(load: LoadAudio = fetchAudio) {
    this.load = load;
  }

  /** Plays on `audio`, the page's one context, from the player's first key or press: the buses made and the banks
   *  fetched the first time, and the audio woken unless the score is paused. */
  unlock(audio: ScoreAudio): void {
    if (!this.audio) {
      this.audio = audio;
      try {
        this.buses = wire(audio, this.level);
        this.bank = new AudioBank(audio, this.load);
        this.transition();
        this.warming = this.bank.warm().catch((error: unknown) => {
          this.failure = String(error);
        });
      } catch (error) {
        this.failure = String(error);
      }
    }
    if (!this.paused) this.resume();
  }

  /** Changes to the cue `name`. */
  cue(name: string): void {
    if (!Object.hasOwn(SPACE, name)) return;
    if (name === this.target) {
      if (this.failure && this.current !== name) this.transition();
      return;
    }
    if (name === 'title' || name === 'identity' || name === 'signal') {
      this.cut((effect) => !['click', 'buzz', 'comm'].includes(effect), 0.084);
      this.last.clear();
    }
    if (this.target === 'survey') this.cut((effect) => effect === 'convoy', 0.11);
    this.target = name;
    this.generation++;
    this.seq++;
    this.transition();
  }

  private cut(matches: (effect: string) => boolean, fade: number): void {
    if (!this.audio) return;
    for (const [src, voice] of this.active) {
      if (!matches(voice.effect)) continue;
      release(voice, this.audio.currentTime + 0.002, fade);
      this.active.delete(src);
    }
  }

  /** Scheduled game events use bank IDs and the game thread's estimate of this clock. */
  play(id: string, when: number): void {
    const audio = this.audio;
    const bank = this.bank;
    if (!audio || !bank || this.paused || !Number.isFinite(when)) return;
    const ticket = this.generation;
    const start = Math.max(audio.currentTime, when);
    void bank
      .strikes(id)
      .then((strikes) => {
        if (ticket !== this.generation) return;
        for (const strike of strikes) this.schedule(strike.id, strike.id, 0, start + strike.atMs / 1000, false);
      })
      .catch((error: unknown) => {
        if (ticket === this.generation) this.failure = String(error);
      });
  }

  /** Plays the effect `name` at `pan`, from -1, left, to 1; `awakeCut` cuts the awakening and the roar short. */
  // eslint-disable-next-line id-length -- The Hollow Orbit's own name for it, `Score.fx`.
  fx(name: string, pan = 0): void {
    const audio = this.audio;
    const buses = this.buses;
    if (!audio || !buses || !this.bank) return;
    const t = audio.currentTime + 0.004;
    if (name === 'awakeCut') {
      this.generation++;
      this.cut((effect) => effect === 'awakening' || effect === 'roar', 0.092);
      this.last.delete('awakening');
      this.last.delete('roar');
      this.duckUntil = t;
      buses.score.gain.cancelScheduledValues(t);
      buses.score.gain.setTargetAtTime(1, t, 0.12);
      return;
    }
    if (this.paused || !floorPassed(this.last, name, t)) return;
    this.cut((effect) => interrupts(name, effect), 0.041);
    for (const pending of this.last.keys()) if (interrupts(name, pending)) this.last.delete(pending);
    const [id, offset] = this.contacts.next(name, SPACE[this.target]);
    const side = Math.max(-1, Math.min(1, (Number.isFinite(pan) ? pan : 0) + offset));
    this.schedule(name, id, side, t, true);
  }

  private schedule(name: string, id: string, side: number, t: number, mission: boolean): void {
    const audio = this.audio;
    const bank = this.bank;
    if (!audio || !bank) return;
    const cached = bank.peek(id);
    if (cached) return this.admit(name, side, cached, t, mission);
    const ticket = this.generation;
    // No late bursts, interrupted calls, or effects from a skipped scene after a cold fetch.
    void bank
      .buffer(id)
      .then((sample) => {
        if (!sample || ticket !== this.generation || this.paused || (mission && this.last.get(name) !== t)) return;
        if (audio.currentTime - t > ((RANK[name] ?? 0) >= 5 ? 0.46 : 0.12)) return;
        this.admit(name, side, sample, Math.max(t, audio.currentTime + 0.002), mission);
      })
      .catch((error: unknown) => {
        if (ticket === this.generation) this.failure = String(error);
      });
  }

  private admit(name: string, side: number, sample: Sample, t: number, mission: boolean): void {
    const audio = this.audio;
    const buses = this.buses;
    if (!audio || !buses) return;
    // Keep the Fletcher pass and staged Bulwark collapse intact when many
    // contacts land in a single video frame. Choose the oldest lowest rank.
    if (this.active.size >= MOST_VOICES) {
      const oldest = victim(
        Array.from(this.active, ([src, voice]) => [src, voice.effect] as const),
        name,
      );
      const voice = oldest && this.active.get(oldest);
      if (!oldest || !voice) return;
      release(voice, t, 0.013);
      this.active.delete(oldest);
    }
    // A mono source loses 3 dB through the equal-power panner, even at its centre: give it back.
    const mono = sample.buffer.numberOfChannels === 1 ? Math.SQRT2 : 1;
    const gain = gainOn(audio, sample.gain * mono * (mission ? 0.9 * (TRIM[name] ?? 1) : 1), buses.dry);
    const panner = link(audio.createStereoPanner(), gain);
    panner.pan.value = side;
    const src = link(audio.createBufferSource(), panner);
    src.buffer = sample.buffer;
    src.playbackRate.value = sample.rate * (mission ? 1 + (this.wobble.next() - 0.5) * 2 * (VARIATION[name] ?? 0) : 1);
    this.active.set(src, { src, gain, effect: name });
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
      panner.disconnect();
      gain.disconnect();
      this.active.delete(src);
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
      this.generation++;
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
      decoded: this.bank?.count ?? 0,
      volume: this.level,
      paused: this.paused,
      context: this.audio?.state || 'locked',
      layers: this.track ? 1 : 0,
      effects: this.active.size,
      error: this.failure,
    };
  }

  /** The last change of cue, settled once its loops play or it is given up. */
  ready(): Promise<void> {
    return Promise.all([this.pending, this.warming]).then(() => undefined);
  }

  private resume(): void {
    if (this.audio && this.audio.state !== 'running') void this.audio.resume().catch(() => undefined);
  }

  private transition(): void {
    const audio = this.audio;
    const buses = this.buses;
    const bank = this.bank;
    const name = this.target;
    const room = SPACE[name];
    if (!audio || !buses || !bank || !room || this.paused || name === this.current) return;
    const ticket = ++this.seq;
    this.pending = Promise.all([bank.buffer('orbit.score.' + name + '.0'), bank.buffer('orbit.room.' + room)])
      .then(([music, bed]) => {
        if (ticket !== this.seq || this.paused) return;
        if (!music || !bed) throw Error('Missing audio for ' + name);
        const t = audio.currentTime + 0.018;
        const fade =
          name === 'release' ? 0.29 : name === 'wreck' ? 0.71 : name === 'sky' ? 0.36 : name === 'signal' ? 1.05 : 0.55;
        this.track = blend(audio, this.track, music, buses.score, 0.58 * (WEIGHTS[name] ?? 1), t, fade);
        this.room = blend(audio, this.room, bed, buses.roomBus, 0.47, t, 0.69);
        buses.wet.gain.setTargetAtTime(DEPTH[room] ?? 0, t, 0.12);
        this.current = name;
        this.place = room;
        if (name === 'survey') this.fx('convoy');
        this.failure = '';
      })
      .catch((error: unknown) => {
        if (ticket === this.seq) this.failure = String(error);
      });
  }

  /** A small lift on the single combat stem, independent of dialogue ducking on the parent bus. */
  private surge(t: number): void {
    if (!this.track || !['hunt', 'siege', 'bulwark'].includes(this.current)) return;
    const { gain, base } = this.track;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(base * 1.18, t, 0.115);
    gain.gain.setTargetAtTime(base, t + 2.1, 0.89);
  }
}
