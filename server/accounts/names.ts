/**
 * The judge of a username, the one name a player sets for others to read: its shape, no blocked word, and no claim to
 * speak for the game. Look-alikes need the database, so the caller finds them by a name's `skeleton`.
 */

import { BLOCKED, BLOCKED_WHOLE, CODES } from './blockedWords.ts';

/** A username: 3 to 20 letters, digits and underscores, starting with a letter. */
export const USERNAME = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;

/** How a name looks, so names told apart only by look-alike letters are one: lower case, 0 as o, 1, l and | as i, 5 as
 *  s, with no separators, and then rn as m and vv as w, so a separator between their letters hides neither. */
export function skeleton(name: string): string {
  const looks: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', 'l': 'i', '|': 'i', '5': 's' };
  return name
    .toLowerCase()
    .replace(/[01l|5]/g, (letter) => looks[letter] ?? letter)
    .replace(/[\s_'.-]/g, '')
    .replaceAll('rn', 'm')
    .replaceAll('vv', 'w');
}

/** Words that would claim to speak for the game, by how they look. */
const RESERVED = new Set(
  [
    'stargrim',
    'admin',
    'admins',
    'administrator',
    'moderator',
    'mod',
    'mods',
    'staff',
    'owner',
    'official',
    'system',
    'sysop',
    'support',
    'gm',
    'gamemaster',
    'dev',
    'devs',
    'developer',
    'server',
    'guest',
    'null',
    'undefined',
  ].map(skeleton),
);

const SWAPS: Readonly<Record<string, string>> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '9': 'g',
  '@': 'a',
  '$': 's',
  '!': 'i',
};

/** The words of a text as a reader takes them: accents dropped, digits and signs read as the letters they stand for
 *  (a "!" only before a letter, as elsewhere it ends a sentence), split at anything else that is not a letter. */
export function wordsOf(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/!(?![a-z])/g, ' ')
    .replace(/[0134579@$!]/g, (sign) => SWAPS[sign] ?? sign)
    .split(/[^a-z]+/)
    .filter(Boolean);
}

/** A text split again where a capital follows a small letter, as "BigName" reads as two words. */
const apart = (text: string) => text.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');
const once = (word: string) => word.replace(/([a-z])\1+/g, '$1');
const twice = (word: string) => word.replace(/([a-z])\1+/g, '$1$1');
/** The fewest letters a root has to count inside a word; a shorter root is a word of its own. */
const LONG = 4;

/** Whether words hold a root: whole words that spell it together, a `long` root inside one word, or a long root begun
 *  in pieces of one or two letters. A run of a letter counts once, unless the root spells it twice. */
function holds(words: readonly string[], root: string, long = root.length >= LONG): boolean {
  const fold = /([a-z])\1/.test(root) ? twice : once;
  return words.some((word, start) => {
    if (long && fold(word).includes(root)) return true;
    let [joined, spelled] = ['', true];
    for (const next of words.slice(start)) {
      joined = fold(joined + next);
      if (joined === root || (long && spelled && joined.startsWith(root))) return true;
      if (joined.length >= root.length) return false;
      spelled &&= next.length <= 2;
    }
    return false;
  });
}

/**
 * Whether a text holds a blocked word. A root of four letters or more counts inside a word, or across words that spell
 * it whole or begin it in pieces of a letter or two; never from inside one word into another ("push it", "bit
 * chasers"). A shorter root counts only as whole words, as do those of `BLOCKED_WHOLE`, so ordinary words that hold
 * its letters pass. A double letter in a root is kept, so Niger is no slur.
 */
export function blocked(text: string): boolean {
  const [whole, split] = [wordsOf(text), wordsOf(apart(text))];
  const found = (root: string, long?: boolean) => holds(whole, root, long) || holds(split, root, long);
  return CODES.test(text) || BLOCKED.some((root) => found(root)) || BLOCKED_WHOLE.some((root) => found(root, false));
}

/** Whether a name claims to speak for the game: a reserved word, however its letters are dressed, as the whole name or
 *  its first or last word. Digits round a word are judged as letters and as a number after it, as in Admin1. */
export function reserved(name: string): boolean {
  return [name, name.replace(/(?<![a-z\d])\d+|\d+(?![a-z\d])/gi, '')].some((read) => {
    const words = wordsOf(apart(read));
    return [words.join(''), words[0] ?? '', words.at(-1) ?? ''].some((word) => RESERVED.has(skeleton(word)));
  });
}

const CALLSIGN = /^[A-Za-z0-9_-]{3,18}$/;
/** A commander's callsign as their file has it, or 'Commander' where it is none that strangers may read. */
export const callsignOf = (alias: unknown): string =>
  typeof alias === 'string' && CALLSIGN.test(alias) && !blocked(alias) && !reserved(alias) ? alias : 'Commander';

/** Why a username is refused, in words for the player, or null when others may read it. */
export function usernameRefusal(name: string): string | null {
  if (!USERNAME.test(name)) return 'Use 3 to 20 letters, digits or underscores, starting with a letter.';
  return blocked(name) || reserved(name) ? 'That name is not allowed: choose another.' : null;
}
