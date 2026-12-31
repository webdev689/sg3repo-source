// Mixer connections, limiting and phase-preserving transitions shared by music and effects.
import type { MixLevels, Spot } from '../platform/messages.ts';
import type { HeldSound } from '../platform/strikeSounds.ts';
import { AXIS, HEARD } from '../platform/introStage.ts';
import type { Sample } from './audioBank.ts';
import { gunReport, MUSIC, soundOf } from '../platform/soundSheet.ts';
import { ECHOES, interrupts, MOST_VOICES, reportRank, victim, Wobble } from './scoreTables.ts';
import { reflections } from './shiftAcoustics.ts';
import { watchReport, type FoundryReport } from './foundrySound.ts';
import { place } from './placedSound.ts';
import { effectGain } from './soundMeasure.ts';

/** A sound playing through a gain of its own: a cue's loop, a room's, or an effect, which `effect` names. */
export interface Voice {
  readonly src: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly effect?: string;
}

export interface Effect extends Voice {
  readonly effect: string;
  readonly axis?: boolean;
  readonly actor?: number;
  readonly start: number;
  /** None where it plays from a point in the world, `at`. */
  readonly pan?: AudioParam | undefined;
  readonly at?: Spot;
}

export interface Loop extends Voice {
  readonly base: number;
  readonly settled: number;
}

/** Automate only the flats recording playing under this film. Blend and release cancel this loop's
 *  remaining ramps on a cut. The ambience fader and every other sound in the room stay independent. */
export function axisWind(loop: Loop, begin: number): void {
  const points = [
    [0, 1],
    [AXIS.dims - 3.2, 1],
    [AXIS.dims - 0.15, 0.07],
    [AXIS.shows + 1.4, 0.07],
    [AXIS.strikes - 0.2, 0.68],
    [AXIS.strikes + 0.04, 0.01],
    [HEARD, 0.01],
    [AXIS.struck, 1.12],
    [AXIS.struck + 1.7, 0.06],
    [AXIS.ends - 4, 0.23],
    [AXIS.ends, 0.08],
  ] as const;
  // A late decode can join half way through a ramp. Take over after the room's entrance fade.
  const age = loop.settled - begin;
  const level = loop.gain.gain;
  let prev = 0,
    share = 1;
  for (const [time, gain] of points) {
    if (time > age) {
      if (prev <= age) {
        const start = share + (gain - share) * ((age - prev) / (time - prev));
        level.linearRampToValueAtTime(loop.base * start, loop.settled + Math.min(0.01, (time - age) / 2));
      }
      level.linearRampToValueAtTime(loop.base * gain, begin + time);
    }
    prev = time;
    share = gain;
  }
}

/** The score's buses: the master, under the mix's ceiling, the effects dry and into the room's echoes, the music, the
 *  rooms' loops. */
export interface Buses {
  readonly master: GainNode;
  /** Every bus's sum. */
  readonly out: GainNode;
  readonly effects: GainNode;
  readonly music: GainNode;
  readonly dry: GainNode;
  readonly field: GainNode;
  readonly rifles: GainNode;
  readonly motors: BiquadFilterNode;
  readonly axis: BiquadFilterNode;
  readonly speech: GainNode;
  readonly score: GainNode;
  readonly focus: GainNode;
  readonly home: GainNode;
  readonly environment: GainNode;
  readonly roomBus: GainNode;
  readonly roomTone: BiquadFilterNode;
  readonly wet: GainNode;
}

/** What each side's soldiers fire. */
const rifles = ['crimsonShot', 'jovianShot', 'saturnianShot', 'dorsetShot'];
/** The hostile patrol, Panthers and airstrike, which fade out on a field reset. The player's shots and reload travel
 *  on separate effect clocks. */
export const fieldSound = (effect: string) =>
  rifles.includes(effect) || ['dorsetReload', 'soldierFall', 'strafe', 'panthers'].includes(effect);

/** A planet's own air: its weather and its wildlife, which the player turns up and down with the ambience. */
const airy = (name: string) => name.startsWith('air.');
/** The bus a sound that goes on plays on. */
export const busOfHeld = (
  buses: Pick<Buses, 'motors' | 'roomBus' | 'axis'>,
  voice: string,
  bus?: HeldSound['bus'],
): AudioNode => (bus === 'axis' ? buses.axis : bus === 'ambience' || airy(voice) ? buses.roomBus : buses.motors);
/** The bus the effect `name` plays on. */
export const busOf = (buses: Buses, name: string): AudioNode =>
  rifles.includes(name)
    ? buses.rifles
    : name === 'panthers'
      ? buses.motors
      : fieldSound(name)
        ? buses.field
        : airy(name)
          ? buses.roomBus
          : buses.dry;

export const link = <T extends AudioNode>(node: T, to: AudioNode): T => {
  node.connect(to);
  return node;
};

export function gainOn(audio: BaseAudioContext, value: number, to: AudioNode): GainNode {
  const made = link(audio.createGain(), to);
  made.gain.value = value;
  return made;
}

// Sol Court shares the music setting but bypasses the mission's blast envelope. Its files hold the place's sounds too,
// so they stand 3 dB over the vessel's music, where voices and footsteps are still heard.
const homeGain = (music = 1) => 0.55 * music;

/** Keep the same channel levels before audio unlock and while the mixer is running. */
export function applyMix(buses: Buses | null, time: number, mix: MixLevels): MixLevels {
  const gain = (value = 1) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1);
  const effects = gain(mix.effects),
    music = gain(mix.music),
    ambience = gain(mix.ambience);
  if (buses) {
    buses.effects.gain.setTargetAtTime(effects, time, 0.015);
    buses.music.gain.setTargetAtTime(music, time, 0.015);
    buses.roomBus.gain.setTargetAtTime(ambience, time, 0.015);
    buses.home.gain.setTargetAtTime(homeGain(music), time, 0.015);
  }
  return { effects, music, ambience };
}

/** The whole mix's limit, dBFS, as No Shores holds its own (its `game/uiSounds.ts`). A browser's limiter raises all
 *  it passes by 0.6 of what it takes at full scale (0.57 dB, measured in Chromium); that is taken back off after it. */
const MIX_TOP_DB = -1;
export const MIX_KEPT = 10 ** ((0.6 * MIX_TOP_DB * (1 - 1 / 20)) / 20);
/** The effects' own limit, dBFS, before the mix's: a fight's many sounds at once are held under about half of full
 *  scale rather than clipped, as No Shores holds its world's. Its limiter raises all it passes, under its knee, by
 *  2.9 dB (measured in Chromium), taken back off after it so the effects stand against the music as they did. */
const EFFECTS_TOP_DB = -6;
const EFFECTS_KEPT = 10 ** (-2.905 / 20);
/** What no ear hears, under this many hertz: a recording's rumble is cut before the limiter, which would otherwise
 *  hold everything down for it. */
const SUBSONIC_HZ = 20;
/** The cut's Q, dB: as flat as a filter of its order falls (Butterworth), raising nothing above it. */
const FLAT_Q_DB = 20 * Math.log10(Math.SQRT1_2);
/** What still passes the mix's limiter before it closes (0.4 dB over full scale, measured in Chromium with loud music
 *  under a shot) is rounded off rather than clipped: untouched under 0.9 of full scale, and never past 0.98. */
const SAFETY = Float32Array.from({ length: 2049 }, (_entry, i) => {
  const x = i / 1024 - 1;
  const over = Math.abs(x) - 0.9;
  return over <= 0 ? x : Math.sign(x) * (0.9 + 0.1 * Math.tanh(over / 0.1));
});
/** How loud the buses' sum plays: as the soft clipper this limiter replaced played it, under its knee. */
const SUM = 1.1117;

/** A limiter into `to`: whatever peaks past `threshold` dBFS, softened over `knee` dB, is held there, at once, and let
 *  go over a fifth of a second; the rumble under SUBSONIC_HZ cut before it. Sound goes into the node it returns. */
function ceilingOf(audio: BaseAudioContext, threshold: number, knee: number, to: AudioNode): AudioNode {
  const cut = audio.createBiquadFilter();
  cut.type = 'highpass';
  cut.frequency.value = SUBSONIC_HZ;
  cut.Q.value = FLAT_Q_DB;
  const limit = link(audio.createDynamicsCompressor(), to);
  for (const [param, value] of [
    [limit.threshold, threshold],
    [limit.knee, knee],
    [limit.ratio, 20],
    [limit.attack, 0.002],
    [limit.release, 0.2],
  ] as const)
    param.value = value;
  return link(cut, limit);
}

/** The last of the way to each context's speakers, shared by every mix on it: two mixes held under full scale apart
 *  would still go over it together. */
const tops = new WeakMap<BaseAudioContext, AudioNode>();
function topOf(audio: BaseAudioContext): AudioNode {
  const made = tops.get(audio);
  if (made) return made;
  // Every bus together is held under full scale rather than clipped; under it, as it was.
  const safety = link(audio.createWaveShaper(), audio.destination);
  safety.curve = SAFETY;
  safety.oversample = '2x';
  const top = ceilingOf(audio, MIX_TOP_DB, 0, gainOn(audio, MIX_KEPT, safety));
  tops.set(audio, top);
  return top;
}

/** The score's buses on `audio`, its master at `level`. */
export function wire(audio: BaseAudioContext, level: number, voiceLevel: number, levels: MixLevels = {}): Buses {
  const master = gainOn(audio, level, topOf(audio));
  const out = gainOn(audio, SUM, master);
  // Apply one user fader to both the limited dry signal and its separate room echoes.
  const effects = gainOn(audio, levels.effects ?? 1, out);
  const dry = gainOn(audio, 0.946, ceilingOf(audio, EFFECTS_TOP_DB, 3, gainOn(audio, EFFECTS_KEPT, effects)));
  const field = gainOn(audio, 1, dry);
  const rifles = gainOn(audio, 1, field);
  const motors = link(audio.createBiquadFilter(), field);
  motors.type = 'peaking';
  motors.frequency.value = 1450;
  motors.Q.value = 0.72;
  motors.gain.value = 0;
  // Bring the metal in the Axis forward on small speakers, below the radio band. Keep the strike and the
  // front on the original dry path so their pressure peaks stay intact. All three reach the effects limiter.
  const axis = link(audio.createBiquadFilter(), dry);
  axis.type = 'peaking';
  axis.frequency.value = 640;
  axis.Q.value = 0.88;
  axis.gain.value = 3;
  // Give speech its own send, independent of combat polyphony and room echoes.
  const speech = gainOn(audio, voiceLevel, out);
  // Dialogue and the effects envelope never cancel each other's automation.
  const focus = gainOn(audio, 1, out);
  // Keep the casualty's close sounds and dialogue audible as the blast
  // swallows the room. This trim leaves speech and effect automation intact.
  const environment = gainOn(audio, 1, focus);
  const music = gainOn(audio, levels.music ?? 1, environment);
  const score = gainOn(audio, 1, music);
  const roomBus = gainOn(audio, levels.ambience ?? 1, environment);
  // The open air the owner picked for the flight over Raum goes through this filter, and no other room does.
  // The moving sources still connect directly to the Ambience fader.
  const roomTone = link(audio.createBiquadFilter(), roomBus);
  roomTone.type = 'lowpass';
  roomTone.frequency.value = 620;
  roomTone.Q.value = -3.01; // Web Audio expresses the low-pass Q in dB. Keep the corner flat.
  const home = gainOn(audio, homeGain(levels.music), focus);
  const wet = audio.createGain();
  wet.gain.value = 0;
  const filter = link(audio.createBiquadFilter(), wet);
  filter.type = 'lowpass';
  filter.frequency.value = 2530;
  filter.Q.value = -1.5;
  dry.connect(filter);
  const taps: AudioParam[] = [];
  for (const [delay, level, pan] of ECHOES) {
    const echo = gainOn(audio, level, effects);
    const panner = link(audio.createStereoPanner(), echo);
    panner.pan.value = pan;
    const line = link(audio.createDelay(0.33), panner);
    line.delayTime.value = delay;
    wet.connect(line);
    taps.push(echo.gain);
  }
  reflections(wet, filter.frequency, taps);
  return {
    master,
    out,
    effects,
    music,
    dry,
    field,
    rifles,
    motors,
    axis,
    speech,
    score,
    environment,
    roomBus,
    roomTone,
    wet,
    focus,
    home,
  };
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

/** Rejoin a moving sound from the middle of its sample without a hard edge. */
export function fadeIn(gain: GainNode, t: number): void {
  const level = gain.gain.value;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + 0.033);
}

export function release(voice: Voice, t: number, fade: number): void {
  ease(voice.gain.gain, t, 0, fade);
  voice.src.stop(t + fade + 0.014);
}

// End an interrupted transition at its actual level. Piecewise ramps are interruptible
// even on browsers which reject cancellation in the middle of setValueCurveAtTime.
export function fadeOut(old: Loop, t: number, duration: number, linear = false): void {
  const param = old.gain.gain;
  const now = old.gain.context?.currentTime ?? t;
  if (old.settled > now || (!old.src.loop && Math.abs(param.value - old.base) > 0.0003)) {
    release(old, t, duration);
    return;
  }
  // A cancelled future fade can leave the last ramp far behind us. Anchor a steady loop here
  // or Web Audio can start the new ramp back at that old point, dropping the level at once.
  const value = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(value, now);
  param.setValueAtTime(value, t);
  if (linear) param.linearRampToValueAtTime(0, t + duration);
  else
    for (let i = 1; i <= 16; i++)
      param.linearRampToValueAtTime(value * Math.cos((Math.PI * i) / 32), t + (duration * i) / 16);
  old.src.stop(t + duration + 0.015);
}

// Fade the last bar of a finite cue into its room.
export function lastBar(loop: Loop, end: number): void {
  const level = loop.gain.gain;
  level.setValueAtTime(loop.base, Math.max(loop.settled, end - 2.4));
  level.linearRampToValueAtTime(0, end);
}

/** Retain phase when two narrative cues share a recording and speed. The old fades over `fade` seconds, and the new
 *  comes up over as long, or over `rise`. */
export function blend(
  audio: BaseAudioContext,
  old: Loop | null,
  sample: Sample,
  bus: AudioNode,
  level: number,
  t: number,
  fade: number,
  phase: number,
  {
    rise = fade,
    rejoin = false,
    finish,
  }: {
    rise?: number;
    rejoin?: boolean | undefined;
    finish?: ((source: AudioBufferSourceNode) => void) | undefined;
  } = {},
): Loop {
  const base = level * sample.gain;
  if (
    old &&
    old.src.loop === !finish &&
    old.src.buffer === sample.buffer &&
    Math.abs(old.src.playbackRate.value - sample.rate) < 0.0001
  ) {
    // A room repair must leave an unfolding phrase and its scheduled ending alone.
    if (finish || old.base === base) return old;
    ease(old.gain.gain, t, base, fade);
    return { ...old, base, settled: t + fade };
  }
  if (old) fadeOut(old, t, fade);
  const gain = gainOn(audio, 0, bus);
  const src = link(audio.createBufferSource(), gain);
  src.buffer = sample.buffer;
  src.loop = !finish;
  src.playbackRate.value = sample.rate;
  gain.gain.setValueAtTime(0, t);
  // A rejoining copy adds in phase to the same piece as it fades linearly.
  // Different pieces share power instead, from silence to full level over the entire crossfade.
  if (rejoin) gain.gain.linearRampToValueAtTime(base, t + rise);
  else
    for (let i = 1; i <= 16; i++)
      gain.gain.linearRampToValueAtTime(base * Math.sin((Math.PI * i) / 32), t + (rise * i) / 16);
  const voice = { src, gain, base, settled: t + rise };
  if (finish) lastBar(voice, t + sample.buffer.duration / sample.rate);
  src.onended = () => {
    finish?.(src);
    src.disconnect();
    gain.disconnect();
  };
  // A clock that starts at a bar line still to come has the phase before it: counted back from the loop's end.
  const { duration } = sample.buffer;
  src.start(t, finish ? 0 : phase < 0 ? duration + (phase % duration) : phase % duration);
  return voice;
}

// The radio makes a little space in enemy fire without softening the player's
// weapon, the directional cues in a recording or a warning that they took a hit.
// A cold speech render may have already spent part of the line on this clock.
export class SpeechFocus {
  private until = 0;
  private gain = 0;

  line(buses: Buses, now: number, voice: number, gain: number, until: number) {
    this.until = until;
    this.gain = gain;
    this.mix(buses, now, voice);
  }

  adjust(buses: Buses, now: number, voice: number, gain = this.gain) {
    if (now >= this.until) return;
    this.gain = gain;
    this.mix(buses, now, voice);
  }

  private mix(buses: Buses, now: number, voice: number) {
    const strength = now < this.until ? Math.min(1, Math.max(0, this.gain) * voice) : 0;
    const ease = (param: AudioParam, depth: number, base = 1) => {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(base - depth * strength, now, strength ? 0.032 : 0.14);
      if (strength) param.setTargetAtTime(base, this.until, 0.23);
    };
    ease(buses.focus.gain, 0.46);
    ease(buses.field.gain, 0.19);
    // Rifle bursts share Venn’s midrange. Pull only those transients
    // back for the line, preserving the approaching engines and player fire.
    ease(buses.rifles.gain, 0.64);
    // Leave the low engine note intact. Only its radio band recedes,
    // returning to a flat response as soon as Venn finishes.
    ease(buses.motors.gain, 6.5, 0);
  }
}

/** Waits for the `music` that leads a room's sound, but not for long: the room starts by itself where that is late. */
export const shortly = (music: Promise<unknown>): Promise<unknown> =>
  Promise.race([
    music,
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 45);
      void music.then(() => clearTimeout(timer));
    }),
  ]);

/** Holds the music down under a sound that needs the room, and lets it back up. */
export class Ducking {
  private until = 0;

  hold(buses: Buses, t: number, seconds: number): void {
    const param = buses.score.gain;
    param.cancelScheduledValues(t);
    param.setTargetAtTime(0.57, t, 0.055);
    this.until = Math.max(this.until, t + seconds);
    param.setTargetAtTime(1, this.until, 0.34);
  }

  /** Lets it up at once, where it is still held at `t`, or `always`. */
  lift(buses: Buses | null, t: number, always = true): void {
    if (!always && this.until <= t) return;
    this.until = t;
    const param = buses?.score.gain;
    param?.cancelScheduledValues(t);
    param?.setTargetAtTime(1, t, 0.12);
  }
}

/** Lift a fight's music at a combat transient. */
export function surge(current: string, track: Pick<Loop, 'gain' | 'base' | 'settled'> | null, t: number): void {
  const cue = MUSIC[current];
  // A shot before the downbeat or during the crossfade would cancel the scheduled rise.
  if (!cue?.fight || !track || t <= track.settled) return;
  const { gain, base } = track;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setTargetAtTime(base * 1.18, t, 0.115);
  gain.gain.setTargetAtTime(base, t + 2.1, 0.89);
}

export type EffectSample = Sample & { actor?: number; offset?: number; start?: number; at?: Spot };

/** The takes that already have enough low end to cross their original loudness targets at the full boost. */
const FULL_BASS = new Set([
  'plasma',
  'gatling',
  'fireBreacher1',
  'fireMarshal1',
  'fireOracleBurst',
  'fireThresher1',
  'fireUndertowBurst',
]);

/** The dry recording still sets the shot's level. Emphasise its first pressure wave and brief crack,
 * then let the tail play flat. Each round owns its envelopes even if several start in one frame.
 * Keep spatial fire out of this path, including a squadmate using the same recording. */
function closeReport(audio: BaseAudioContext, to: AudioNode, start: number, name: string) {
  const peak = (destination: AudioNode, frequency: number, decibels: number, hold: number, end: number) => {
    const node = link(audio.createBiquadFilter(), destination);
    node.type = 'peaking';
    node.frequency.value = frequency;
    node.Q.value = 0.84;
    node.gain.setValueAtTime(decibels, start);
    node.gain.setValueAtTime(decibels, start + hold);
    node.gain.linearRampToValueAtTime(0, start + end);
    return node;
  };
  // A broad low bell reaches the upper bass on smaller speakers without lifting the whole subwoofer band.
  // Even the fastest fully tuned carbine (1,014 rpm) has 59 ms between rounds.
  const boost = FULL_BASS.has(name) ? 4 : 6.5;
  const body = peak(to, 109, boost, 0.024, 0.056);
  const crack = peak(body, 2600, 2.2, 0.005, 0.018);
  return {
    input: crack,
    disconnect() {
      crack.disconnect();
      body.disconnect();
    },
  };
}

/** The score's shared voice budget and the way each admitted effect affects the music. */
export class EffectMixer {
  readonly active = new Map<AudioBufferSourceNode, Effect>();
  readonly ducking = new Ducking();
  private readonly wobble = new Wobble();

  /** A cut must also invalidate an unplayed reload awaiting a cold download. */
  cutReload(audio: BaseAudioContext, pending: Map<string, number>): void {
    for (const name of pending.keys()) if (interrupts('equip', name)) pending.delete(name);
    this.cut(audio, (effect, { at }) => !at && interrupts('equip', effect), 0.05);
  }

  /** Suspending Web Audio freezes scheduled starts, which otherwise fire on resume. */
  cancelReports(audio: BaseAudioContext): void {
    this.cut(audio, (name, voice) => gunReport(name) && voice.start > audio.currentTime, 0);
  }

  cut(audio: BaseAudioContext | null, matches: (effect: string, voice: Effect) => boolean, fade: number): void {
    if (!audio) return;
    for (const [src, voice] of this.active) {
      if (!matches(voice.effect, voice)) continue;
      if (voice.start > audio.currentTime && gunReport(voice.effect)) src.stop(0);
      else release(voice, audio.currentTime + 0.002, fade);
      this.active.delete(src);
    }
  }

  admit(
    audio: BaseAudioContext,
    buses: Buses,
    current: string,
    track: Pick<Loop, 'gain' | 'base' | 'settled'> | null,
    name: string,
    side: number,
    sample: EffectSample,
    t: number,
    film?: FoundryReport,
    scene = current,
  ): void {
    // Keep the Fletcher pass and staged Bulwark collapse intact when many
    // contacts land in a single video frame. Choose the oldest lowest rank.
    if (this.active.size >= MOST_VOICES) {
      const oldest = victim(
        Array.from(
          this.active,
          ([src, { effect, at, start }]) => [src, effect, reportRank(effect, !!at, t - start)] as const,
        ),
        name,
        reportRank(name, !!sample.at),
      );
      const voice = oldest && this.active.get(oldest);
      if (!oldest || !voice) return;
      release(voice, t, 0.013);
      this.active.delete(oldest);
    }
    const bus = busOf(buses, name);
    const local = !sample.at && (gunReport(name) || ['plasma', 'gun', 'beam', 'auto', 'gatling'].includes(name));
    const report = local ? closeReport(audio, bus, t, name) : undefined;
    const gain = gainOn(audio, effectGain(name, sample), report?.input ?? bus);
    const panner = link(place(audio, name, side, t, sample.at), gain);
    const src = link(audio.createBufferSource(), panner);
    src.buffer = sample.buffer;
    src.playbackRate.value = sample.rate * (1 + (this.wobble.next() - 0.5) * 2 * (soundOf(name).stray ?? 0));
    const { actor, at } = sample;
    const start = sample.start ?? t - (sample.offset ?? 0);
    const whose = { ...(actor !== undefined && { actor }), ...(at && { at }) };
    this.active.set(src, { src, gain, effect: name, pan: panner.pan, start, ...whose, axis: scene === 'axis' });
    if ((name === 'panthers' || name === 'strafe') && sample.offset) fadeIn(gain, t);
    if (soundOf(name).lifts) surge(current, track, t);
    const ducked = (soundOf(name).ducks ?? 0) - (name === 'strafe' ? (sample.offset ?? 0) : 0);
    if (ducked > 0) this.ducking.hold(buses, t, ducked);
    const detach = film && watchReport(film.signal, src, this.active);
    src.onended = () => {
      detach?.();
      src.disconnect();
      panner.disconnect();
      gain.disconnect();
      report?.disconnect();
      this.active.delete(src);
    };
    src.start(t, sample.offset ?? 0);
  }
}
