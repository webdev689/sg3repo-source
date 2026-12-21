// Mixer connections, limiting and phase-preserving transitions shared by music and effects.
import type { MixLevels } from '../platform/messages.ts';
import type { Sample } from './audioBank.ts';
import { LIMITER, ECHOES } from './scoreTables.ts';

/** A sound playing through a gain of its own: a cue's loop, a room's, or an effect, which `effect` names. */
export interface Voice {
  readonly src: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly effect?: string;
}

export interface Effect extends Voice {
  readonly effect: string;
  readonly actor?: number;
  readonly start: number;
  readonly pan: AudioParam;
}

export interface Loop extends Voice {
  readonly base: number;
  readonly settled: number;
}

/** The score's buses: the master and its limiter's input `out`, the effects dry and into the room's echoes, the
 *  music, the rooms' loops. */
export interface Buses {
  readonly master: GainNode;
  readonly effects: GainNode;
  readonly music: GainNode;
  readonly dry: GainNode;
  readonly field: GainNode;
  readonly rifles: GainNode;
  readonly motors: BiquadFilterNode;
  readonly speech: GainNode;
  readonly score: GainNode;
  readonly focus: GainNode;
  readonly home: GainNode;
  readonly environment: GainNode;
  readonly roomBus: GainNode;
  readonly wet: GainNode;
}

export const link = <T extends AudioNode>(node: T, to: AudioNode): T => {
  node.connect(to);
  return node;
};

export function gainOn(audio: BaseAudioContext, value: number, to: AudioNode): GainNode {
  const made = link(audio.createGain(), to);
  made.gain.value = value;
  return made;
}

// Sol Court shares the music setting but bypasses the mission's blast envelope.
export const homeGain = (music = 1) => 0.82 * music;

/** The score's buses on `audio`, its master at `level`. */
export function wire(audio: BaseAudioContext, level: number, voiceLevel: number, levels: MixLevels = {}): Buses {
  const master = gainOn(audio, level, audio.destination);
  // Preserve transients up to 2.5 full-scale at the bus before limiting.
  const shaper = link(audio.createWaveShaper(), master);
  shaper.curve = LIMITER;
  shaper.oversample = '2x';
  const out = gainOn(audio, 0.4, shaper);
  // One user fader after the dry and echo sends keeps their original balance.
  const effects = gainOn(audio, levels.effects ?? 1, out);
  const dry = gainOn(audio, 0.946, effects);
  const field = gainOn(audio, 1, dry);
  const rifles = gainOn(audio, 1, field);
  const motors = link(audio.createBiquadFilter(), field);
  motors.type = 'peaking';
  motors.frequency.value = 1450;
  motors.Q.value = 0.72;
  motors.gain.value = 0;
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
  const home = gainOn(audio, homeGain(levels.music), focus);
  const wet = audio.createGain();
  wet.gain.value = 0;
  const filter = link(audio.createBiquadFilter(), wet);
  filter.type = 'lowpass';
  filter.frequency.value = 2530;
  filter.Q.value = -1.5;
  dry.connect(filter);
  for (const [delay, level, pan] of ECHOES) {
    const echo = gainOn(audio, level, effects);
    const panner = link(audio.createStereoPanner(), echo);
    panner.pan.value = pan;
    const line = link(audio.createDelay(0.33), panner);
    line.delayTime.value = delay;
    wet.connect(line);
  }
  return { master, effects, music, dry, field, rifles, motors, speech, score, environment, roomBus, wet, focus, home };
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
export function fadeOut(old: Loop, t: number, duration: number): void {
  const param = old.gain.gain;
  if (old.settled > t || Math.abs(param.value - old.base) > 0.0003) {
    release(old, t, duration);
    return;
  }
  const value = param.value;
  param.cancelScheduledValues(t);
  param.setValueAtTime(value, t);
  for (let i = 1; i <= 16; i++)
    param.linearRampToValueAtTime(value * Math.cos((Math.PI * i) / 32), t + (duration * i) / 16);
  old.src.stop(t + duration + 0.015);
}

/** Retain phase when two narrative cues share a recording and speed. */
export function blend(
  audio: BaseAudioContext,
  old: Loop | null,
  sample: Sample,
  bus: GainNode,
  level: number,
  t: number,
  fade: number,
  phase: number,
): Loop {
  const base = level * sample.gain;
  if (old && old.src.buffer === sample.buffer && Math.abs(old.src.playbackRate.value - sample.rate) < 0.0001) {
    ease(old.gain.gain, t, base, fade);
    return { ...old, base, settled: t + fade };
  }
  if (old) fadeOut(old, t, fade);
  const gain = gainOn(audio, 0, bus);
  const src = link(audio.createBufferSource(), gain);
  src.buffer = sample.buffer;
  src.loop = true;
  src.playbackRate.value = sample.rate;
  gain.gain.setValueAtTime(0, t);
  for (let i = 1; i <= 16; i++)
    gain.gain.linearRampToValueAtTime(base * Math.sin((Math.PI * i) / 32), t + (fade * i) / 16);
  src.onended = () => {
    src.disconnect();
    gain.disconnect();
  };
  src.start(t, phase % sample.buffer.duration);
  return { src, gain, base, settled: t + fade };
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

/** Lift the active loop or its percussion layer at a combat transient. */
export function surge(current: string, track: Loop | null, intensity: Loop | null, t: number): void {
  if (current === 'pumps') return;
  if (!intensity) {
    // The v3 battle loop carries its own percussion: lift the whole loop.
    if (!track || !['hunt', 'siege', 'bulwark'].includes(current)) return;
    const { gain, base } = track;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(base * 1.18, t, 0.115);
    gain.gain.setTargetAtTime(base, t + 2.1, 0.89);
    return;
  }
  const { gain, base } = intensity;
  if (Reflect.has(gain.gain, 'cancelAndHoldAtTime')) gain.gain.cancelAndHoldAtTime(t);
  else {
    const value = gain.gain.value;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(value, t);
  }
  gain.gain.setTargetAtTime(base * 1.32, t, 0.145);
  gain.gain.setTargetAtTime(base * 0.21, t + 2.15, 0.86);
}
