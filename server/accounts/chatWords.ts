/** Check free text with Stargrim's name filter, folding lookalikes as No Shores does in chat. */
import { BLOCKED, BLOCKED_WHOLE, CODES } from './blockedWords.ts';
import { wordsOf } from './names.ts';

const LOOKS: Readonly<Record<string, string>> = {
  а: 'a',
  в: 'b',
  с: 'c',
  ԁ: 'd',
  е: 'e',
  ё: 'e',
  һ: 'h',
  н: 'h',
  і: 'i',
  ı: 'i',
  ј: 'j',
  к: 'k',
  м: 'm',
  о: 'o',
  р: 'p',
  ԛ: 'q',
  ѕ: 's',
  т: 't',
  у: 'y',
  х: 'x',
  α: 'a',
  β: 'b',
  ε: 'e',
  η: 'n',
  ι: 'i',
  κ: 'k',
  ν: 'v',
  ο: 'o',
  ρ: 'p',
  τ: 't',
  υ: 'u',
  χ: 'x',
};
const LOOKALIKE = new RegExp(`[${Object.keys(LOOKS).join('')}]`, 'gu');

/** Keep the original for display, but compare repeated lines across case, emoji joiners and accents. */
export function foldedLine(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\p{M}\u200d]/gu, '')
    .replace(LOOKALIKE, (letter) => LOOKS[letter] ?? letter);
}

const LINK = /(?:https?|ftp)\s*:|www\.|[\p{L}\p{N}_-]+[.。][a-z]{2,}\b|@\s*(?:everyone|here)\b/iu;
const INVITE = /\b(?:discord|discordapp)\s*(?:[.。]|\[\.\]|\bdot\b)\s*(?:gg|com|me|app)\b/iu;
const SPACED_LINK = /(?:\s+[.。]|\[\.\]|\bdot\b)\s*(?:gg|com|org|net|io|ly|xyz)\b/iu;
const NUMBER = /(?:\p{Nd}[ ().+-]*){10}/u;

const WHOLE = new Set([...BLOCKED, ...BLOCKED_WHOLE]);
const LONGEST = Math.max(...[...WHOLE].map((word) => word.length));
const INSIDE = BLOCKED.filter((word) => word.length >= 4);
const PREFIXES = new Set(Array.from(WHOLE).flatMap((word) => [...word].map((_unused, index) => word.slice(0, index))));

/** Use the name filter's words and repeat rules, but only complete words can make a phrase.
 *  A line can hold far more words than a name. Bound how many form one phrase and look it up once. */
function blockedPhrase(text: string): boolean {
  if (CODES.test(text)) return true;
  const words = wordsOf(text);
  for (let start = 0; start < words.length; start++) {
    let joined = '';
    for (let end = start; end < words.length && end < start + LONGEST; end++) {
      joined += words[end]!;
      const single = joined.replace(/([a-z])\1+/g, '$1');
      const double = joined.replace(/([a-z])\1{2,}/g, '$1$1');
      if (start === end && INSIDE.some((root) => single.includes(root) || double.includes(root))) return true;
      // These two common chat replies together also spell a blocked root.
      if (end === start + 1 && words[start] === 'go' && words[end] === 'ok') continue;
      if (WHOLE.has(single) || WHOLE.has(double)) return true;
      if (!PREFIXES.has(single) && !PREFIXES.has(double)) break;
    }
  }
  return false;
}

export function refusalForLine(folded: string): string | null {
  if (LINK.test(folded) || INVITE.test(folded) || SPACED_LINK.test(folded) || NUMBER.test(folded)) {
    return 'Leave out links, mass mentions and phone numbers.';
  }
  if (blockedPhrase(folded)) {
    return 'Remove the blocked word and try again.';
  }
  return null;
}
