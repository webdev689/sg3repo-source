// How loud a recorded sound is, and the gain that levels it, as No Shores levels every recording it plays (its
// `soundMeasure.ts`): measured once from the samples, and played by those numbers alone.

import type { Sample } from './audioBank.ts';
import {
  EFFECTS_LIFT,
  FIGHT_LEVEL,
  LANDING_LEVEL,
  MOMENT_LEVEL,
  RELOAD_LEVEL,
  STEP_LEVEL,
  TRIM,
} from './scoreTables.ts';

/** The peak a recorded sound is levelled to; and the loudness none passes, as its loudest 20 ms (-24 dBFS): a held
 *  tone levelled by its peak alone sounds far louder than a click. */
const PEAK = 0.3;
const LOUD = 0.063;
const WINDOW_S = 0.02;

const levels = new WeakMap<AudioBuffer, number>();

// The shell names a hard landing's step separately. A beacon's drop plays the same take by its own name.
function shareOf(name: string): number {
  if (name === 'step') return STEP_LEVEL;
  if (name === 'landing') return LANDING_LEVEL;
  const moment = MOMENT_LEVEL[name];
  if (moment !== undefined) return moment;
  return name.startsWith('reload') ? RELOAD_LEVEL : FIGHT_LEVEL;
}

/** The gain effect `name` plays `sample` at, at its start and at every later follow of it: levelled by the rule, as No
 *  Shores levels its own, not by its file's gain, at its use's own gain in the mix and its share (a footstep under the
 *  rest), all lifted alike; a mono take with the 3 dB the equal-power panner takes back, even at its centre; and in a
 *  mission, the code's trim. */
export function effectGain(
  name: string,
  sample: Pick<Sample, 'buffer' | 'gain' | 'route' | 'level'>,
  mission: boolean,
): number {
  const level = (sample.level ?? levelOf(sample.buffer)) * (sample.route ?? sample.gain) * shareOf(name) * EFFECTS_LIFT;
  const mono = sample.buffer.numberOfChannels === 1 ? Math.SQRT2 : 1;
  return level * mono * (mission ? 0.9 * (TRIM[name] ?? 1) : 1);
}

/** How much `buffer` is turned up or down: its peak to PEAK, unless its loudest WINDOW_S would then pass LOUD. */
export function levelOf(buffer: AudioBuffer): number {
  const known = levels.get(buffer);
  if (known !== undefined) return known;
  let [peak, loudest] = [0, 0];
  // Measured over the whole of a sound shorter than the window.
  const window = Math.max(1, Math.min(buffer.length, Math.round(buffer.sampleRate * WINDOW_S)));
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    let sum = 0;
    for (let index = 0; index < samples.length; index++) {
      const sample = samples[index] ?? 0;
      peak = Math.max(peak, Math.abs(sample));
      sum += sample * sample - (index >= window ? (samples[index - window] ?? 0) ** 2 : 0);
      if (index >= window - 1) loudest = Math.max(loudest, sum / window);
    }
  }
  const level = Math.min(PEAK / Math.max(0.01, peak), LOUD / Math.max(1e-4, Math.sqrt(loudest)));
  levels.set(buffer, level);
  return level;
}
