// A line as the quiz takes it: short ways of writing written out, number words as digits, marks apart, and the small
// words that only fill a line gone. It also holds how a commander says a number, which every part of the quiz shares.
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { set } from './hearLexicon.ts';
import type { Moment } from './types.ts';

/** An answer, before it becomes an offer: ways to say it, and what it rests on for whoever doubts it or asks how. */
export interface Solved {
  readonly move: string;
  readonly says: readonly string[];
  /** The answer alone: "68", "Lima". */
  readonly short: string;
  readonly work?: string;
  /** The number it came to, for "now double it". */
  readonly value?: number;
  readonly sure?: number;
}

export interface Line {
  /** All of it in plain words, with its stops. */
  readonly text: string;
  /** Its sentences, the last first, without their marks: a question mostly comes last. */
  readonly parts: readonly string[];
  /** As it was typed, in lower case. */
  readonly raw: string;
  readonly asks: boolean;
}

export type Solver = (line: Line, moment: Moment) => Solved | undefined;

const EXPAND: Readonly<Record<string, string>> = {
  ...{ whats: 'what is', wats: 'what is', whos: 'who is', wheres: 'where is', hows: 'how is', whens: 'when is' },
  ...{ thats: 'that is', theres: 'there is', its: 'it is', im: 'i am', ive: 'i have', weve: 'we have' },
  ...{ u: 'you', r: 'are', ur: 'your', wat: 'what', wut: 'what', waht: 'what', hw: 'how', til: 'until' },
  ...{ till: 'until', hrs: 'hours', hr: 'hour', mins: 'minutes', min: 'minutes', secs: 'seconds', wks: 'weeks' },
  ...{ cred: 'credits', creds: 'credits', dont: 'do not', doesnt: 'does not', isnt: 'is not', cant: 'can not' },
  ...{ arent: 'are not', didnt: 'did not', wont: 'will not', kilometres: 'kilometers', metres: 'meters' },
  ...{ kilometre: 'kilometer', metre: 'meter', litres: 'liters', litre: 'liter', centimetres: 'centimeters' },
  ...{ colour: 'color', colours: 'colors', takeaway: 'take away', alarms: 'alarm', gonna: 'going to', n: 'and' },
  ...{
    squareroot: 'square root',
    percentage: 'percent',
    pct: 'percent',
    equals: 'equal',
    wanna: 'want to',
    capitol: 'capital',
  },
};
/** What fills a line and changes nothing it asks. */
const FILLERS = set(
  'lol lmao haha hahaha pls please plz bro bruh mate dude tho though btw um umm uh hmm hm ok okay hey yo ' +
    'actually just quickly exactly roughly anyway alright sir commander tbh rn honestly ngl kinda ' +
    'basically literally ah oh aha',
);
const OPENERS = new RegExp(
  String.raw`^(?:(?:so|and|but|well|now|right|then|wait|hi|hello|man|cool|nice|next|also|here is one|try this|` +
    String.raw`quick (?:one|question|sum|maths?)|(?:random|serious|silly|dumb|stupid|important|another|one more|` +
    String.raw`last|next|trivia|maths?|easy|hard) (?:question|one)|question|riddle(?: for you)?|` +
    String.raw`(?:riddle me|answer(?: me)?|tell me|solve) this(?: one)?|` +
    String.raw`settle (?:this|a bet|an argument)|(?:test|one) for you|change of subject|` +
    String.raw`(?:do|would|can|could) you (?:happen to )?(?:know|tell me|remember|work out)|(?:can|could) you|` +
    String.raw`you know|i wonder|any idea|(?:let us|lets) see|tell me|remind me|help me(?: out)?|` +
    String.raw`(?:my|the) (?:son|daughter|kid|friend|brother|sister|dad|mom|mum|wife|husband) (?:asks|is asking|` +
    String.raw`wants to know)|i (?:want|need) to know|i forgot|i always forget)[ ,:]+)+`,
);

const SMALL = new Map(
  (
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen ' +
    'eighteen nineteen'
  )
    .split(' ')
    .map((word, value) => [word, value] as const),
);
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
TENS.forEach((word, spot) => SMALL.set(word, (spot + 2) * 10));
SMALL.set('nought', 0).set('fourty', 40).set('fourtey', 40).set('ninty', 90);
const GREAT = new Map([
  ['dozen', 12],
  ['hundred', 100],
  ['thousand', 1000],
  ['grand', 1000],
  ['million', 1e6],
  ['billion', 1e9],
]);
const BESIDE_ONE =
  /^(?:plus|minus|times|divided|over|point|by|from|between|percent|x|\+|-|\*|\/|hundred|thousand|million)$/;
const PARTS = /^(?:half|third|quarter|fifth|sixth|eighth|tenth)$/;

/** A number in words that begins here: "one hundred and twenty", "a dozen", "5 thousand", "three point five". */
function numberAt(words: readonly string[], spot: number): { readonly value: number; readonly to: number } | undefined {
  let [total, now, to, seen] = [0, 0, spot, false];
  let last: 'small' | 'ten' | 'great' | 'digits' | undefined;
  for (; to < words.length; to++) {
    const word = words[to]!;
    const next = words[to + 1] ?? '';
    const small = SMALL.get(word);
    const great = GREAT.get(word);
    if (/^\d+(?:\.\d+)?$/.test(word) && !seen && GREAT.has(next)) [now, last] = [Number(word), 'digits'];
    else if (word === 'a' && !seen && GREAT.has(next)) [now, last] = [1, 'small'];
    else if (small !== undefined) {
      if (last === 'small' || last === 'digits' || (last === 'ten' && (small === 0 || small > 9))) break;
      if (word === 'one' && last === undefined) {
        const near = BESIDE_ONE.test(next) || BESIDE_ONE.test(words[to - 1] ?? '') || PARTS.test(next);
        if (!near && !(next === 'to' && SMALL.has(words[to + 2] ?? ''))) return undefined;
      }
      [now, last] = [now + small, small >= 20 ? 'ten' : 'small'];
    } else if (great !== undefined && (seen || great !== 1000 || word === 'thousand')) {
      if (!seen && word !== 'dozen' && words[to - 1] !== 'a') now = 1;
      if (great < 1000) now = (now || 1) * great;
      else [total, now] = [total + (now || 1) * great, 0];
      last = 'great';
    } else if (word === 'and' && last === 'great' && SMALL.has(next) && words[to - 1] !== 'dozen') continue;
    else if (word === 'point' && seen && SMALL.has(next)) {
      let tail = '';
      while ((SMALL.get(words[to + 1] ?? '') ?? 10) < 10) tail += SMALL.get(words[++to]!);
      return { value: Number(`${total + now}.${tail}`), to: to + 1 };
    } else break;
    seen = true;
  }
  return seen ? { value: total + now, to } : undefined;
}

/** What was typed in the plainest words, its numbers as digits and its marks apart: "what is 17 * 4 ?" */
export function plainly(text: string): string {
  const words = (
    text
      .toLowerCase()
      .replace(/\b(\d)['’′](\d{1,2})\b["”]?/g, '$1 foot $2')
      .replace(/²/g, ' squared ')
      .replace(/³/g, ' cubed ')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f'’‘`]/g, '')
      .replace(/(?<=[a-z]{2})-(?=[a-z]{2})/g, ' ')
      .replace(/(\d),(?=\d{3}\b)/g, '$1')
      .replace(/[$£€]/g, '')
      .replace(/(\d)k\b/g, '$1 thousand')
      .match(/\d+(?:st|nd|rd|th)\b|\d+(?:\.\d+)?|\.\d+|[a-z]+|√|[^\sa-z\d]/g) ?? []
  )
    .flatMap((word) => (Object.hasOwn(EXPAND, word) ? EXPAND[word]!.split(' ') : word))
    .filter((word) => !FILLERS.has(word));
  const found: string[] = [];
  for (let spot = 0; spot < words.length;) {
    const number = numberAt(words, spot);
    found.push(number ? String(number.value) : words[spot]!);
    spot = number?.to ?? spot + 1;
  }
  return found
    .join(' ')
    .replace(/(\d+(?:\.\d+)?) and (?:a|1|0\.5) ?half\b/g, (_all, whole: string) => String(Number(whole) + 0.5))
    .replace(/(\d+) and (?:a|1) quarter\b/g, (_all, whole: string) => String(Number(whole) + 0.25))
    .replace(/(\d+) and 3 quarters\b/g, (_all, whole: string) => String(Number(whole) + 0.75))
    .replace(/\b(?:like|about|around|roughly|maybe|say) (?=\d)/g, '');
}

/** A sentence without what comes before its question or after it. */
export const bare = (part: string): string => {
  let text = part.replace(/^[\s,:;.-]+|[\s,:;]+$/g, '');
  for (let before = ''; before !== text;) [before, text] = [text, text.replace(OPENERS, '')];
  return text
    .replace(/(?:[ ,]+(?:do you know|you know|any idea|thanks|for me|if you know|off the top of your head|then))+$/, '')
    .trim();
};

const ASKS = new RegExp(
  String.raw`\b(?:what|which|who|when|where|why|how)\b|^(?:is|are|do|does|did|can|could|has|have|` +
    String.raw`will|would|was|were)\b|\b(?:is|does|did|do|can|would|will) (?:it|they)\b`,
);

/** The line as typed, and once more with its typos put right where that reads otherwise. */
export function linesOf({ heard }: Pick<Moment, 'heard'>): readonly Line[] {
  const raw = heard.text.toLowerCase();
  return [...new Set([plainly(heard.text), plainly(heard.clean)])].map((text) => {
    const parts = text
      .split(/ ?[?!]+ ?| \.(?= |$)|\n/)
      .map(bare)
      .filter(Boolean)
      .toReversed();
    return { text, raw, parts, asks: raw.includes('?') || parts.some((part) => ASKS.test(part)) };
  });
}

/** A number as it is said: words up to twelve, then digits, and no more of its tail than anybody wants. */
export function numeral(value: number): string {
  const round = tidy(value);
  if (round < 0) return `minus ${numeral(-round)}`;
  if (Number.isInteger(round) && round <= 12) return [...SMALL.keys()][round]!;
  const [whole, tail] = String(round).split('.');
  const digits = whole!.replace(/\B(?=(\d{3})+$)/g, ',') + (tail ? `.${tail}` : '');
  return refusalForLine(foldedLine(digits)) ? digits.split('').join(' ') : digits;
}
/** Two places after the point, more only for what is smaller than that, and no dust from the machine's own sums. */
export const tidy = (value: number): number =>
  Math.abs(value) >= 1 || value === 0 ? Math.round(value * 100 + Number.EPSILON) / 100 : Number(value.toPrecision(2));
/** Whether saying it took something off. */
export const isRounded = (value: number): boolean =>
  Math.abs(value - tidy(value)) > 1e-9 * Math.max(1, Math.abs(value));

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const counted = (value: number, one: string, many = `${one}s`): string =>
  `${numeral(value)} ${tidy(value) === 1 ? one : many}`;
/** "one, two and three". */
export const listed = (items: readonly string[], joiner = 'and'): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${joiner} ${items.at(-1)}`;
export const numbersIn = (text: string): number[] => (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
