// The words a commander knows, unpacked once from `hearLexicon.json`: what each can be in a sentence, what kind of
// thing it names, whose name it is, how it feels, and its plain form.
//
// The word list and its parts of speech come from WordNet 3.1 (its license stands in the file) and the order of how
// common they are from the GloVe vectors (public domain). Everything else in the file was written by hand, and the
// file is the source: a word is added or moved there.
import lexicon from './hearLexicon.json' with { type: 'json' };
import type { Kind } from './types.ts';

export type Gender = 'she' | 'he' | 'they';

const split = (list: string): string[] => list.split(' ').filter(Boolean);
/** A list of words, as the other parts of hearing write theirs. */
export const set = (list: string): ReadonlySet<string> => new Set(split(list));
/** One pattern of several, each on a line of its own, with the first one's flags. */
export const any = (...some: readonly RegExp[]): RegExp =>
  new RegExp(some.map(({ source }) => source).join('|'), some[0]?.flags);

/** What a word can be, the likeliest first: n a noun, v a verb, a an adjective, r an adverb. */
const parts = new Map<string, string>();
/** How common a word is: its place among the commonest, for choosing what a typo was meant to be. */
const ranks = new Map<string, number>();
for (const [can, list] of Object.entries(lexicon.words)) for (const word of split(list)) parts.set(word, can);
split(lexicon.common).forEach((word, spot) => ranks.set(word, spot));

const kinds = new Map<string, Kind>();
const genders = new Map<string, Gender>();
for (const [kind, list] of Object.entries(lexicon.kinds)) for (const word of split(list)) kinds.set(word, kind as Kind);
for (const [gender, list] of Object.entries(lexicon.persons))
  for (const word of split(list)) {
    kinds.set(word, 'person');
    if (gender !== 'they') genders.set(word, gender as Gender);
  }

const names = new Map<string, Gender>();
for (const [gender, list] of Object.entries(lexicon.names))
  for (const name of split(list)) names.set(name, names.has(name) ? 'they' : (gender as Gender));
const wordy = new Set(split(lexicon.wordyNames));

const weak = new Set(split(lexicon.weak));
const leave = new Set(split(lexicon.leave));

/** A word's plain form where no rule gives it: "went" is "go". */
const irregular = new Map<string, string>();
for (const [plain, forms] of Object.entries(lexicon.forms)) for (const form of split(forms)) irregular.set(form, plain);

const feels = new Map<string, number>();
for (const [weight, list] of Object.entries(lexicon.feel)) for (const word of split(list)) feels.set(word, +weight);

export const slang: ReadonlyMap<string, string> = new Map(Object.entries(lexicon.slang));
export const typos: ReadonlyMap<string, string> = new Map(Object.entries(lexicon.typos));

/** The plain forms a word could come from by the rules of spelling, each with what it then is. */
function* stems(word: string): Generator<readonly [stem: string, can: string]> {
  if (word.length < 4 && !word.endsWith('s')) return;
  const cut = (end: string) => word.slice(0, -end.length);
  if (word.endsWith("'s")) yield [cut("'s"), 'n'];
  if (word.endsWith('ies')) yield [`${cut('ies')}y`, 'nv'];
  if (/(?:s|x|z|ch|sh|o)es$/.test(word)) yield [cut('es'), 'nv'];
  if (word.endsWith('s') && !word.endsWith('ss')) yield [cut('s'), 'nv'];
  for (const end of ['ed', 'ing'] as const) {
    if (!word.endsWith(end)) continue;
    const stem = cut(end);
    if (stem.length < 2) continue;
    if (end === 'ed' && stem.endsWith('i')) yield [`${stem.slice(0, -1)}y`, 'v'];
    if (stem.at(-1) === stem.at(-2)) yield [stem.slice(0, -1), 'v'];
    // "hoping" is from "hope": one that is from "hop" has two of its last letter.
    const silent = /[^aeiou][aeiou][^aeiouwxy]$/.test(stem);
    yield [silent ? `${stem}e` : stem, 'v'];
    yield [silent ? stem : `${stem}e`, 'v'];
  }
  for (const end of ['er', 'est'] as const) {
    if (!word.endsWith(end)) continue;
    const stem = cut(end);
    if (stem.endsWith('i')) yield [`${stem.slice(0, -1)}y`, 'a'];
    if (stem.at(-1) === stem.at(-2)) yield [stem.slice(0, -1), 'a'];
    yield [stem, 'a'];
    yield [`${stem}e`, 'a'];
  }
  if (word.endsWith('ly') && word.length > 5) yield [cut('ly'), 'r'];
}

/** The plain form of a word and what it can be, or nothing for a word nobody knows. */
export function look(word: string): { readonly lemma: string; readonly can: string } | undefined {
  const plain = irregular.get(word);
  const own = parts.get(word);
  if (plain) return { lemma: plain, can: own ?? parts.get(plain) ?? 'v' };
  if (own) {
    // A plural or a past form with an entry of its own still turns on its plain form: "shoes", "tired" stays.
    if (own.startsWith('n') && word.endsWith('s') && !word.endsWith('ss')) {
      for (const [stem, can] of stems(word))
        if (can === 'nv' && parts.get(stem)?.includes('n')) return { lemma: stem, can: own };
    }
    return { lemma: word, can: own };
  }
  let made: string | undefined;
  for (const [stem, can] of stems(word)) {
    const known = parts.get(stem);
    if (!known) continue;
    if (can === 'v' && !known.includes('v')) made ??= stem;
    if (can === 'r') return { lemma: word, can: 'r' };
    const shared = [...can].filter((letter) => known.includes(letter)).join('');
    if (shared)
      return { lemma: stem, can: can === 'nv' && known.startsWith('v') ? [...shared].reverse().join('') : shared };
  }
  // A noun somebody made a verb of: "texting".
  return made ? { lemma: made, can: 'v' } : undefined;
}

/** The plain form of a verb, for a word that has an entry of its own too: "eating", "tired". */
export function verbOf(word: string): string {
  if (!/(?:ing|ed)$/.test(word)) return look(word)?.lemma ?? word;
  // "dying", "lying" and "tying" are of "die", "lie" and "tie".
  if (/^[dlt]ying$/.test(word)) return `${word[0]}ie`;
  for (const [stem, can] of stems(word)) if (can === 'v' && parts.get(stem)?.includes('v')) return stem;
  return look(word)?.lemma ?? word;
}

/** The plain form of a noun, whatever else the word could be. */
export const singular = (word: string): string => irregular.get(word) ?? look(word)?.lemma ?? word;

export const kindOf = (word: string, lemma = word): Kind | undefined => kinds.get(word) ?? kinds.get(lemma);
export const genderOf = (word: string): Gender | undefined => genders.get(word);
export const nameOf = (word: string): Gender | undefined => names.get(word);
/** A name that is a common word as well: "will", "hope", "pepper". */
export const isWordy = (word: string): boolean => wordy.has(word) || (names.has(word) && parts.has(word));
/** A word whose kind only holds where somebody has one: "my ring", never "ring me". */
export const isWeak = (word: string): boolean => weak.has(word);
export const feelOf = (word: string, lemma: string): number | undefined => feels.get(word) ?? feels.get(lemma);
/** A word so rare that it looks like a typo of a common one. */
export const isRare = (word: string): boolean => leave.has(word);
export const rankOf = (word: string): number | undefined =>
  ranks.get(word) ?? ranks.get(look(word)?.lemma ?? '') ?? undefined;
const places = new Set(split(lexicon.places));
/** A country or a city of the real world. */
export const isPlace = (word: string): boolean => places.has(word);
