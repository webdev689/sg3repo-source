// Raum's citizen voice. A speaker owns a pitch and vocal tract. A line owns its breaths,
// vowels and stops. No recording, spoken text, or global random state goes into the mix.
import { styles } from './deliveryStyle.ts';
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
/** Keep the original cast's register and introduce persistent colour independently of the line. */
export function voiceOf(speaker: string) {
  const random = noise(seedOf(speaker));
  const [pitchHz, size, pace, breath] = cast.get(speaker) ?? [
    105 + random() * 121,
    0.89 + random() * 0.23,
    0.91 + random() * 0.21,
    0.67 + random() * 0.64,
  ];
  // Vocal maturity affects glottal closure and steadiness. It never sets an age on a roster record.
  const age = random(),
    rasp = 0.025 + 0.14 * random() + age * 0.07;
  const resonance = 0.8 + 0.4 * random(),
    nasal = 0.04 + 0.25 * random(),
    precision = 0.8 + 0.4 * random();
  return { pitchHz, size, pace, breath, age, rasp, resonance, nasal, precision };
}

type Attack = 'stop' | 'hiss' | 'hum' | 'soft' | 'air';
export interface Grain {
  begin: number;
  length: number;
  vowel: number;
  // Four drawn mouth poses cover a wider range of tongue and lip positions.
  tract?: number;
  glide?: number;
  coda?: 'nasal' | 'hiss' | 'stop';
  end: string;
  attack?: Attack;
  stress?: number;
  linked?: boolean;
  catch?: boolean;
  cut?: boolean;
}

function attack(prefix: string): Attack {
  if (/^[pbtdkgcq]/.test(prefix)) return 'stop';
  if (/^[fszvxj]/.test(prefix)) return 'hiss';
  if (/^[mn]/.test(prefix)) return 'hum';
  if (prefix.startsWith('h')) return 'air';
  return 'soft';
}

const weak = /^(a|an|the|to|in|of|on|or|and|my|is|are|for|it|that|at|we|be|you|i|as)$/;
function colour(vowel: string, following: string, reduced: boolean) {
  // Use vowel groups as articulation hints. The cue remains deliberately wordless.
  if (reduced || !vowel) return 1;
  if (following.startsWith('r') && /[eui]/.test(vowel)) return 5;
  if (/^(ee|ea|ie|ei|y)$/.test(vowel)) return 4;
  if (/^(oo|ue|ou)$/.test(vowel)) return 3;
  if (/^e/.test(vowel)) return 6;
  if (/^i/.test(vowel)) return 7;
  if (/^u/.test(vowel)) return 8;
  if (/^o/.test(vowel)) return following ? 9 : 10;
  if (/^a/.test(vowel)) return /^[nmtd]/.test(following) ? 11 : 2;
  return 1;
}
function phrase(line: BlurbLine, pace: number, random: () => number) {
  const grains: Grain[] = [];
  const mood = line.mood ?? 'relaxed';
  const style = styles[mood];
  const tokens = line.text.slice(0, 512).match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*[.!?,;:…—-]*/gu) ?? [];
  const uneasy = mood === 'panicked' || mood === 'nervous';
  const tired = mood === 'exhausted' || mood === 'injured';
  let time = 0,
    phraseLength = 0;
  for (const [word, token] of tokens.entries()) {
    const letters = token.toLowerCase().replace(/[^a-z]/g, '');
    const vowels = Array.from(letters.replace(/e$/, '').matchAll(/[aeiouy]+/g));
    const count = Math.max(1, Math.min(4, vowels.length));
    const tail = token.match(/[.!?,;:…—-]+$/)?.[0] ?? '';
    const stop = tail.length > 1 && tail.startsWith('..') ? '…' : (tail.at(-1) ?? '');
    const marked = /[!?]/.test(stop) || /[A-Z]{2}/.test(token);
    const emphasis = marked ? 1.29 : weak.test(letters) ? 0.71 : 0.99 + random() * 0.19;
    const hesitate =
      uneasy && word > 0 && phraseLength >= 2 && (random() < 0.16 || (mood === 'panicked' && word === 3));
    if (hesitate) time += 0.061;
    for (let index = 0; index < count; index++) {
      const match = vowels[index],
        vowel = match?.[0] ?? '';
      const end = index === count - 1 ? stop : '';
      const shape = /[ou]/.test(vowel) ? 3 : /[ei]/.test(vowel) ? 4 : vowel.includes('a') ? 2 : 1;
      const prefix = letters.slice(index ? vowels[index - 1]!.index + vowels[index - 1]![0].length : 0, match?.index);
      const following = match ? letters.slice(match.index + vowel.length, vowels[index + 1]?.index) : '';
      const tract = colour(vowel, following, emphasis < 0.8 && !!word && !end);
      const glide = /^(ay|ai|ei|oy)$/.test(vowel) ? 4 : /^(au|ou|oa)$/.test(vowel) ? 3 : 0;
      const coda = /[mn]/.test(following)
        ? 'nasal'
        : /[sxzf]/.test(following)
          ? 'hiss'
          : /[tpdk]/.test(following)
            ? 'stop'
            : undefined;
      const stress = emphasis * (index === 0 ? 1 : index === count - 1 && end === '!' ? 0.9 : 0.71);
      const length =
        ((0.116 + random() * 0.057) * (0.5 + 0.5 * stress) * (end ? 1.19 : 1) * (glide ? 1.09 : 1)) /
        (pace * style.pace);
      const onset = attack(prefix);
      if (!index && hesitate && random() < 0.58) {
        grains.push({
          begin: time,
          length: length * 0.43,
          vowel: shape,
          tract,
          end: '',
          stress: 0.78,
          attack: onset,
          cut: true,
        });
        time += length * 0.43 + 0.069;
      }
      const cut = end === '—' || end === '-';
      const inhale = !index && ((tired && phraseLength >= 4) || (mood === 'panicked' && phraseLength >= 7));
      if (inhale) {
        time += tired ? 0.132 : 0.057;
        phraseLength = 0;
      }
      grains.push({
        begin: time,
        length,
        vowel: shape,
        end,
        tract,
        ...(glide && { glide }),
        ...(coda && index === count - 1 && { coda }),
        stress,
        attack: onset,
        linked: index > 0,
        cut,
        catch: inhale || (tired && !index && word === 0) || (mood === 'relieved' && !word && !index),
      });
      time += length + (index + 1 < count ? 0 : 0.014 + random() * (uneasy ? 0.062 : 0.029));
      if (end) time += (end === '…' ? 0.37 : /[,;:]/.test(end) ? 0.115 : 0.249) * style.pause;
      phraseLength = end ? 0 : phraseLength + 1;
    }
  }
  const last = grains.at(-1);
  if (last) {
    const lead = Math.min(0.035, line.duration * 0.08);
    // Don't slow a two-word shout down to fill a four-second reading interval.
    const scale = Math.min(1.17, Math.max(0, line.duration - lead * 2) / (last.begin + last.length));
    for (const grain of grains) {
      grain.begin = lead + grain.begin * scale;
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
  const duration = Number.isFinite(line.duration) ? Math.min(12, Math.max(0, line.duration)) : 0;
  const voice = voiceOf(line.identity ?? line.speaker);
  const random = noise(seedOf((line.identity ?? line.speaker) + '\n' + line.text + '\n' + (line.take ?? 0)));
  const grains = line.beats ? fromFace(line.beats) : phrase({ ...line, duration }, voice.pace, random);
  return { voice, grains, random };
}
