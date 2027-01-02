// Says which of the library's moves a line is. It is a small trained sorter and writes nothing: the line's words, pairs
// of words and groups of letters each have a row of numbers, and so does what every common word means, so that a word
// nobody wrote in the library still counts as its neighbors do. `tools/talk/train.ts` makes the numbers.
import { isWordy, nameOf } from './hearLexicon.ts';
import common from './meanings.json' with { type: 'json' };
import numbers from './reader.json' with { type: 'json' };
import type { Read } from './types.ts';

/** What came before a line: the move the commander answered last, and the move of the player's last line. */
export interface Before {
  readonly mine?: string | undefined;
  readonly yours?: string | undefined;
}

/** How many numbers a line becomes, how many rows its words share, and how many numbers a word's meaning has. */
export const WIDTH = 192;
export const ROWS = 4096;
export const DEEP = 48;
/** What is taken of the words' meanings: of all of them, the strongest of each number, and the line's first three. */
export const POOLS = 3;
const ANSWERS = 8;

/** Short ways to write words, and the words. Anything `hear.ts` has put right already passes unchanged. */
const SPELLED = new Map(
  (
    'dont=do not|doesnt=does not|didnt=did not|cant=can not|cannot=can not|wont=will not|isnt=is not|arent=are not|' +
    'wasnt=was not|werent=were not|havent=have not|hasnt=has not|hadnt=had not|wouldnt=would not|couldnt=could not|' +
    'shouldnt=should not|aint=is not|im=i am|ive=i have|youre=you are|ur=your|youve=you have|youd=you would|' +
    'youll=you will|theyre=they are|theyve=they have|theyll=they will|hes=he is|shes=she is|thats=that is|' +
    'theres=there is|whats=what is|wheres=where is|whos=who is|hows=how is|lets=let us|u=you|r=are|y=why|n=and|' +
    'ya=you|gonna=going to|wanna=want to|gotta=got to|gimme=give me|lemme=let me|dunno=do not know|' +
    'idk=i do not know|tbh=to be honest|rn=right now|smth=something|ppl=people|thx=thanks|ty=thanks|pls=please|' +
    'plz=please|cuz=because|cos=because|bc=because|tho=though|tmrw=tomorrow|wdym=what do you mean|' +
    'hbu=how about you|wbu=what about you|btw=by the way|nvm=never mind|k=ok|okay=ok|yea=yeah|yep=yes|yup=yes|' +
    'nah=no|nope=no'
  )
    .split('|')
    .map((pair) => pair.split('=') as [string, string]),
);

/** What every name is read as: who it is says nothing of what is said of them. */
export const SOMEBODY = 'somebody';

/** A line as the reader takes it: its words and numbers, and where it asks or shouts. */
export const tokens = (line: string): string[] =>
  (
    line
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f'‘’]/g, '')
      .replace(/(.)\1{2,}/g, '$1$1')
      .match(/[a-z]+|\d+|[?!]/g) ?? []
  ).flatMap((word) => (nameOf(word) && !isWordy(word) ? SOMEBODY : (SPELLED.get(word)?.split(' ') ?? word)));

/** A number for a word, or for a part of one. */
function hash(word: string, seed: number, from = 0, to = word.length): number {
  let sum = 2166136261 ^ seed;
  for (let i = from; i < to; i++) sum = Math.imul(sum ^ word.charCodeAt(i), 16777619);
  sum = Math.imul(sum ^ (sum >>> 15), 2246822507);
  return sum ^ (sum >>> 13);
}

/** Rows, and how much each counts: as much in all for a long line as for a short one. */
interface Features {
  rows: number[];
  counts: number[];
}
function group(into: Features, ids: readonly number[]): void {
  for (const id of ids) {
    into.rows.push((id >>> 0) % ROWS);
    into.counts.push(1 / Math.sqrt(ids.length));
  }
}

/** The rows a line's words stand for: each word, each pair, how it begins, ends and asks, and its groups of letters. */
export function features(words: readonly string[]): Features {
  const into: Features = { rows: [], counts: [] };
  const ids = words.map((word) => hash(word, 1));
  const edged = [2, ...ids, 3];
  group(into, ids);
  group(
    into,
    edged.slice(1).map((id, i) => hash('', Math.imul(edged[i]!, 31) + id)),
  );
  group(into, [
    hash(words[0] ?? '', 4),
    hash(words.at(-1) ?? '', 5),
    hash('', 6000 + Math.min(12, words.length)),
    hash(words.slice(0, 2).join(' '), 7),
    ...(words.includes('?') ? [8] : []),
    ...(words.some((word) => /\d/.test(word)) ? [9] : []),
  ]);
  const letters: number[] = [];
  for (const word of words) {
    const whole = `<${word}>`;
    for (const size of [3, 4])
      for (let i = 0; i + size <= whole.length; i++) letters.push(hash(whole, 10 + size, i, i + size));
  }
  group(into, letters);
  return into;
}

/** The rows of what came before a line: each move, and its domain. */
export function featuresBefore({ mine, yours }: Before): Features {
  const into: Features = { rows: [], counts: [] };
  if (mine) group(into, [hash(mine, 20), hash(mine.split('.')[0]!, 21)]);
  if (yours) group(into, [hash(yours, 30), hash(yours.split('.')[0]!, 31)]);
  return into;
}

function bytes(text: string): Int8Array {
  const letters = atob(text);
  const out = new Int8Array(letters.length);
  for (let i = 0; i < out.length; i++) out[i] = letters.charCodeAt(i);
  return out;
}
const singles = (text: string) => new Float32Array(bytes(text).buffer);
/** Numbers kept as halves of bytes, -7 to 7. */
export function halves(text: string): Int8Array {
  const packed = bytes(text);
  const out = new Int8Array(packed.length * 2);
  for (let i = 0; i < packed.length; i++) {
    out[2 * i] = (packed[i]! << 28) >> 28;
    out[2 * i + 1] = packed[i]! >> 4;
  }
  return out;
}

/** The common words, the commonest first, and what they mean, as `train.ts` packed it. */
export interface Words {
  readonly words: string;
  readonly meanings: string;
}
export interface Meanings {
  readonly at: ReadonlyMap<string, number>;
  readonly numbers: Int8Array;
}
export const meaningsOf = ({ words, meanings }: Words): Meanings => ({
  at: new Map(words.split(' ').map((word, i) => [word, i])),
  numbers: halves(meanings),
});

/** What a line's words mean together. A common word counts less than a rare one. */
export function meaning(words: readonly string[], { at, numbers }: Meanings): Float64Array {
  const out = new Float64Array(POOLS * DEEP);
  const known = words.flatMap((word) => at.get(word) ?? []);
  if (!known.length) return out;
  const counts = known.map((i) => 1 / (1 + 100 / (i + 2)));
  const all = Math.sqrt(counts.reduce((sum, count) => sum + count * count, 0));
  const first = Math.min(3, known.length);
  for (let k = 0; k < DEEP; k++) {
    let most = -7;
    for (let i = 0; i < known.length; i++) {
      const number = numbers[known[i]! * DEEP + k]!;
      out[k]! += (number * counts[i]!) / all / 4;
      if (number > most) most = number;
      if (i < first) out[2 * DEEP + k]! += number / first / 4;
    }
    out[DEEP + k] = most / 4;
  }
  return out;
}

/** The numbers of a trained reader, by what they weigh. */
export interface Reader {
  readonly moves: readonly string[];
  readonly meanings: Meanings;
  /** WIDTH numbers for each row of features, and for each move. */
  readonly rows: Int8Array | Float32Array;
  readonly out: Int8Array | Float32Array;
  /** What each number of a meaning adds, for each of a line's WIDTH numbers. */
  readonly pools: Int8Array | Float32Array;
  /** What one step of each of those three stands for. */
  readonly scales: ArrayLike<number>;
  /** What is added for every line, and for each move. */
  readonly base: ArrayLike<number>;
  readonly lean: ArrayLike<number>;
  /** How far apart the moves are set, so that what the reader says it is sure of is so that often. */
  readonly heat: number;
}

/** What some numbers come to with each row of a table. Most of a reading's time goes here, so four rows go at once. */
function against(numbers: Float64Array, table: Int8Array | Float32Array, scale: number): Float64Array {
  const width = numbers.length;
  const all = new Float64Array(table.length / width);
  let row = 0;
  for (; row + 4 <= all.length; row += 4) {
    const [one, two, three, four] = [row * width, (row + 1) * width, (row + 2) * width, (row + 3) * width];
    let [a, b, x, y] = [0, 0, 0, 0];
    for (let k = 0; k < width; k++) {
      const number = numbers[k]!;
      a += number * table[one + k]!;
      b += number * table[two + k]!;
      x += number * table[three + k]!;
      y += number * table[four + k]!;
    }
    all[row] = a * scale;
    all[row + 1] = b * scale;
    all[row + 2] = x * scale;
    all[row + 3] = y * scale;
  }
  for (; row < all.length; row++)
    for (let k = 0; k < width; k++) all[row]! += numbers[k]! * table[row * width + k]! * scale;
  return all;
}

/** How likely each of the moves is for a line, in the order of `reader.moves`. */
export function likely(reader: Reader, words: readonly string[], before: Before = {}): Float64Array {
  const { scales, base, lean, heat } = reader;
  const line = against(meaning(words, reader.meanings), reader.pools, scales[1]!);
  for (let k = 0; k < WIDTH; k++) line[k]! += base[k]!;
  for (const { rows, counts } of [features(words), featuresBefore(before)])
    for (let i = 0; i < rows.length; i++) {
      const much = counts[i]! * scales[0]!;
      const from = rows[i]! * WIDTH;
      for (let k = 0; k < WIDTH; k++) line[k]! += much * reader.rows[from + k]!;
    }
  const all = against(line.map(Math.tanh), reader.out, scales[2]!);
  for (let move = 0; move < all.length; move++) all[move]! += lean[move]!;
  let most = -Infinity;
  for (const each of all) most = Math.max(most, each);
  let total = 0;
  for (let move = 0; move < all.length; move++) total += all[move] = Math.exp((all[move]! - most) * heat);
  return all.map((each) => each / total);
}

/** The reader as `train.ts` kept it. */
export interface Kept {
  readonly stamp: string;
  readonly moves: string;
  readonly rows: string;
  readonly pools: string;
  readonly out: string;
  readonly base: string;
  readonly lean: string;
  readonly scales: string;
  readonly heat: number;
}
export const unpack = (kept: Kept, words: Words): Reader => ({
  ...kept,
  moves: kept.moves.split(' '),
  meanings: meaningsOf(words),
  rows: halves(kept.rows),
  pools: bytes(kept.pools),
  out: halves(kept.out),
  base: singles(kept.base),
  lean: singles(kept.lean),
  scales: singles(kept.scales),
});

/** The likeliest moves of all, the likeliest first. */
export function best({ moves }: Reader, all: Float64Array): Read[] {
  let top: number[] = [];
  for (let move = 0; move < all.length; move++)
    if (top.length < ANSWERS || all[move]! > all[top.at(-1)!]!)
      top = [...top, move].sort((a, b) => all[b]! - all[a]!).slice(0, ANSWERS);
  return top.map((move) => ({ move: moves[move]!, sure: all[move]! }));
}

let kept: Reader | undefined;
const reader = () => (kept ??= unpack(numbers, common));

/** Every move the reader knows, in the order of its chances. */
export const moveNames = (): readonly string[] => reader().moves;

/** How likely each move is for a line. */
export const chances = (clean: string, before: Before = {}): Float64Array => likely(reader(), tokens(clean), before);

/** How alike two moves are to the reader, 1 for the same: those it finds hard to tell apart are near. */
export function nearness(one: number, other: number): number {
  const { out } = reader();
  let [both, first, second] = [0, 0, 0];
  for (let k = 0; k < WIDTH; k++) {
    const [a, b] = [out[one * WIDTH + k]!, out[other * WIDTH + k]!];
    both += a * b;
    first += a * a;
    second += b * b;
  }
  return both / Math.sqrt(first * second || 1);
}

/** The likeliest moves of a line, the likeliest first, with how sure of each the reader is. */
export const read = (clean: string, before: Before = {}): Read[] => best(reader(), chances(clean, before));
