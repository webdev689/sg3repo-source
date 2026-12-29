// One source per cue. Synthesize a material only when first heard, at a fixed native rate so its
// pitch, duration and loudness do not depend on the audio device. Web Audio resamples at playback.
import { attackNames, type AttackName } from '../../../shared/attackNames.ts';
import type { AttackPhase } from '../platform/attackCue.ts';
import { effectGain } from './soundMeasure.ts';
import { takes, type Layer } from './attackTakes.ts';

const RATE = 24000;
const TURN = 2 * Math.PI;
const bank = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
const phases = { wind: 0, strike: 1, hit: 2, held: 3 } as const;
const trims = { wind: 0.66, strike: 0.77, hit: 0.49, held: 0.43 } as const;

// Noise and a tensioned membrane share their envelope, but the rough edge changes much faster
// than the body. A stuttering throat, air leaving a crack and steel each have different resonances.
function layer(out: Float32Array, [kind, delay, duration, from, to, gain]: Layer, seed: number): void {
  const firstSample = delay * (RATE / 1000),
    length = duration * (RATE / 1000);
  const thump = kind === 'pulse';
  const scrape = kind === 'cloth' || kind === 'wet' || kind === 'stone';
  const swell = kind === 'breath' || kind === 'growl' || kind === 'arc';
  const modal = kind === 'glass' || kind === 'metal' || kind === 'bone';
  const first = kind === 'glass' ? 1.43 : kind === 'metal' ? 1.68 : 1.23;
  const second = kind === 'glass' ? 2.87 : kind === 'metal' ? 2.43 : 2.11;
  const onset = swell ? 0.018 * RATE : scrape ? 0.003 * RATE : 0.00065 * RATE;
  const drag = kind === 'growl' ? 0.65 : kind === 'breath' ? 1.27 : 0.89;
  let phase = 0,
    low = 0,
    band = 0,
    jitter = 0,
    air = 0,
    grain = 0;
  for (let i = 0; i < length; i++) {
    const time = i / length,
      tail = 1 - time;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    jitter += (noise - jitter) * 0.036;
    grain += (noise - grain) * 0.006;
    air += (noise - air) * 0.68;
    const frequency = to + (from - to) * (thump ? tail ** 13 : tail);
    phase += ((TURN * frequency) / RATE) * (1 + jitter * (kind === 'growl' ? 0.48 : 0.052));
    // Keep the state-variable filter below its stability limit even when the source squeals.
    const centre = kind === 'growl' ? frequency * 5 : kind === 'pulse' ? frequency * 3 : frequency;
    const step = Math.min(0.72, (TURN * centre) / RATE);
    low += step * band;
    band += step * (noise - low - band * drag);
    const rise = Math.min(1, i / onset);
    const env = gain * rise * (swell ? Math.min(1, tail * 4) * (0.46 + 0.54 * Math.sin(time * 3.08)) : tail * tail);
    let wave;
    if (modal) {
      const bite = kind === 'bone' ? 1.85 : 1;
      wave =
        band * 0.65 +
        Math.sin(phase) * 0.43 +
        tail * (0.31 * Math.sin(phase * first) + 0.26 * Math.sin(phase * second));
      wave = wave * (1 - time * 0.72) + air * bite * Math.max(0, 1 - i / 293);
    } else if (thump) {
      wave =
        Math.sin(phase) * 0.79 +
        0.32 * Math.sin(phase * 2.02) * tail +
        band * 0.58 +
        air * 0.52 * Math.max(0, 1 - i / 330);
    } else if (kind === 'growl') {
      const throat = Math.sin(phase + Math.sin(phase * 0.42) * 1.33);
      wave = (throat * 0.47 + band * (0.55 + 0.65 * throat) + Math.sin(phase * 2.5) * 0.25) * (1 + grain * 4);
    } else if (kind === 'arc') {
      const carrier = Math.sin(phase + Math.sin(phase * 0.574) * 1.34);
      wave =
        (carrier * 0.54 + 0.21 * Math.sin(phase * 1.81) + 0.41 * band + 0.19 * air) *
        (0.84 + 0.16 * Math.sin(phase * 0.17));
    } else if (scrape) {
      const rough = Math.min(2.8, 0.3 + Math.abs(grain) * 19 + Math.abs(jitter) * 3.3);
      wave =
        kind === 'stone'
          ? (low * 0.96 + band * 0.74 + air * 0.17) * rough
          : kind === 'wet'
            ? (band * 1.08 + low * 0.49) * rough * (0.43 + 0.57 * Math.sin(phase * 0.073 + grain * 9))
            : (0.95 * band + air * 0.13) * rough;
    } else wave = band * 1.38 + 0.25 * low + air * 0.087;
    out[firstSample + i] = out[firstSample + i]! + wave * env;
  }
}

function render(audio: BaseAudioContext, layers: readonly Layer[], seed: number): AudioBuffer {
  const length = Math.max(...layers.map(([, start, duration]) => start + duration));
  const buffer = audio.createBuffer(1, (length + 14) * (RATE / 1000), RATE);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < layers.length; i++) layer(data, layers[i]!, seed + Math.imul(i + 1, 0x7b63d85));
  // High-pass the mixed transient, soften only overloaded samples and taper out the filter tail.
  let mean = 0;
  for (let i = 0; i < data.length; i++) {
    const value = data[i]!;
    mean += (value - mean) * 0.007;
    const sample = value - mean;
    data[i] = (sample / (1 + Math.abs(sample))) * Math.min(1, (data.length - i - 1) / 169);
  }
  return buffer;
}

/** Playback and audition share the exact take, trim, and deterministic small change of speed. */
export function attackSample(audio: BaseAudioContext, move: AttackName, phase: AttackPhase, variation = 0) {
  const index = phases[phase];
  const key = move + '.' + phase;
  const cache = bank.get(audio) ?? new Map<string, AudioBuffer>();
  let buffer = cache.get(key);
  if (!buffer) {
    const parts = takes[move];
    const layers = parts[index] ?? parts[2];
    buffer = render(audio, layers, Math.imul(attackNames.indexOf(move) * 4 + index + 1, 0x1b873593));
    cache.set(key, buffer);
    bank.set(audio, cache);
  }
  const rate = [1, 0.978, 1.038, 0.958, 1.017][Math.abs(variation | 0) % 5]!;
  return { buffer, rate, gain: trims[phase] };
}

export const attackLevel = (sample: ReturnType<typeof attackSample>) => effectGain('attack', sample);
