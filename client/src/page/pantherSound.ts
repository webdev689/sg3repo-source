// The three motors share one stereo take and one slot in the outdoor mix.
// The approach take follows the wheels until each motor settles at idle.
// Keep the brakes and first three hits on the room clock.
import { brakeSeconds, pantherLine, pantherTail, siegeSpan } from '../platform/panthers.ts';
import { selected } from '../platform/soundSheet.ts';
import type { AudioBank, Sample } from './audioBank.ts';

const RATE = 24_000;
// Match the approach (-18.85 dBFS RMS) to the idle motor after its slot trim (-29.11 dBFS RMS).
const MOVING_GAIN = 0.307;
const start = pantherLine[0].start;
const duration = pantherTail - start;
const ramp = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => ramp(t) ** 2 * (3 - 2 * ramp(t));

// Decoded clips are at the device sample rate. Read each at its own speed,
// crossfading the loop seam before wrapping, without changing the master.
function reader(sample: Sample | undefined, seed = 0, loop = false) {
  if (!sample) return () => 0;
  const data = sample.buffer.getChannelData(0);
  const last = data.length - 1;
  const step = (sample.buffer.sampleRate * sample.rate) / RATE;
  const seam = loop ? Math.min(last / 4, 0.046 * sample.buffer.sampleRate) : 0;
  const span = last - seam;
  let phase = seed * span;
  const point = (pos: number) => {
    const index = Math.floor(pos);
    return data[index]! + (data[index + 1]! - data[index]!) * (pos - index);
  };
  return (pitch: number) => {
    if (phase >= last) {
      if (!loop || span <= 1) return 0;
      phase %= span;
    }
    let value = point(phase);
    if (phase > span) value += ((phase - span) / seam) * (point(phase - span) - value);
    phase += step * pitch;
    return value * sample.gain;
  };
}

export async function pantherSound(
  audio: Pick<BaseAudioContext, 'createBuffer'>,
  bank: Pick<AudioBank, 'buffer'>,
): Promise<Sample | undefined> {
  let failed = false;
  const master = (id: string) =>
    bank.buffer('panther.' + id).catch(() => {
      failed = true;
      return undefined;
    });
  const choice = selected('panthers');
  const [moving, motor, tyre, skid, shift] = await Promise.all([
    choice ? bank.buffer(choice).catch(() => undefined) : undefined,
    ...['drive', 'tyres', 'skid', 'shift'].map(master),
  ]);
  if (!moving && !motor && !tyre) return;
  const [servo, steel, collapse, blast] = await Promise.all(['drill', 'hit.steel', 'collapse', 'blast'].map(master));
  const buffer = audio.createBuffer(2, Math.round(RATE * duration), RATE);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const frame = (age: number) => Math.round((age - start) * RATE);

  for (const [index, lane] of pantherLine.entries()) {
    const hit = siegeSpan + lane.hit;
    const pan = Math.max(-0.48, Math.min(0.48, lane.x / 28));
    const a = Math.sqrt(1 - pan);
    const b = Math.sqrt(1 + pan);
    const entry = lane.x > 0 ? 0.69 : -0.69;
    const detune = [1, 0.956, 1.057][index]!;
    const engine = reader(motor, index * 0.28, true);
    const passing = reader(moving, index * 0.28, true);
    const gravel = reader(tyre, 0.79 - index * 0.27, true);
    const roll = lane.stop - lane.start;
    const shiftAt = lane.start + 0.43 * roll;
    let low = 0;
    const end = frame(hit);
    // A little less high end at range. Engine speed dips as the box shifts,
    // then settles at idle. The tyres alone follow road speed all the way down.
    for (let i = frame(lane.start); i < end; i++) {
      if (i % 24_000 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const t = start + i / RATE;
      const approach = smooth((t - lane.start) / roll);
      const brake = smooth((lane.stop - t) / brakeSeconds);
      // Two vehicles sweep in from the left and one from the right.
      // Collapse their spread as they turn off the road into the firing line.
      const side = pan + (entry - pan) * smooth((lane.stop - t - 0.88) / (roll - 0.88));
      const gear = smooth((t - shiftAt + 0.09) / 0.22);
      const load = 0.19 + 0.43 * approach - 0.23 * gear;
      const rev = 0.72 + (0.27 + load) * brake + 0.013 * Math.sin(i * 0.00058);
      // Keep the initial engine audible above the flats before the radio
      // identifies it. Leave the close approach and stationary idle alone.
      const level = (0.36 + 0.64 * approach) * smooth((t - lane.start) / 0.5) * ramp((hit - t) / 0.027);
      const idle = engine(rev * detune);
      const motorTone = moving ? idle * (1 - brake) + passing(rev * detune) * MOVING_GAIN * brake : idle;
      const exhaust = motorTone * (0.57 + 1.13 * brake);
      const road = gravel((0.49 + 0.38 * brake) * detune) * 0.59 * brake;
      low += (exhaust + road - low) * (0.17 + approach * 0.39);
      left[i] = left[i]! + low * level * Math.sqrt(1 - side);
      right[i] = right[i]! + low * level * Math.sqrt(1 + side);
    }
    function layer(sample: Sample | undefined, onset: number, pitch: number, gain: number, length: number, ease = 0) {
      if (!sample) return;
      const take = reader(sample);
      const first = frame(onset);
      const count = Math.min(Math.round(length * RATE), left.length - first);
      const release = Math.min(0.16 * RATE, count / 3);
      for (let i = 0; i < count; i++) {
        const fade = Math.min(1, (count - i - 1) / release, ease ? i / (ease * RATE) : 1);
        const value = take(pitch * detune) * gain * fade;
        left[first + i] = left[first + i]! + value * a;
        right[first + i] = right[first + i]! + value * b;
      }
    }
    layer(shift, shiftAt - 0.1, 0.79, 0.32, 0.34);
    layer(skid, lane.stop - brakeSeconds * 0.5, 0.76, 0.49, 2.08);
    layer(shift, lane.stop - 0.09, 0.7, 0.59, 0.39);
    layer(servo, lane.stop - 1.19, 0.62, 0.43, 2.38, 0.27);
    layer(shift, lane.stop + 1.08, 0.84, 0.42, 0.31);
    // Each hull folds on its own assigned round. Keep the low tail short
    // enough for the close pass to remain the peak of the scene.
    layer(steel, hit, 0.72, 0.47, 0.48);
    layer(collapse, hit + 0.015, 0.86, 0.93, 1.19);
    layer(blast, hit + 0.038, 0.79, 0.75, 1.21);
  }
  return { buffer, rate: 1, gain: 1, partial: failed, approved: !!moving };
}
