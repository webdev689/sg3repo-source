// Raum's citizen voice. A speaker owns a pitch and vocal tract. A line owns its breaths,
// vowels and stops. No recording, spoken text, or global random state goes into the mix.
import type { BlurbLine } from './messages.ts';

function seedOf(text: string) {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
  return seed >>> 0;
}

function noise(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Fundamental frequency, formant scale, pace and breath. Residents outside the cast
// keep the same voice through all their lines, regardless of encounter order.
const cast = new Map<string, readonly [number, number, number, number]>([
  ['Venn', [112, 0.91, 0.91, 0.86]],
  ['Okafor', [143, 1.02, 1.08, 0.74]],
  ['Iles', [198, 1.11, 1.12, 0.94]],
  ['Reyes', [171, 1.05, 0.98, 1.24]],
  ['You', [131, 0.97, 1, 1.05]],
]);
export function voiceOf(speaker: string) {
  const random = noise(seedOf(speaker));
  const [pitchHz, size, pace, breath] = cast.get(speaker) ?? [
    105 + random() * 121,
    0.89 + random() * 0.23,
    0.91 + random() * 0.21,
    0.67 + random() * 0.64,
  ];
  return { pitchHz, size, pace, breath };
}

export interface Grain {
  begin: number;
  length: number;
  vowel: number;
  end: string;
}

// A punctuation break uses time that would otherwise stretch a syllable. Short calls
// may finish early, leaving their text visible for the full reading interval.
function phrase(line: BlurbLine, pace: number, random: () => number) {
  const grains: Grain[] = [];
  let time = 0;
  for (const token of line.text.slice(0, 512).split(/\s+/u)) {
    if (!/[\p{L}\p{N}]/u.test(token)) continue;
    const letters = token.toLowerCase().replace(/[^a-z]/g, '');
    const vowels = letters.replace(/e$/, '').match(/[aeiouy]+/g) ?? [''];
    const count = Math.min(4, vowels.length);
    for (let index = 0; index < count; index++) {
      const length = (0.1 + random() * 0.088) / pace;
      const vowel = vowels[index] ?? '';
      const end = index + 1 === count ? (token.match(/[.!?,;:…]/)?.[0] ?? '') : '';
      const shape = /[ou]/.test(vowel) ? 3 : /[ei]/.test(vowel) ? 4 : /a/.test(vowel) ? 2 : 1;
      grains.push({ begin: time, length, vowel: shape, end });
      time += length + 0.009 + random() * 0.034;
      if (end) time += /[,;:]/.test(end) ? 0.12 : 0.28;
    }
    time += 0.022 + random() * 0.032;
  }
  const last = grains.at(-1);
  if (last) {
    const scale = Math.min(1.28, (line.duration - 0.095) / (last.begin + last.length));
    for (const grain of grains) {
      grain.begin = 0.035 + grain.begin * scale;
      grain.length *= scale;
    }
    if (!last.end) last.end = '.';
  }
  return grains;
}

// Divide each open run of hand-authored mouth shapes into vowel pulses.
// A closed mouth, including the hold between two names, contributes no samples.
function fromFace(track: NonNullable<BlurbLine['beats']>) {
  const grains: Grain[] = [];
  for (const [a, b, frames] of track) {
    const step = (b - a) / frames.length;
    for (const match of frames.matchAll(/[1-4]+/g)) {
      const span = match[0].length * step;
      const count = Math.max(1, Math.round(span / 0.17));
      const width = span / count;
      for (let i = 0; i < count; i++) {
        const vowel = Number(match[0][Math.floor(((i + 0.5) * match[0].length) / count)]);
        grains.push({ begin: a + match.index * step + i * width, length: width * 0.93, vowel, end: '' });
      }
    }
  }
  for (let i = 0; i < grains.length; i++) {
    const grain = grains[i]!,
      next = grains[i + 1];
    if (!next || next.begin - grain.begin - grain.length > 0.18) grain.end = '.';
  }
  return grains;
}

/** The radio portrait and the voice on the page build identical timing from a line. */
export function blurbPlan(line: BlurbLine) {
  const duration = Math.min(12, line.duration);
  const voice = voiceOf(line.speaker);
  const random = noise(seedOf(line.speaker + '\n' + line.text));
  const grains = line.beats ? fromFace(line.beats) : phrase({ ...line, duration }, voice.pace, random);
  return { voice, grains, random };
}
