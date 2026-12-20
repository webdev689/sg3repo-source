// A single voice for the whole pass. The pilot can pause mid-burst without drifting,
// and a salvo cannot push the player, Venn or falling soldiers out of the mixer.
import { pantherLine, passSpan as DURATION } from '../platform/panthers.ts';
import type { AudioBank, Sample } from './audioBank.ts';

const RATE = 24_000; // source rate of the v3 effects

const HALF_CYCLE = 0.5 / 10.4;
const SHOTS = 60;

export async function fletcherSound(
  audio: Pick<BaseAudioContext, 'createBuffer'>,
  bank: Pick<AudioBank, 'buffer'>,
  jet: Sample,
): Promise<Sample> {
  // Reuse the decoded masters. A missing accent must not silence the aircraft.
  let failed = false;
  const [gun, cannon, blast] = await Promise.all(
    ['orbit.gatling', 'orbit.beam', 'orbit.blast'].map((id) =>
      bank.buffer(id).catch(() => {
        failed = true;
        return undefined;
      }),
    ),
  );
  const buffer = audio.createBuffer(2, Math.round(RATE * DURATION), RATE);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  // The compact mono sources have already been resampled to the device. Resample
  // into one stereo clip once on approach, never per animation frame.
  function add(sample: Sample | undefined, start: number, gain: number, pan: number, pitch: number, tail: number) {
    if (!sample) return;
    const input = sample.buffer.getChannelData(0);
    const stride = (sample.buffer.sampleRate * sample.rate * pitch) / RATE;
    const first = Math.round(start * RATE);
    const length = Math.min(Math.floor((input.length - 1) / stride), left.length - first, Math.round(tail * RATE));
    const fade = Math.min(length * 0.29, RATE * 0.075);
    const a = Math.sqrt(1 - pan) * gain * sample.gain;
    const b = Math.sqrt(1 + pan) * gain * sample.gain;
    for (let i = 0; i < length; i++) {
      const pos = i * stride;
      const index = Math.floor(pos);
      const value = input[index]! + (input[index + 1]! - input[index]!) * (pos - index);
      const wave = value * Math.min(1, (length - 1 - i) / fade);
      left[first + i] = left[first + i]! + a * wave;
      right[first + i] = right[first + i]! + b * wave;
    }
  }

  // A distant approach, then the close pass. The v3 flyby peaks 1.68 s in.
  // Fletcher crosses the extraction ring at 4.75 s, just after the last hit.
  add(jet, 0, 0.19, 0.24, 0.8, 4.2);
  add(jet, 4.75 - 1.68, 0.92, -0.06, 1, DURATION);
  for (let slot = 0; slot < SHOTS; slot++) {
    // Preparing a full pass on the main thread must leave room for touch events.
    if (slot % 10 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    // Same alternating barrels as the field renderer and Rust landing clock.
    const fired = 1.55 + (slot - 1) * HALF_CYCLE;
    const landing = fired + 0.64 / 10.4;
    const side = slot % 2 ? -1 : 1;
    const pair = Math.floor(slot / 2);
    const approach = slot / (SHOTS - 1);
    const hull = pantherLine.find((lane) => lane.slot === slot);
    const sweep = hull ? hull.x / 28 : Math.sin(pair * 0.29) * 0.43 + side * 0.065;
    const variation = Math.sin(slot * 2.47);
    add(gun, fired, 0.052 + 0.071 * approach, side * 0.21, 0.79 + side * 0.039 + variation * 0.026, 0.2);
    add(cannon, landing, 0.25 + 0.15 * approach, sweep, 1 + variation * 0.16, 0.31);
    if (slot % 5 === 0 || slot === SHOTS - 1) {
      add(blast, landing, 0.107 + approach * 0.072, sweep, 0.87 + variation * 0.093, 1.23);
    }
  }
  return { buffer, rate: 1, gain: 1, partial: failed };
}
