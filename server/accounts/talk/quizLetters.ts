// Counting letters and looking at words: how many of a letter in a word, how long it is, how it is spelled, what it is
// backwards, and where a letter stands in the alphabet. The words are taken as they were typed, never put right first.
import { look } from './hearLexicon.ts';
import { capital, type Line, numeral, type Solved } from './quizWords.ts';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
const QUOTED = String.raw`(?:the word |the name |the phrase )?["'“‘]?([a-z]+)["'”’]?`;

const told = (
  move: string,
  short: string,
  says: readonly string[] = [`${capital(short)}.`],
  more: Partial<Solved> = {},
) => ({ move, short, says, ...more });
/** "s, t, r": letters one by one, as somebody spells. */
const spelt = (word: string) => word.toUpperCase().split('').join(', ');

const clean = (raw: string) =>
  raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/(?:[,.!? ]|\b(?:pls|please|lol|again|exactly|bro|then)\b)+$/g, '')
    .trim();

function letters(raw: string): Solved | undefined {
  const move = 'quiz.letters';
  const count = new RegExp(
    String.raw`\bhow many (?:letter |letters |times (?:does |do |is )?(?:the )?(?:letter ` +
      String.raw`)?)?["'“‘]?([a-z])["'”’]?(?:'?s|es)?["'”’]?(?: are)?(?: is)?(?: there)?(?: appears?|` +
      String.raw` come up| occurs?)?(?: does)? (?:in|does|has) ${QUOTED}(?: have| has| got)?$`,
  ).exec(raw);
  if (count) {
    const [, letter, word] = count;
    const spots = [...word!].flatMap((one, spot) => (one === letter ? [spot + 1] : []));
    const many = numeral(spots.length);
    return told(
      move,
      many,
      [`${capital(many)}.`, spots.length ? `${capital(many)}. I went letter by letter.` : `None that I can find.`],
      {
        value: spots.length,
        work: spots.length ? `${spelt(word!)}. I make it ${many}.` : `${spelt(word!)}. Not one in there.`,
      },
    );
  }
  const tally = new RegExp(
    String.raw`\bcount (?:the |how many )?(?:letter )?([a-z])(?:'?s)? (?:are )?in ${QUOTED}$`,
  ).exec(raw);
  if (tally) return letters(`how many ${tally[1]!} in ${tally[2]!}`);
  const sum = new RegExp(String.raw`\bcount (?:the |how many )?letters (?:are )?in ${QUOTED}$`).exec(raw);
  if (sum) return letters(`how many letters in ${sum[1]!}`);
  const long = new RegExp(
    String.raw`\bhow (?:many (letters|vowels|consonants|syllables)|long)(?: are| is)?(?: ` +
      String.raw`there)?(?: does| do| has)?(?: in)? ${QUOTED}(?: have| has| got)?$`,
  ).exec(raw);
  if (
    long &&
    long[2] &&
    long[1] &&
    long[1] !== 'syllables' &&
    !/^(?:the|a|an|your|my|this|that|alphabet|it|there|name)$/.test(long[2])
  ) {
    const vowels = [...long[2]].filter((letter) => 'aeiou'.includes(letter)).length;
    const value = long[1] === 'letters' ? long[2].length : long[1] === 'vowels' ? vowels : long[2].length - vowels;
    return told(move, numeral(value), undefined, { value, work: `${spelt(long[2])}.` });
  }
  if (/\bhow many letters (?:are (?:there )?)?(?:in |does )?the (?:english )?alphabet(?: have)?$/.test(raw))
    return told(move, '26');
  if (/\bhow many vowels(?: are)?(?: there)?(?: in (?:the (?:english )?alphabet|english))?$/.test(raw))
    return told(move, 'five', ['Five, and sometimes y.']);
  return undefined;
}

/** Words that people ask about, as they mostly write them. */
const MISSPELT: Readonly<Record<string, string>> = {
  ...{ definately: 'definitely', seperate: 'separate', recieve: 'receive', tommorow: 'tomorrow', wierd: 'weird' },
  ...{ neccessary: 'necessary', necesary: 'necessary', begining: 'beginning', beleive: 'believe', freind: 'friend' },
  ...{ accomodate: 'accommodate', occured: 'occurred', untill: 'until', goverment: 'government', calender: 'calendar' },
  ...{ embarass: 'embarrass', restaraunt: 'restaurant', buisness: 'business', neighbour: 'neighbor' },
};

function spelling(raw: string, { text }: Line): Solved | undefined {
  const move = 'quiz.spell';
  const back =
    new RegExp(
      String.raw`\b(?:spell|say|write|what is|what's|whats|reverse) ${QUOTED} (?:backwards?|in reverse|reversed)$`,
    ).exec(raw) ?? new RegExp(String.raw`^(?:can you )?reverse ${QUOTED}$`).exec(raw);
  if (back && back[1] !== 'it' && back[1]!.length < 20) {
    const say = [...back[1]!].reverse().join('');
    return told(move, say, say === back[1] ? [`${capital(say)}. It reads the same both ways.`] : [`${capital(say)}.`]);
  }
  const mirror = new RegExp(String.raw`^(?:so )?is ${QUOTED} a palindrome$`).exec(raw);
  if (mirror) {
    const yes = [...mirror[1]!].reverse().join('') === mirror[1];
    return told(move, yes ? 'yes' : 'no', [
      yes ? 'Yes. Same both ways.' : `No. Backwards it's "${[...mirror[1]!].reverse().join('')}".`,
    ]);
  }
  const how = new RegExp(
    String.raw`\b(?:how (?:do|would|does|to)(?: you| u| i| one)? ?spell|(?:(?:what is|what's|` +
      String.raw`whats) )?(?:the )?(?:right |` +
      String.raw`correct )?spelling of|^(?:can you |could you |how )?spell) ${QUOTED}(?: for me)?$`,
  ).exec(raw);
  if (!how || /^(?:it|that|this|better|things|properly|right|checker?)$/.test(how[1]!)) return undefined;
  // What was heard has its typos put right, so a word spelled wrong in the asking comes out right.
  const typed = how[1]!;
  const known = MISSPELT[typed] ?? (look(typed) ? typed : text.split(' ').at(-1)!);
  if (!look(known)) return told(move, 'not sure', ["I'd trust a dictionary over me for that one."], { sure: 0.75 });
  return told(move, known, [`${spelt(known)}.`, `Like this: ${known}.`]);
}

function alphabet(part: string): Solved | undefined {
  const move = 'quiz.letters';
  const spot =
    /\b(?:what|which)(?: is)? (?:the )?(\d{1,2})(?:st|nd|rd|th) letter(?: of| in)?(?: the)?(?: alphabet)?$/.exec(part);
  if (spot && ALPHABET[+spot[1]! - 1]) return told(move, ALPHABET[+spot[1]! - 1]!.toUpperCase());
  const first = /^(?:(?:what|which)(?: is)? )?(?:the )?(first|last) letter (?:of|in) (?:the )?alphabet$/.exec(part);
  if (first) return told(move, first[1] === 'first' ? 'A' : 'Z');
  const next = new RegExp(
    String.raw`\b(?:what|which) (?:letter )?(?:is |comes? )?(?:right )?(after|before) (?:the ` +
      String.raw`letter )?([a-z])(?: in the alphabet)?$`,
  ).exec(part);
  const beside = next && ALPHABET[ALPHABET.indexOf(next[2]!) + (next[1] === 'after' ? 1 : -1)];
  if (next)
    return beside ? told(move, beside.toUpperCase()) : told(move, 'nothing', ['Nothing. That is the end of the row.']);
  return undefined;
}

export function solveLetters(line: Line): Solved | undefined {
  const pieces = line.raw
    .split(/[?!\n]+|\.(?= |$)/)
    .map(clean)
    .filter(Boolean)
    .toReversed();
  for (const raw of pieces) {
    const found = letters(raw) ?? spelling(raw, line);
    if (found) return found;
  }
  for (const part of line.parts) {
    const found = alphabet(part);
    if (found) return found;
  }
  return undefined;
}
