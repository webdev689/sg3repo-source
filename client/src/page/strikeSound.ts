// The sounds of a commander's strikes. Each is heard from as far off as it is: later, quieter and duller. The blast, a
// shell coming in, the jet overhead and its gun run are built here of several.
import { gainOf, ofGun, selected, soundOf, takesOf } from '../platform/soundSheet.ts';
import { GUN_RUN, LESS, MASTIFF_SHEET, STRIKE_SOUNDS, type StrikeSound } from '../platform/strikeSounds.ts';
import type { AudioBank, Sample } from './audioBank.ts';
import { gainOn, link, type Buses } from './scoreMixer.ts';
import { Takes, Wobble } from './scoreTables.ts';
import { effectGain } from './soundMeasure.ts';
import { builtLoop } from './vehicleLoops.ts';

/** Metres sound goes in a second. */
const SPEED = 343;
/** The most of them at once: a bomb's debris still falls as the next one lands. */
const MOST = 34;
/** Seconds into its recording the Fletcher is overhead, and is loudest. */
const OVERHEAD = 1.68;
/** Closer than this, metres, a blast dulls the player's hearing for a moment. There is no ringing. */
const DEAFENS = 17;
const OPEN_HZ = 20_000;
/** What the gun run is built of: a gun's report, a round landing, and the heavier blow of one in five. */
const GUNS = ['orbit.gatling', 'orbit.beam', 'orbit.blast'] as const;
const BUILT_HZ = 24_000;

/** A blast's layers: the line, its speed, its gain and how long after. */
type Layer = readonly [voice: string, rate: number, gain: number, after?: number];
const BOMB: readonly Layer[] = [
  ['strike.near', 0.72, 1],
  ['strike.body', 0.8, 0.95],
  ['strike.burst', 0.6, 0.6, 0.03],
  ['strike.deep', 0.7, 0.9],
  ['strike.rubble', 0.85, 1.1, 0.7],
  ['strike.rock', 0.9, 0.9, 1],
  ['strike.rubble', 1.05, 0.7, 1.5],
];
/** A shell's; a slug's is smaller, and its crack higher. */
const shellOf = (size: number): readonly Layer[] => [
  ['strike.near', 0.74 / size ** 0.4, size],
  ['strike.body', 0.8, 0.9 * size],
  ['strike.deep', 0.7, 0.8 * size],
  ['strike.rubble', 0.85, 0.9 * size * LESS.orbital, 0.7],
  ['strike.rock', 0.9, 0.7 * size * LESS.orbital, 1],
];
const SLUG = 0.62;

export class StrikeSounds {
  private readonly audio: BaseAudioContext;
  private readonly buses: Buses;
  private readonly bank: Pick<AudioBank, 'peek' | 'buffer'>;
  private readonly live = new Set<AudioScheduledSourceNode>();
  private readonly last = new Map<string, number>();
  private readonly takes = new Takes();
  private readonly wobble = new Wobble();
  private readonly runs = new Map<string, AudioBuffer>();
  private noise: AudioBuffer | undefined;
  private ear: BiquadFilterNode | undefined;

  constructor(audio: BaseAudioContext, buses: Buses, bank: Pick<AudioBank, 'peek' | 'buffer'>) {
    this.audio = audio;
    this.buses = buses;
    this.bank = bank;
  }

  /** Fetches and decodes all of them but the Mastiff's, and the guns' own, before the first is called for. */
  async prepare(): Promise<void> {
    const takes = [...STRIKE_SOUNDS].flatMap((name) => takesOf(soundOf(name)));
    const wanted = takes.filter((id) => !id.startsWith('mastiff.') && !ofGun(id));
    await Promise.all([this.warmTakes(false), ...[...new Set([...wanted, ...GUNS])].map((id) => this.bank.buffer(id))]);
    for (const kind of ['guns', 'hits'] as const) this.gunRun(kind);
  }

  /** Any one of the Mastiff's sounds brings its whole sheet. */
  private fetchMastiff(): void {
    void this.bank.buffer('mastiff.drive').catch(() => undefined);
    void this.warmTakes(true);
  }

  private async warmTakes(mastiff: boolean): Promise<void> {
    const pending = [];
    for (const voice of STRIKE_SOUNDS) {
      if (voice.startsWith('mastiff.') !== mastiff) continue;
      const key = selected(voice);
      if (key) pending.push(this.bank.buffer(key).catch(() => undefined));
    }
    await Promise.all(pending);
  }

  private take(voice: string): Sample | undefined {
    const key = selected(voice);
    return key ? this.bank.peek(key) : undefined;
  }

  play(sound: StrikeSound): void {
    const { voice, far, pan, after = 0 } = sound;
    switch (voice) {
      case 'strike.bomb':
        return this.blast(voice, BOMB, far, pan, 1);
      case 'strike.shell':
        return this.blast(voice, shellOf(1), far, pan, 1);
      case 'strike.slug':
        return this.blast(voice, shellOf(SLUG), far, pan, SLUG);
      case 'strike.whistle':
        return this.whistle(after, far, pan);
      case 'strike.flyby':
        return this.flyby(after, far, pan);
      case 'strike.guns':
      case 'strike.hits':
        return this.volley(voice === 'strike.guns' ? 'guns' : 'hits', after, far, pan);
      case 'strike.ring':
        return this.ring(far, pan);
      case MASTIFF_SHEET.voice:
        return this.fetchMastiff();
      default:
        return this.shot(sound);
    }
  }

  /** Cuts off all of them: the scene has changed. */
  hush(): void {
    for (const src of this.live) src.stop();
    this.live.clear();
    this.last.clear();
    this.hear();
  }

  private panner(pan: number): StereoPannerNode {
    const made = link(this.audio.createStereoPanner(), this.buses.dry);
    made.pan.value = Math.max(-1, Math.min(1, pan));
    return made;
  }
  private filter(type: BiquadFilterType, hertz: number, quality: number, to: AudioNode): BiquadFilterNode {
    const made = link(this.audio.createBiquadFilter(), to);
    made.type = type;
    made.frequency.value = hertz;
    made.Q.value = quality;
    return made;
  }
  /** Plays `src` through `nodes`, and lets them go once it ends. */
  private run(src: AudioScheduledSourceNode, when: number, nodes: readonly AudioNode[], offset = 0): void {
    this.live.add(src);
    src.onended = () => {
      this.live.delete(src);
      for (const node of [src, ...nodes]) node.disconnect();
    };
    if ('buffer' in src) (src as AudioBufferSourceNode).start(when, offset);
    else src.start(when);
  }
  private tooSoon(voice: string, gap: number): boolean {
    const now = this.audio.currentTime;
    if (now - (this.last.get(voice) ?? -9) < gap) return true;
    this.last.set(voice, now);
    return false;
  }

  /** One recording: how loud, how dull and how late, by how far off it is. */
  private shot(
    { voice, far, pan, gain = 1, rate = 1, after = 0, gap = 0.05, exact }: StrikeSound,
    useTake = true,
  ): void {
    const { audio } = this;
    if (this.live.size > MOST || this.tooSoon(voice, gap)) return;
    const line = soundOf(voice);
    const ids = takesOf(line);
    const pick = useTake ? this.take(voice) : undefined;
    const id = pick ? undefined : this.takes.next(voice, ids);
    const sample = pick ?? (id ? this.bank.peek(id) : builtLoop(audio, voice));
    // A bad connection as one was called can have lost its sheet, or a gun's as it came into play.
    if (!sample && id?.startsWith('mastiff.')) this.fetchMastiff();
    else if (!sample && id && ofGun(id)) void this.bank.buffer(id).catch(() => undefined);
    if (!sample) return;
    const own = gainOf((id && line.takes?.[ids.indexOf(id)]) || 0);
    const side = this.panner(pan * Math.min(0.8, far / 6));
    const dull = far > 9 ? [this.filter('lowpass', Math.max(900, 15000 / (1 + (far / 20) ** 1.5)), 0.5, side)] : [];
    const level = gainOn(audio, (effectGain(voice, sample) * own * gain) / (1 + (far / 11) ** 1.35), dull[0] ?? side);
    const src = link(audio.createBufferSource(), level);
    src.buffer = sample.buffer;
    src.playbackRate.value = sample.rate * rate * (exact ? 1 : 1 + (this.wobble.next() - 0.5) * 0.09);
    this.run(src, audio.currentTime + far / SPEED + after, [level, side, ...dull]);
  }

  /** Air: the same three seconds of noise, from a new place in it each time. */
  private air(to: AudioNode, when: number, long: number, nodes: readonly AudioNode[]): void {
    const { audio } = this;
    if (!this.noise) {
      this.noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = this.wobble.next() * 2 - 1;
    }
    const src = link(audio.createBufferSource(), to);
    src.buffer = this.noise;
    src.loop = true;
    this.run(src, when, nodes, this.wobble.next() * 2);
    src.stop(when + long);
  }

  /** Keep the crack and debris on the same arrival clock as the selected blast. */
  private blast(voice: string, layers: readonly Layer[], far: number, pan: number, size: number): void {
    const { audio } = this;
    const when = audio.currentTime + far / SPEED;
    const core = this.take(voice);
    const distance = 1 + (far / 30) ** 1.5;
    if (core) {
      const side = this.panner(pan * 0.35);
      const level = gainOn(audio, effectGain(voice, core) / distance, side);
      const src = link(audio.createBufferSource(), level);
      src.buffer = core.buffer;
      this.run(src, when, [level, side]);
    } else this.rumble(when, pan, (size * gainOf(soundOf(voice).level)) / distance);
    const range = far * 0.6 + (1 - size) * 8;
    for (const [layer, rate, gain, after = 0] of layers) {
      // The selected bomb and shell already carry the full body of the explosion.
      const mix = core ? { gain: gain * 0.2, after: after + (far - range) / SPEED } : { gain, rate, after };
      this.shot({ voice: layer, far: range, pan, ...mix, gap: 0 }, !!core);
    }
    if (far < DEAFENS) this.deafen(when, 1 - far / DEAFENS);
  }

  /** The slug and fallback blasts still use the original low boom and roll. */
  private rumble(when: number, pan: number, near: number): void {
    const { audio } = this;
    const low = this.panner(pan * 0.35);
    const boom = gainOn(audio, 0.0001, low);
    const tone = link(audio.createOscillator(), boom);
    tone.frequency.setValueAtTime(74, when);
    tone.frequency.exponentialRampToValueAtTime(25, when + 1.5);
    boom.gain.setValueAtTime(0.0001, when);
    boom.gain.exponentialRampToValueAtTime(1.15 * near, when + 0.015);
    boom.gain.exponentialRampToValueAtTime(0.0002, when + 2.1);
    this.run(tone, when, [boom, low]);
    tone.stop(when + 2.2);
    const wide = this.panner(pan * 0.35);
    const roll = gainOn(audio, 0.0001, wide);
    const tail = this.filter('lowpass', 900, 0.4, roll);
    roll.gain.setValueAtTime(0.0001, when);
    roll.gain.exponentialRampToValueAtTime(0.7 * near, when + 0.02);
    roll.gain.exponentialRampToValueAtTime(0.12 * near, when + 0.9);
    roll.gain.exponentialRampToValueAtTime(0.0001, when + 4.4);
    tail.frequency.setValueAtTime(3200, when);
    tail.frequency.exponentialRampToValueAtTime(260, when + 0.8);
    tail.frequency.exponentialRampToValueAtTime(90, when + 4);
    this.air(tail, when, 4.5, [tail, roll, wide]);
  }

  /** Standing close dulls all the effects for a moment, by a filter that is there only while it does. */
  private deafen(when: number, hard: number): void {
    const { effects, out } = this.buses;
    if (!this.ear) {
      this.ear = this.filter('lowpass', OPEN_HZ, -3, out);
      effects.disconnect(out);
      effects.connect(this.ear);
    }
    const { frequency } = this.ear;
    frequency.cancelScheduledValues(when);
    frequency.setValueAtTime(OPEN_HZ, when + 0.05);
    frequency.exponentialRampToValueAtTime(OPEN_HZ * (0.03 + 0.4 * (1 - hard)), when + 0.16);
    frequency.setTargetAtTime(OPEN_HZ, when + 0.5 + hard, 0.75);
    // A silent tone keeps the time until it is whole again; a later blast's keeps it longer.
    const mine = this.ear;
    const still = gainOn(this.audio, 0, out);
    const clock = link(this.audio.createOscillator(), still);
    this.last.set('ear', when);
    clock.onended = () => {
      clock.disconnect();
      still.disconnect();
      if (this.ear === mine && this.last.get('ear') === when) this.hear();
    };
    clock.start(when);
    clock.stop(when + 0.5 + hard + 6);
  }
  private hear(): void {
    if (!this.ear) return;
    const { effects, out } = this.buses;
    effects.connect(out);
    effects.disconnect(this.ear);
    this.ear.disconnect();
    this.ear = undefined;
  }

  /** A shell coming in: air torn faster and lower as it nears. A rush, never a scream. */
  private whistle(long: number, far: number, pan: number): void {
    const { audio } = this;
    const when = audio.currentTime;
    const distance = 1 + (far / 34) ** 1.5;
    const sample = this.take('strike.whistle');
    if (sample) {
      // End on impact. A short warning joins the descent in progress instead of pitching it ever higher.
      const duration = sample.buffer.duration;
      const span = long > 0 ? long : duration;
      const rate = Math.min(2.2, duration / span);
      const side = this.panner(pan * 0.5);
      const level = gainOn(audio, 0, side);
      level.gain.setValueAtTime(0, when);
      level.gain.linearRampToValueAtTime(
        effectGain('strike.whistle', sample) / distance,
        when + Math.min(0.01, span / 4),
      );
      const src = link(audio.createBufferSource(), level);
      src.buffer = sample.buffer;
      src.playbackRate.value = rate;
      this.run(src, when, [level, side], Math.max(0, duration - span * rate));
      return;
    }
    const near = gainOf(soundOf('strike.whistle').level) / distance;
    const swell = (most: number, peak: number, to: AudioNode) => {
      const made = gainOn(audio, 0.0001, to);
      made.gain.setValueAtTime(0.0001, when);
      made.gain.exponentialRampToValueAtTime(most * near, when + long * peak);
      made.gain.exponentialRampToValueAtTime(0.0002, when + long + 0.05);
      return made;
    };
    const [side, under] = [this.panner(pan * 0.5), this.panner(pan * 0.5)];
    const rush = swell(0.5, 0.94, side);
    const torn = this.filter('bandpass', 1500, 1.1, rush);
    torn.frequency.setValueAtTime(1500, when);
    torn.frequency.exponentialRampToValueAtTime(420, when + long);
    this.air(torn, when, long + 0.1, [torn, rush, side]);
    const weight = swell(0.8, 0.96, under);
    const deep = this.filter('lowpass', 420, 0.5, weight);
    this.air(deep, when, long + 0.1, [deep, weight, under]);
  }

  /** The Fletcher's own pass, started so its loudest moment meets the jet overhead, `over` seconds from now. */
  private flyby(over: number, far: number, pan: number): void {
    const { audio } = this;
    const sample = this.take('strike.flyby') ?? this.bank.peek(soundOf('strike.flyby').recording ?? '');
    if (!sample) return;
    const now = audio.currentTime;
    const start = now + over - OVERHEAD;
    if (now - start >= sample.buffer.duration) return;
    const side = this.panner(-pan * 0.55);
    side.pan.setValueAtTime(-pan * 0.55, now);
    side.pan.linearRampToValueAtTime(pan * 0.55, now + Math.max(0, over) + 1);
    const level = gainOn(audio, effectGain('strike.flyby', sample) / (1 + (far / 60) ** 2), side);
    const src = link(audio.createBufferSource(), level);
    src.buffer = sample.buffer;
    this.run(src, Math.max(now, start), [level, side], Math.max(0, now - start));
  }

  /** The whole gun run in one voice each for the guns and for the rounds landing, on the same uneven beat as the
   *  Fletcher's pass in the siege (`fletcherSound.ts`). */
  private gunRun(kind: 'guns' | 'hits'): AudioBuffer | undefined {
    const made = this.runs.get(kind);
    if (made) return made;
    const [gun, cannon, blast] = GUNS.map((id) => this.bank.peek(id));
    if (!gun || !cannon || !blast) return undefined;
    const { rounds, rate } = GUN_RUN;
    const out = this.audio.createBuffer(1, Math.floor(BUILT_HZ * (rounds / rate + 1.6)), BUILT_HZ);
    const to = out.getChannelData(0);
    const lay = ({ buffer }: Sample, start: number, level: number, pitch: number, tail: number) => {
      const from = buffer.getChannelData(0);
      const stride = (buffer.sampleRate * pitch) / BUILT_HZ;
      const first = Math.round(start * BUILT_HZ);
      const long = Math.min(Math.floor((from.length - 1) / stride), to.length - first, Math.round(tail * BUILT_HZ));
      const fade = Math.min(long * 0.29, BUILT_HZ * 0.075);
      for (let i = 0; i < long; i++) {
        const [spot, whole] = [i * stride, Math.floor(i * stride)];
        const value = from[whole]! + (from[whole + 1]! - from[whole]!) * (spot - whole);
        to[first + i]! += value * level * Math.min(1, (long - 1 - i) / fade);
      }
    };
    for (let i = 0; i < rounds; i++) {
      const [share, odd, side] = [i / (rounds - 1), Math.sin(i * 2.47), i % 2 ? -1 : 1];
      if (kind === 'guns') lay(gun, i / rate, 0.6 + 0.35 * share, 0.79 + side * 0.039 + odd * 0.026, 0.2);
      else {
        lay(cannon, i / rate, 0.55 + 0.3 * share, 1 + odd * 0.16, 0.31);
        if (i % 5 === 0 || i === rounds - 1) lay(blast, i / rate, 0.4 + 0.25 * share, 0.87 + odd * 0.093, 1.23);
      }
    }
    let top = 0;
    for (const value of to) top = Math.max(top, Math.abs(value));
    if (top) for (let i = 0; i < to.length; i++) to[i]! *= 0.9 / top;
    this.runs.set(kind, out);
    return out;
  }
  /** `after` seconds from now at its source. The rounds outrun the sound of the guns, so they land first. One that was
   *  due before now is heard from where it would be, and not at all once it would be over. */
  private volley(kind: 'guns' | 'hits', after: number, far: number, pan: number): void {
    const { audio } = this;
    const buffer = this.gunRun(kind);
    if (!buffer) return;
    const due = audio.currentTime + after + far / SPEED;
    const [when, ends] = [Math.max(audio.currentTime, due), due + buffer.duration];
    if (ends <= when) return;
    const guns = kind === 'guns';
    const side = this.panner(-pan * 0.4);
    side.pan.setValueAtTime(-pan * 0.4, when);
    side.pan.linearRampToValueAtTime(pan * 0.4, ends);
    const dull = this.filter('lowpass', Math.max(2200, 15000 / (1 + (far / 45) ** 1.4)), 0.5, side);
    const own = effectGain('strike.' + kind, { buffer, gain: 1 });
    const level = gainOn(audio, own / (1 + (far / (guns ? 90 : 26)) ** 1.3), dull);
    const src = link(audio.createBufferSource(), level);
    src.buffer = buffer;
    if (guns) {
      src.playbackRate.setValueAtTime(1.09, when);
      src.playbackRate.linearRampToValueAtTime(0.93, ends);
    }
    this.run(src, when, [level, dull, side], when - due);
  }

  /** A case ringing on the ground: two thin partials, gone in a blink. */
  private ring(far: number, pan: number): void {
    const { audio } = this;
    if (far > 16 || this.live.size > MOST || this.tooSoon('strike.ring', 0.035)) return;
    const when = audio.currentTime;
    const near = gainOf(soundOf('strike.ring').level) / (1 + (far / 5) ** 1.4);
    const partials = [
      [2650 + this.wobble.next() * 900, 0.03],
      [5100 + this.wobble.next() * 1300, 0.016],
    ] as const;
    for (const [hertz, loud] of partials) {
      const side = this.panner(pan * 0.7);
      const level = gainOn(audio, loud * near, side);
      level.gain.setTargetAtTime(0, when + 0.004, 0.035 + 0.03 * this.wobble.next());
      const tone = link(audio.createOscillator(), level);
      tone.frequency.value = hertz;
      this.run(tone, when, [level, side]);
      tone.stop(when + 0.3);
    }
  }
}
