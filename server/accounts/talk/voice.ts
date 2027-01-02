// A commander's own way of saying things: which tones suit them, whether they say "do not" or "don't", and the quote
// marks the game prints. Only the record of who they are decides it, so they keep one manner for a whole talk, and no
// change here changes what a line means.
import { CHAT_LENGTH } from '../../../shared/chat.ts';
import type { Self, Tone } from './types.ts';

const LOW = new Set(['Shaken', 'Weary', 'Frustrated']);
const HIGH = new Set(['Elated', 'Hopeful', 'Restless']);

/** How well each tone suits a commander, 0 to 1, by their nerve, their warmth and how they feel now. */
export function tonesOf({ nerve, warmth, loyalty, mood }: Self): Readonly<Record<Tone, number>> {
  const cold = 100 - warmth;
  const spirit = HIGH.has(mood) ? 20 : LOW.has(mood) ? -25 : 0;
  const scores: Record<Tone, number> = {
    warm: warmth,
    playful: 0.5 * warmth + 0.4 * nerve + spirit,
    dry: 0.5 * nerve + 0.4 * cold - spirit / 4,
    blunt: 0.4 * nerve + 0.5 * cold + (mood === 'Frustrated' ? 20 : 0),
    formal: 0.5 * loyalty + 0.3 * (100 - nerve) + 0.1 * cold,
  };
  const part = (score: number) => Math.max(0, Math.min(1, score / 100));
  return {
    warm: part(scores.warm),
    playful: part(scores.playful),
    dry: part(scores.dry),
    blunt: part(scores.blunt),
    formal: part(scores.formal),
  };
}

const mannerOf = (self: Self) => {
  const tones = tonesOf({ ...self, mood: '' });
  return (Object.keys(tones) as Tone[]).reduce((best, tone) => (tones[tone] > tones[best] ? tone : best), 'dry');
};

/** "do not" as most people say it. "I am" and its like only where a sentence begins: "who I am" has no short form. */
function short(say: string): string {
  return say
    .replace(/\b(do|does|did|is|are|was|were|would|could|should|has|have|had) not\b/gi, "$1n't")
    .replace(/\b(c)annot\b/gi, "$1an't")
    .replace(/\b(w)ill not\b/gi, "$1on't")
    .replace(/(^|[.?!] )(I) am (?=\w)/g, "$1$2'm ")
    .replace(/(^|[.?!] )(I|You|They|We) will (?=\w)/g, "$1$2'll ")
    .replace(/(^|[.?!] )(You|They|We) are (?=\w)/g, "$1$2're ")
    .replace(/(^|[.?!] )(That|It|There) is (?=\w)/g, "$1$2's ");
}

const PERSON = String.raw`(?! (?:you|it|he|she|they|we|I|that|this|there)\b)`;
const FULL = [
  [
    new RegExp(String.raw`\b(do|does|did|is|are|was|were|would|could|should|has|have|had)n't\b${PERSON}`, 'gi'),
    '$1 not',
  ],
  [new RegExp(String.raw`\b(c)an't\b${PERSON}`, 'gi'), '$1annot'],
  [new RegExp(String.raw`\b(w)on't\b${PERSON}`, 'gi'), '$1ill not'],
  [/\bI'm\b/g, 'I am'],
  [/\b(I|you|they|we)'ll\b/gi, '$1 will'],
  [/\b(you|they|we)'re\b/gi, '$1 are'],
  [/\b(I|you|they|we)'ve\b/gi, '$1 have'],
] as const;

/** "don't" said out in full. Not in a question or before "you", where "do not you" is nobody's English. */
const long = (say: string) =>
  say.replace(/[^.?!]+[.?!]*/g, (sentence) =>
    sentence.includes('?') ? sentence : FULL.reduce((words, [from, full]) => words.replace(from, full), sentence),
  );

/** Straight quotes as the game prints them. */
export const curly = (say: string) =>
  say
    .replace(/(^|[\s(“])'(?=(?:\d0s|em|til|tis|cause)\b)/gi, '$1’')
    .replace(/(^|[\s(‘])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s(“])'/g, '$1‘')
    .replace(/'/g, '’');

/** What was chosen, as this commander says it. */
export function voice(say: string, self: Self): string {
  const own = mannerOf(self) === 'formal' ? long(say) : short(say);
  return curly(own.length > CHAT_LENGTH ? say : own);
}
