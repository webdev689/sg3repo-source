// How a commander tells of their own life: a subject is a row of facts, the most telling first, and each fact has
// several ways to be said. What the player asks next picks the next fact, so nothing is told twice and nothing changes
// between two tellings.
import { roll } from '../commandTemper.ts';
import type { Life, Sortie } from './selfOf.ts';
import type { Moment } from './types.ts';

/** What a fact is an answer to: the question itself, or one of those that come after it. */
export type Asked = 'lead' | 'why' | 'how' | 'when' | 'where' | 'who' | 'more' | 'yours';
export interface Fact {
  readonly to: Asked;
  readonly ways: readonly string[];
}
type Maybe<T> = T | false | '' | 0 | undefined;
/** Everything a commander knows of one subject. Nothing at all where their record has nothing. */
export type Topic = (life: Life, moment: Moment) => readonly Maybe<Fact>[];

const there = <T>(one: Maybe<T>): one is T => Boolean(one);
export const fact = (to: Asked, ...ways: readonly Maybe<string>[]): Fact | undefined => {
  const said = ways.filter(there);
  return said.length ? { to, ways: said } : undefined;
};
export const facts = (rows: ReturnType<Topic>): Fact[] => rows.filter(there);

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const SMALL = [
  ...'no one two three four five six seven eight nine ten eleven twelve'.split(' '),
  ...'thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '),
];
const TENS = '. . twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
/** A number in words: the chat filter reads digits as letters. Large ones are rounded, as people say them. */
export function count(n: number): string {
  if (n < 20) return SMALL[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${SMALL[n % 10]}` : '');
  const step = n < 975 ? 50 : n < 1950 ? 100 : 500;
  const near = Math.round(n / step) * step;
  const many = (size: number) => (near < 2 * size ? 'a' : count(Math.floor(near / size)));
  const whole =
    near < 1000
      ? `${many(100)} hundred${near % 100 ? ' and fifty' : ''}`
      : near % 1000 && near < 2000
        ? `${count(near / 100)} hundred`
        : `${many(1000)} thousand${near % 1000 ? ' five hundred' : ''}`;
  return near === n ? whole : `about ${whole}`;
}
export const counted = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
/** The numbers of a task in words: "Win a hundred Operations." */
export const inWords = (text: string) => text.replace(/\d[\d,]*/g, (n) => count(Number(n.replace(',', ''))));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** How long ago, as somebody would say it. Nobody here knows the player's own clock. */
export function ago(then: number, now: number): string {
  const gone = now - then;
  if (gone < 1.5 * HOUR) return 'about an hour ago';
  if (gone < 6 * HOUR) return 'a few hours ago';
  if (gone < 18 * HOUR) return 'earlier today';
  if (gone < 42 * HOUR) return 'yesterday';
  const days = Math.round(gone / DAY);
  if (days < 7) return `${count(days)} days ago`;
  if (days < 11) return 'about a week ago';
  if (days < 25) return `${count(Math.round(days / 7))} weeks ago`;
  return days < 45 ? 'about a month ago' : `${count(Math.round(days / 30))} months ago`;
}
/** How long something has lasted. */
export const lasted = (gone: number) =>
  gone < 2 * DAY
    ? 'a day or so'
    : gone < 60 * DAY
      ? counted(Math.round(gone / DAY), 'day')
      : `${count(Math.round(gone / DAY / 30))} months`;

export const names = (all: readonly string[]) =>
  all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
export const article = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

/** The same number for one commander and one subject every time, so that their tastes are their own and stay so. */
export const settled = (id: string, subject: string, many: number) =>
  [...`${id} ${subject}`].reduce((sum, letter) => roll(sum + letter.charCodeAt(0)), 11) % many;

/** Where a flight went: "Hollow Mouth on Thorn". */
export const placeOf = ({ region, planet }: Pick<Sortie, 'region' | 'planet'>) =>
  region ? `${region} on ${planet}` : planet;
export const jobOf = ({ kind }: Sortie) => (kind ? article(kind) : 'a run');

/** Whether the line says one of these names. */
export const namedIn = <T extends { readonly name: string }>(line: string, all: readonly T[]): T | undefined => {
  const words = ` ${line.toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, ' ')} `.replace(/ (\S+)s (?=)/g, ' $1s $1 ');
  return all.find(({ name }) => words.includes(` ${name.toLowerCase()} `));
};

/** How a commander takes a flight, by how they feel now and how steady they are. Only ever said of their own news. */
export function takes({ mood, nerve }: Life, won: boolean): string | undefined {
  const felt: Readonly<Record<string, readonly [string, string]>> = {
    Elated: ["I'd do it again right now.", "It hasn't spoiled my week."],
    Hopeful: ['Things are turning, I think.', "We'll get the next one."],
    Restless: ["I'm ready for another.", 'I want to go straight back.'],
    Frustrated: ['I still found things to pick at.', 'I keep going over it.'],
    Shaken: ["I still haven't settled.", "I'm not over it yet."],
    Weary: ['It took more out of us than it should.', 'We were slow, all of us.'],
  };
  const own = felt[mood]?.[won ? 0 : 1];
  if (own) return own;
  if (nerve >= 65) return won ? "I'd take a harder one next." : "I'd go back in tonight.";
  return nerve < 40 ? (won ? "I'll take that." : "I'm checking the way out twice now.") : undefined;
}
