// Mixer connections, limiting and phase-preserving transitions shared by music and effects.
import type { Sample } from './audioBank.ts';
import { LIMITER, ECHOES } from './scoreTables.ts';

/** A sound playing through a gain of its own: a cue's loop, a room's, or an effect, which `effect` names. */
export interface Voice {
  readonly src: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly effect?: string;
}

export interface Loop extends Voice {
  readonly base: number;
  readonly settled: number;
}

/** The score's buses: the master and its limiter's input `out`, the effects dry and into the room's echoes, the
 *  music, the rooms' loops. */
export interface Buses {
  readonly master: GainNode;
  readonly dry: GainNode;
  readonly speech: GainNode;
  readonly score: GainNode;
  readonly focus: GainNode;
  readonly home: GainNode;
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

/** The score's buses on `audio`, its master at `level`. */
export function wire(audio: BaseAudioContext, level: number, voiceLevel: number): Buses {
  const master = gainOn(audio, level, audio.destination);
  // Preserve transients up to 2.5 full-scale at the bus before limiting.
  const shaper = link(audio.createWaveShaper(), master);
  shaper.curve = LIMITER;
  shaper.oversample = '2x';
  const out = gainOn(audio, 0.4, shaper);
  const dry = gainOn(audio, 0.946, out);
  // Give speech its own send, independent of combat polyphony and room echoes.
  const speech = gainOn(audio, voiceLevel, out);
  // Dialogue and the effects envelope never cancel each other's automation.
  const focus = gainOn(audio, 1, out);
  const score = gainOn(audio, 1, focus);
  const roomBus = gainOn(audio, 1, focus);
  const home = gainOn(audio, 0.82, focus);
  const wet = audio.createGain();
  wet.gain.value = 0;
  const filter = link(audio.createBiquadFilter(), wet);
  filter.type = 'lowpass';
  filter.frequency.value = 3260;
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
  return { master, dry, speech, score, roomBus, wet, focus, home };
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
  src.loopEnd = Math.min(sample.buffer.duration, sample.loop ?? sample.buffer.duration);
  src.start(t, phase % src.loopEnd);
  return { src, gain, base, settled: t + fade };
}
