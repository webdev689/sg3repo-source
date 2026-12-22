// Dry prints for the opening bay, the owner's recordings laid in where a real thing sounds. All cue points are local
// to the authoritative pose clock. A late join can start inside a gesture without scheduling a second impact. Keep
// the seed and sample rate device independent.
import type { RescueSound } from '../platform/messages.ts';

export const rescueRate = 24000;
const span = {
  wire: 8,
  find: 7.45,
  lift: 2.1,
  carry: 5.95,
  lower: 1.9,
  blast: 3.6,
  scatter: 3.6,
  aid: 8.6,
  revive: 3,
} satisfies Record<Exclude<RescueSound['phase'], 'loss'> | 'wire' | 'scatter', number>;
export type Print = keyof typeof span;
/** The recordings the prints take, each with the gain that sets it as loud as the synthesised sound it replaced, by
 *  the loudest 50 ms of each, or the whole of the hum. */
export const CLIPS = {
  'rescue.arc': 0.565,
  'rescue.cable': 0.526,
  'rescue.blast': 1.447,
  'body.buckle': 0.121,
  'body.knee': 0.371,
} as const;
/** One side of each recording, at its own rate. One that did not load is left out, and its prints go without it. */
export type Clips = Partial<Record<keyof typeof CLIPS, { readonly wave: Float32Array; readonly rate: number }>>;

const turn = 2 * Math.PI;
const cycle = Float32Array.from({ length: 16384 }, (_value, i) => Math.sin((turn * i) / 16384));
const sine = (cycles: number) => cycle[(cycles * 16384) & 16383]!;

export function printRescue(name: Print, clips: Clips = {}): Float32Array<ArrayBuffer> {
  const wave = new Float32Array(Math.round(span[name] * rescueRate));
  let seed = 91731 + wave.length;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  function lay(id: keyof typeof CLIPS, when: number, size = 1, pitch = 1) {
    const clip = clips[id];
    if (!clip) return;
    const start = Math.round(when * rescueRate);
    const step = (clip.rate * pitch) / rescueRate;
    const count = Math.min(wave.length - start, Math.floor(clip.wave.length / step));
    for (let i = 0; i < count; i++) {
      // Between two samples, halfway where two make one, so what the lower rate cannot hold does not fold back.
      const place = Math.max(0, (i + 0.5) * step - 0.5);
      const [first, second] = [clip.wave[Math.floor(place)]!, clip.wave[Math.floor(place) + 1] ?? 0];
      wave[start + i]! += (first + (second - first) * (place % 1)) * size * CLIPS[id];
    }
  }

  // Damped band-pass noise. The envelope controls the RMS of the contact
  // separately from the filter's bandwidth, from loose cloth to the steel deck.
  function air(
    when: number,
    duration: number,
    level: number,
    center: number,
    quality: number,
    attack = 0.006,
    slope = 4,
  ) {
    const rad = (turn * center) / rescueRate;
    const alpha = Math.sin(rad) / (2 * quality);
    const gain = alpha / (1 + alpha);
    const feedback = (2 * Math.cos(rad)) / (1 + alpha);
    const damp = 1 - 2 * gain;
    const scale = Math.sqrt(3 * gain) * level;
    let prev = 0,
      older = 0,
      input = 0,
      lag = 0;
    const start = Math.round(when * rescueRate);
    const size = Math.min(wave.length - start, Math.round(rescueRate * duration));
    const peak = Math.min(size, Math.round(attack * rescueRate));
    const fall = Math.exp(-slope / (size - peak));
    let decay = 1;
    for (let i = 0; i < size; i++) {
      const sample = random() * 2 - 1;
      const value = sample - lag + feedback * prev - damp * older;
      lag = input;
      input = sample;
      older = prev;
      prev = value;
      const amp = i < peak ? i / peak : (decay *= fall);
      wave[start + i]! += value * scale * amp * Math.min(1, (size - i) / 124);
    }
  }

  function tone(when: number, duration: number, level: number, pitch: number, attack = 0.004, slope = 5, drop = 0) {
    let phase = 0;
    const start = Math.round(when * rescueRate);
    const size = Math.min(wave.length - start, Math.round(rescueRate * duration));
    const peak = Math.min(size, Math.round(attack * rescueRate));
    const fall = Math.exp(-slope / (size - peak));
    let decay = 1;
    for (let i = 0; i < size; i++) {
      const amp = i < peak ? i / peak : (decay *= fall);
      phase += (pitch + drop * (1 - i / size) ** 5) / rescueRate;
      wave[start + i]! += sine(phase) * level * amp * Math.min(1, (size - i) / 288);
    }
  }

  // The loose fragments of the breach, which no recording has: metal and plate.
  function fragment(when: number, size: number, pitch = 1) {
    air(when, 0.048, 0.081 * size, 2400 * pitch, 0.76, 0.001, 6);
    air(when + 0.016, 0.068, 0.041 * size, 650 * pitch, 1.3, 0.001);
    tone(when, 0.068, 0.048 * size, 970 * pitch);
    tone(when + 0.013, 0.117, 0.018 * size, 1644 * pitch);
  }

  function fabric(when: number, duration: number, size: number) {
    air(when, duration, 0.027 * size, 550, 0.85, duration * 0.23, 2.6);
    air(when + duration * 0.18, duration * 0.76, 0.011 * size, 2260, 0.8, duration * 0.22, 3.3);
    for (let i = 0; i < 7; i++) {
      air(when + duration * (0.14 + 0.57 * random()), duration * 0.17, 0.009 * size, 900 + random() * 700, 2.2);
    }
  }

  function slab(when: number, size: number, pitch = 1) {
    tone(when, 0.25, 0.12 * size, 61 * pitch, 0.007, 5, 58 * pitch);
    air(when, 0.24, 0.093 * size, 108 * pitch, 1.3);
    air(when + 0.009, 0.16, 0.056 * size, 295 * pitch, 1);
    air(when + 0.014, 0.078, 0.021 * size, 1390 * pitch, 0.002);
  }

  // Turbulent air through two changing mouth resonances and a little low,
  // unstable voicing. Leave space between the inhale and an uneven release.
  function breath(when: number, duration: number, size: number, voiced = false) {
    const peak = duration * 0.33;
    air(when, duration, 0.031 * size, 640, 4, peak, 2.8);
    air(when, duration * 0.8, 0.014 * size, 1550, 2.9, peak * 0.74, 3.4);
    air(when + peak, duration * 0.64, 0.022 * size, 438, 4.7, peak * 0.51, 3);
    air(when + peak, duration * 0.65, 0.009 * size, 1170, 4.8, peak * 0.35, 3.7);
    if (!voiced) return;
    let phase = 0;
    const start = Math.round((when + peak) * rescueRate);
    const length = Math.min(wave.length - start, Math.round(duration * rescueRate * 0.51));
    for (let i = 0; i < length; i++) {
      const sec = i / rescueRate;
      const part = i / length;
      phase += (109 - 23 * part + 2 * sine(sec * 7.6) + random() * 4) / rescueRate;
      const amp = Math.sin(Math.PI * part) ** 2 * (0.71 + 0.29 * sine(sec * 13.2));
      wave[start + i]! += amp * size * (0.038 * sine(phase) + 0.019 * sine(phase * 2) + 0.016 * sine(phase * 5));
    }
  }

  switch (name) {
    case 'wire':
      // The hum's own loop, as long as the print, so its seam holds.
      lay('rescue.cable', 0);
      for (const when of [0.16, 0.38, 1.71, 2.84, 2.99, 3.37, 4.75, 5.91, 7.2])
        lay('rescue.arc', when, 0.46 + random() * 0.62, 0.85 + random() * 0.35);
      break;
    case 'find':
      breath(0.32, 0.65, 0.7);
      breath(1.11, 1.28, 1.38, true);
      breath(3.66, 0.42, 0.72);
      breath(4.02, 0.49, 0.56);
      breath(4.89, 1.36, 1.02, true);
      break;
    case 'lift':
      fabric(0, 0.48, 1.1);
      lay('body.knee', 0.32, 0.74);
      lay('body.buckle', 0.52, 0.6);
      fabric(0.56, 0.54, 1.52);
      breath(0.72, 0.65, 1);
      lay('body.knee', 1.04, 0.62, 0.83);
      fabric(1.05, 0.76, 1.65);
      breath(1.22, 0.83, 1.05, true);
      lay('body.buckle', 1.61, 0.72, 0.8);
      lay('body.knee', 1.76, 0.7, 0.78);
      break;
    case 'carry':
      // Foot contacts are triggered by actual movement in the game. The
      // breathing and shifting load remain audible even when standing still.
      for (const when of [0.07, 2.9]) {
        breath(when, 0.79, 1.08);
        fabric(when + 0.13, 0.45, 0.92);
        breath(when + 0.94, 1.38, 1.31, true);
        fabric(when + 1.65, 0.73, 0.7);
      }
      lay('body.buckle', 2.08, 0.33, 0.86);
      break;
    case 'lower':
      lay('body.knee', 0.09, 0.66, 0.9);
      fabric(0.12, 0.68, 1.4);
      lay('body.buckle', 0.44, 0.5);
      breath(0.52, 1.23, 1.17);
      lay('body.knee', 0.69, 0.42);
      fabric(0.71, 0.8, 1.21);
      lay('body.knee', 1.26, 0.88, 0.84);
      lay('body.knee', 1.39, 0.38, 1.12);
      lay('body.buckle', 1.42, 0.28, 0.67);
      fabric(1.49, 0.38, 0.69);
      break;
    case 'blast': {
      const hit = 0.52;
      lay('rescue.arc', 0, 0.95);
      lay('rescue.arc', 0.24, 1.45, 0.9);
      tone(0, hit, 0.113, 145, 0.5, 5, -78);
      air(0, hit, 0.1, 1900, 1.1, 0.485, 6);
      // The hull goes, then a second low wall collapse, and the ears ring.
      lay('rescue.blast', hit);
      air(hit + 0.07, 1.81, 0.37, 63, 1.4, 0.09, 5);
      air(hit + 0.123, 0.76, 0.25, 298, 1.1, 0.014, 7);
      tone(hit + 0.124, 0.46, 0.146, 174, 0.01, 4, 45);
      air(hit + 0.2, 2.81, 0.118, 105, 1.1, 0.04, 4.6);
      tone(hit + 0.18, 2.71, 0.009, 2947, 0.21, 3.85, 22);
      air(hit + 0.27, 2.74, 0.006, 2880, 13, 0.16, 3.4);
      break;
    }
    case 'scatter':
      // Debris arrives from the opposite side, returning gradually to
      // full bandwidth after a short near-deaf interval.
      for (let i = 0; i < 32; i++) {
        const when = 0.69 + 2.67 * random() ** 1.42;
        const size = (0.36 / when) * (0.42 + random());
        slab(when, size, 0.82 + 1.44 * random());
        if (when > 1.32) fragment(when + 0.017, size * 0.87, 0.74 + 1.53 * random());
      }
      breath(2.43, 1.04, 0.78);
      break;
    case 'aid':
      // Loose fragments keep settling in the breach while the player helps Hale.
      air(0, 8.6, 0.0049, 408, 0.89, 0.005, 0);
      for (const when of [0.42, 0.74, 4.37, 6.2]) fragment(when, 0.11 + 0.1 * random(), 1.21 + random());
      break;
    case 'revive':
      // A glove catching the fabric, then the quieter drag of the sleeve.
      // Release cuts this contact at the current sample. No completion sting.
      fabric(0, 0.32, 0.85);
      fabric(0.16, 0.48, 0.48);
      air(0.24, 2.76, 0.005, 460, 1.1, 0.29, 0.82);
      fabric(1.41, 0.54, 0.25);
      break;
  }
  return wave;
}
