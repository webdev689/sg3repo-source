// Dry prints for the opening bay, the owner's recordings laid in where a real thing sounds. All cue points are local
// to the authoritative pose clock. A late join can start inside a gesture without scheduling a second impact. Keep
// the seed and sample rate device independent.
import type { RescueSound } from '../platform/soundSaid.ts';
import { type Clip, lay as layClip } from './clips.ts';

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
 *  the loudest 50 ms of each, or the whole of the hum. Hale's breath is set lower, as it goes on through the carry. */
export const CLIPS = {
  'rescue.arc': 0.565,
  'rescue.cable': 0.526,
  'rescue.blast': 1.447,
  'rescue.debris': 1.101,
  'body.buckle': 0.121,
  'body.knee': 0.371,
  'dialogue.breath': 0.07,
} as const;
/** Match the approved takes' loudest 50 ms to the old contacts. Leave headroom for the breach layers. */
const picked: Record<keyof typeof CLIPS, number> = {
  'rescue.arc': 0.283,
  'rescue.cable': 0.234,
  'rescue.blast': 1.66,
  'rescue.debris': 0.647,
  'body.buckle': 0.209,
  'body.knee': 0.491,
  'dialogue.breath': CLIPS['dialogue.breath'],
};
/** The recordings that loaded. The prints go without any other. */
export type Clips = Partial<Record<keyof typeof CLIPS, Clip & { readonly approved?: boolean }>>;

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
    const gain = clip.approved ? picked[id] : CLIPS[id];
    layClip(wave, rescueRate, clip, Math.round(when * rescueRate), size * gain, pitch);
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

  function fabric(when: number, duration: number, size: number) {
    air(when, duration, 0.0135 * size, 550, 0.85, duration * 0.23, 2.6);
    air(when + duration * 0.18, duration * 0.76, 0.0055 * size, 2260, 0.8, duration * 0.22, 3.3);
    for (let i = 0; i < 7; i++) {
      air(when + duration * (0.14 + 0.57 * random()), duration * 0.17, 0.0045 * size, 900 + random() * 700, 2.2);
    }
  }

  switch (name) {
    case 'wire': {
      // Only the old hum is a loop. The new take is the cable snapping loose at the breach.
      if (!clips['rescue.cable']?.approved) lay('rescue.cable', 0);
      // The longer arc already contains several sparks. Leave space to finish before the seam.
      const sparks = clips['rescue.arc']?.approved
        ? [0.16, 1.71, 2.84, 4.75, 5.91, 6.89]
        : [0.16, 0.38, 1.71, 2.84, 2.99, 3.37, 4.75, 5.91, 7.2];
      for (const when of sparks) lay('rescue.arc', when, 0.46 + random() * 0.62, 0.85 + random() * 0.35);
      break;
    }
    case 'find':
      lay('dialogue.breath', 0.9);
      lay('dialogue.breath', 4.7, 0.8, 0.94);
      break;
    case 'lift':
      fabric(0, 0.48, 1.1);
      lay('dialogue.breath', 0.2, 0.9, 1.05);
      lay('body.knee', 0.32, 0.74);
      lay('body.buckle', 0.52, 0.6);
      fabric(0.56, 0.54, 1.52);
      lay('body.knee', 1.04, 0.62, 0.83);
      fabric(1.05, 0.76, 1.65);
      lay('body.buckle', 1.61, 0.72, 0.8);
      lay('body.knee', 1.76, 0.7, 0.78);
      break;
    case 'carry':
      // Foot contacts are triggered by actual movement in the game. The
      // breathing and shifting load remain audible even when standing still.
      for (const when of [0.07, 2.9]) {
        fabric(when + 0.13, 0.45, 0.92);
        lay('dialogue.breath', when + 0.7, 1, when > 1 ? 0.95 : 1.03);
        fabric(when + 1.65, 0.73, 0.7);
      }
      lay('body.buckle', 2.08, 0.33, 0.86);
      break;
    case 'lower':
      lay('body.knee', 0.09, 0.66, 0.9);
      lay('dialogue.breath', 0.05, 0.9);
      fabric(0.12, 0.68, 1.4);
      lay('body.buckle', 0.44, 0.5);
      lay('body.knee', 0.69, 0.42);
      fabric(0.71, 0.8, 1.21);
      lay('body.knee', 1.26, 0.88, 0.84);
      lay('body.knee', 1.39, 0.38, 1.12);
      lay('body.buckle', 1.42, 0.28, 0.67);
      fabric(1.49, 0.38, 0.69);
      break;
    case 'blast': {
      const hit = 0.52;
      // The snap peaks 506 ms into its take, on the frame the light and the pressure wave arrive.
      if (clips['rescue.cable']?.approved) lay('rescue.cable', hit - 0.506);
      if (clips['rescue.arc']?.approved) lay('rescue.arc', 0, 1.2, 1.1);
      else {
        lay('rescue.arc', 0, 0.95);
        lay('rescue.arc', 0.24, 1.45, 0.9);
      }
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
      // Debris comes down on the opposite side and thins out as it settles.
      lay('rescue.debris', 0.69);
      lay('rescue.debris', 1.34, 0.5, 1.21);
      lay('rescue.debris', 2.15, 0.28, 0.87);
      lay('dialogue.breath', 1.75, 0.6);
      break;
    case 'aid':
      // Loose fragments keep settling in the breach while the player helps Hale.
      air(0, 8.6, 0.0049, 408, 0.89, 0.005, 0);
      for (const when of [0.42, 4.37, 6.2]) lay('rescue.debris', when, 0.05 + 0.05 * random(), 1.1 + 0.4 * random());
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
  // The longer contacts can cross the pose boundary. Fade their last 16 ms without moving any onset.
  if (name === 'lift' || name === 'lower' || name === 'scatter') {
    const tail = Math.round(0.016 * rescueRate);
    for (let i = 0; i < tail; i++) wave[wave.length - 1 - i]! *= i / tail;
  }
  return wave;
}
