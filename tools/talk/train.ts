// Trains the talk's reader (`server/accounts/talk/read.ts`) on the lines in `says/` and on what the library says each
// move follows, and writes its numbers to `reader.json`. The same lines give the same numbers. What the common words
// mean is kept apart, in `meanings.json`, as it hardly ever changes.
//   node tools/talk/train.ts                 trains on every line and writes the numbers
//   node tools/talk/train.ts --words <file>  the same, and takes what words mean afresh from `wink-embeddings-sg-100d`
//   node tools/talk/train.ts --try [seed]    trains without 15% of the lines and prints how well it reads those
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Before,
  type Kept,
  type Meanings,
  type Reader,
  type Words,
  DEEP,
  POOLS,
  ROWS,
  WIDTH,
  best,
  features,
  featuresBefore,
  likely,
  meaning,
  meaningsOf,
  tokens,
  unpack,
} from '../../server/accounts/talk/read.ts';
import { sumsFor, type Sums } from './sums.ts';
import { tag } from '../../server/accounts/talk/hearTags.ts';
import { spelled, tokens as written } from '../../server/accounts/talk/hearWords.ts';
import type { Move, Read } from '../../server/accounts/talk/types.ts';

const root = join(import.meta.dirname, '../..');
const SAYS = join(root, 'tools/talk/says');
const LIBRARY = join(root, 'server/accounts/talk/library');
const KEPT = join(root, 'server/accounts/talk/reader.json');
const WORDS = join(root, 'server/accounts/talk/meanings.json');

const ROUNDS = 10;
const BATCH = 64;
/** How strongly a feature's numbers are drawn back to nothing, so that few lines teach little. */
const DECAY = 1e-4;
/** In how many ways each line is learned: as it was written, and with slips. */
const WAYS = 3;
/** How much of its own middle it does without at each line, so as not to lean on any one part of it. */
const SILENT = 0.5;
/** How far apart the moves are set, so that it is right as often as it says it is: `--try` tells the best. */
const HEAT = 1.2;
/** How many of the commonest words the reader knows the meaning of, besides those in the lines. */
const COMMON = 20_000;
/** How fast it learns, how much of each answer is left to the other moves, and how many features a round leaves out. */
const PACE = 0.002;
const DOUBT = 0.05;
const LEFT_OUT = 0.3;

export interface Line {
  readonly text: string;
  readonly move: string;
}

/** Every file of a folder of JSON, in the same order everywhere. */
const all = <T>(folder: string): Record<string, T> =>
  Object.fromEntries(
    readdirSync(folder)
      .filter((name) => name.endsWith('.json'))
      .sort()
      .flatMap((name) => Object.entries(JSON.parse(readFileSync(join(folder, name), 'utf8')) as Record<string, T>)),
  );

/** What the library says of a move: who says it, and what it usually follows. */
type Told = Pick<Move, 'when' | 'after'>;
export interface Lessons {
  readonly lines: readonly Line[];
  readonly told: ReadonlyMap<string, Told>;
}
export function lessons(): Lessons {
  const lines = Object.entries(all<string[]>(SAYS)).flatMap(([move, texts]) => texts.map((text) => ({ text, move })));
  const told = Object.entries(all<Move>(LIBRARY)).map(
    ([move, { when, after = [] }]) => [move, { when, after }] as const,
  );
  return { lines, told: new Map(told) };
}

/** What the reader was trained on, in short: it changes when a line or what a move follows does. */
export const stampOf = ({ lines, told }: Lessons) =>
  createHash('sha256')
    .update(JSON.stringify([lines.map(({ text, move }) => [move, text]), [...told]]))
    .digest('hex')
    .slice(0, 16);

/** Numbers from 0 to 1 that come in the same order every time (mulberry32). */
export function dice(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(from: readonly T[], roll: () => number): T => from[Math.floor(roll() * from.length)]!;

const BESIDE = new Map(
  ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].flatMap((row) =>
    [...row].map((key, i) => [key, [row[i - 1], row[i + 1]].filter((each) => each !== undefined)] as const),
  ),
);
/** A word as a hurried hand types it: a letter lost, swapped, doubled or missed. */
function slip(word: string, roll: () => number): string {
  if (word.length < 4) return word;
  const place = 1 + Math.floor(roll() * (word.length - 2));
  const [head, key, tail] = [word.slice(0, place), word[place]!, word.slice(place + 1)];
  const kind = Math.floor(roll() * 4);
  if (kind === 0) return head + tail;
  if (kind === 1) return head + tail[0]! + key + tail.slice(1);
  if (kind === 2) return head + key + key + tail;
  return head + pick(BESIDE.get(key.toLowerCase()) ?? [key], roll) + tail;
}
/** A line with a few of its words lost or mistyped. */
export function roughen(line: string, roll: () => number, lose = 0.06, mistype = 0.04): string {
  const words = line.split(/\s+/).flatMap((word) => {
    const rolled = roll();
    if (rolled < lose) return [];
    return rolled < lose + mistype ? slip(word, roll) : word;
  });
  return words.join(' ') || line;
}

const domainOf = (move: string) => move.slice(0, move.indexOf('.'));
/** What may have come before a line of a move: what the library says it follows, now and then anything, or nothing. */
function beforeOf(
  move: string,
  follows: readonly string[] = [],
  moves: ReadonlyMap<string, readonly string[]>,
  roll: () => number,
): Before {
  const anything = () => pick(moves.get(roll() < 0.35 ? domainOf(move) : pick([...moves.keys()], roll))!, roll);
  const known = () => {
    const after = pick(follows, roll);
    return after.includes('.') ? after : pick(moves.get(after) ?? [after], roll);
  };
  const rolled = roll();
  if (rolled < (follows.length ? 0.35 : 0.45)) return {};
  const last = follows.length && rolled < 0.85 ? known() : anything();
  const which = roll();
  return which < 0.7 ? { mine: last, yours: last } : which < 0.85 ? { mine: last } : { yours: last };
}

/** Numbers being learned, and which way each has gone of late. */
function learned(sums: Sums, size: number, spread: number, roll: () => number) {
  const [now, slope, mean, square] = [sums.room(size), sums.room(size), sums.room(size), sums.room(size)];
  if (spread) for (let i = 0; i < size; i++) now.numbers[i] = spread * bell(roll);
  return {
    now,
    slope,
    /** Moves some of the numbers, drawn back to nothing by so much of what they are. */
    step(from: number, count: number, pace: number, decay = 0) {
      if (decay) sums.add(slope.at + 4 * from, now.at + 4 * from, count, decay);
      sums.step(now.at + 4 * from, slope.at + 4 * from, mean.at + 4 * from, square.at + 4 * from, count, pace);
    },
  };
}
/** A number around nothing, seldom far from it. */
const bell = (roll: () => number) => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());

/** A line in one of the ways it may be typed, as the reader takes it. */
interface Typed {
  readonly rows: Uint16Array;
  readonly counts: Float32Array;
  readonly means: Float32Array;
}

/** Trains a reader on lines. */
export function train(given: readonly Line[], { told }: Lessons, meanings: Meanings, seed = 1): Reader {
  const roll = dice(seed);
  const moves = [...new Set(given.map(({ move }) => move))].sort();
  // What the library says of a move counts as one more line of it.
  const lines = [...given, ...moves.map((move) => ({ text: told.get(move)?.when ?? move, move }))];
  const domains = grouped(moves, domainOf);
  const number = new Map(moves.map((move, i) => [move, i]));
  const [MOVES, MEANT] = [moves.length, POOLS * DEEP];
  // The moves go four at a time: those past the last have no score, and so teach nothing.
  const FOURS = 4 * Math.ceil(MOVES / 4);
  const sums = sumsFor(4 * (ROWS + MEANT + FOURS + 1) * WIDTH + (4 + BATCH) * FOURS + BATCH * (3 * WIDTH + MEANT));
  const rows = learned(sums, ROWS * WIDTH, 0, roll);
  const pools = learned(sums, MEANT * WIDTH, 0.05, roll);
  const out = learned(sums, FOURS * WIDTH, 0.05, roll);
  const base = learned(sums, WIDTH, 0, roll);
  const lean = learned(sums, FOURS, 0, roll);
  // For each line of a batch: what its words mean, what comes of that, its numbers in the middle, which way those
  // should go, and how likely each move looks.
  const [meant, fromMeant] = [sums.room(BATCH * MEANT), sums.room(BATCH * WIDTH)];
  const [inner, back] = [sums.room(BATCH * WIDTH), sums.room(BATCH * WIDTH)];
  const scores = sums.room(BATCH * FOURS);
  /** How far off each move was, the lines of a batch side by side. */
  const off = new Float32Array(FOURS * BATCH);
  const typed = lines.map(({ text }) =>
    Array.from({ length: WAYS }, (_each, way): Typed => {
      const words = tokens(cleaned(way ? roughen(text, roll) : text));
      const { rows, counts } = features(words);
      return {
        rows: Uint16Array.from(rows),
        counts: Float32Array.from(counts),
        means: Float32Array.from(meaning(words, meanings)),
      };
    }),
  );
  const order = [...lines.keys()];
  const steps = Math.ceil(lines.length / BATCH) * ROUNDS;
  const touched = new Set<number>();
  const kept = new Uint8Array(BATCH * WIDTH);
  const used: [row: number, much: number][][] = [];
  /** What is too little to be worth adding each time: a few times what each move has if all are alike. */
  const LITTLE = 12 / MOVES;
  let taken = 0;

  /** Puts a line in its place in the batch: the rows its words stand for, and what they mean. */
  const place = ({ move }: Line, { rows: found, counts, means }: Typed, slot: number) => {
    const before = featuresBefore(beforeOf(move, told.get(move)?.after, domains, roll));
    used[slot] = [];
    inner.numbers.set(base.now.numbers, slot * WIDTH);
    meant.numbers.set(means, slot * MEANT);
    const take = (row: number, count: number) => {
      if (roll() < LEFT_OUT) return;
      const much = count / (1 - LEFT_OUT);
      used[slot]!.push([row, much]);
      touched.add(row);
      sums.add(inner.at + 4 * WIDTH * slot, rows.now.at + 4 * WIDTH * row, WIDTH, much);
    };
    found.forEach((row, i) => take(row, counts[i]!));
    before.rows.forEach((row, i) => take(row, before.counts[i]!));
  };
  /** How likely each move looks for every line of the batch. */
  const score = () => {
    for (let slot = 0; slot < BATCH; slot += 4)
      sums.score(fromMeant.at + 4 * WIDTH * slot, meant.at + 4 * MEANT * slot, pools.now.at, MEANT, WIDTH, 4 * WIDTH);
    for (let k = 0; k < BATCH * WIDTH; k++) {
      kept[k] = roll() < SILENT ? 0 : 1;
      inner.numbers[k] = kept[k]! && Math.tanh(inner.numbers[k]! + fromMeant.numbers[k]!) / (1 - SILENT);
    }
    for (let slot = 0; slot < BATCH; slot += 4)
      sums.score(scores.at + 4 * FOURS * slot, inner.at + 4 * WIDTH * slot, out.now.at, WIDTH, MOVES, 4 * FOURS);
  };
  /** Learns from one line of a scored batch: how far off each move was, and so which way its numbers should go. */
  const learn = ({ move }: Line, slot: number) => {
    const backAt = back.at + 4 * WIDTH * slot;
    const chances = scores.numbers.subarray(slot * FOURS, (slot + 1) * FOURS);
    let most = -Infinity;
    for (let id = 0; id < MOVES; id++) most = Math.max(most, (chances[id]! += lean.now.numbers[id]!));
    let total = 0;
    // Most moves are so unlikely that nothing is lost by taking them for impossible.
    for (let id = 0; id < MOVES; id++)
      total += chances[id] = chances[id]! < most - 12 ? 0 : Math.exp(chances[id]! - most);
    const right = number.get(move)!;
    for (let id = 0; id < MOVES; id++) {
      chances[id] = (chances[id]! / total - DOUBT / MOVES - (id === right ? 1 - DOUBT : 0)) / BATCH;
      lean.slope.numbers[id]! += chances[id]!;
      off[id * BATCH + slot] = chances[id]!;
    }
    for (let id = 0; id < MOVES; id += 4) addFour(backAt, out.now.at + 4 * WIDTH * id, chances, id);
    for (let k = slot * WIDTH; k < (slot + 1) * WIDTH; k++) {
      const value = inner.numbers[k]! * (1 - SILENT);
      back.numbers[k] = kept[k]! && (back.numbers[k]! * (1 - value * value)) / (1 - SILENT);
      if (kept[k])
        sums.add(pools.slope.at + 4 * MEANT * (k % WIDTH), meant.at + 4 * MEANT * slot, MEANT, back.numbers[k]!);
    }
    sums.add(base.slope.at, backAt, WIDTH, 1);
    for (const [row, much] of used[slot]!) sums.add(rows.slope.at + 4 * WIDTH * row, backAt, WIDTH, much);
  };
  /** Adds so much of each of four rows to another. What is too little to matter is added only now and then, and then as
   *  much more, which comes to the same in the end and spares most of the work. */
  const addFour = (to: number, from: number, much: Float32Array, first: number) => {
    const [a, b, x, y] = [much[first]!, much[first + 1]!, much[first + 2]!, much[first + 3]!];
    const often = (Math.max(Math.abs(a), Math.abs(b), Math.abs(x), Math.abs(y)) * BATCH) / LITTLE;
    if (often >= 1) sums.addFour(to, from, WIDTH, a, b, x, y);
    else if (roll() < often) sums.addFour(to, from, WIDTH, a / often, b / often, x / often, y / often);
  };

  for (let round = 0; round < ROUNDS; round++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(roll() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    for (let start = 0; start < order.length; start += BATCH) {
      off.fill(0);
      back.numbers.fill(0);
      const batch = order.slice(start, start + BATCH);
      batch.forEach((i, slot) => place(lines[i]!, pick(typed[i]!, roll), slot));
      score();
      batch.forEach((i, slot) => learn(lines[i]!, slot));
      for (let id = 0; id < MOVES; id++)
        for (let slot = 0; slot < BATCH; slot += 4)
          addFour(out.slope.at + 4 * WIDTH * id, inner.at + 4 * WIDTH * slot, off, id * BATCH + slot);
      const pace = PACE * (1 - taken++ / steps) + 1e-5;
      for (const row of touched) rows.step(row * WIDTH, WIDTH, pace, DECAY);
      touched.clear();
      pools.step(0, MEANT * WIDTH, pace);
      out.step(0, FOURS * WIDTH, pace);
      base.step(0, WIDTH, pace);
      lean.step(0, FOURS, pace);
    }
  }
  return {
    moves,
    meanings,
    rows: rows.now.numbers,
    pools: pools.now.numbers,
    out: out.now.numbers.subarray(0, MOVES * WIDTH),
    base: base.now.numbers,
    lean: lean.now.numbers.subarray(0, MOVES),
    scales: [1, 1, 1],
    heat: HEAT,
  };
}

/** Numbers as text: a byte for each, or half a byte, with the number that one step of them stands for. */
function packed(numbers: ArrayLike<number>, most: 7 | 127): { text: string; scale: number } {
  // A few wide ones are cut off, so that the many small ones keep their differences.
  const sizes = Float64Array.from(numbers, Math.abs).sort();
  const scale = sizes[Math.floor((sizes.length - 1) * (most === 7 ? 0.998 : 1))]! / most || 1;
  const steps = Int8Array.from(numbers, (each) => Math.max(-most, Math.min(most, Math.round(each / scale))));
  const bytes = most === 127 ? steps : halved(steps);
  return { text: Buffer.from(bytes.buffer).toString('base64'), scale };
}
const halved = (steps: Int8Array) =>
  Int8Array.from({ length: steps.length / 2 }, (_each, i) => (steps[2 * i]! & 15) | (steps[2 * i + 1]! << 4));

/** A line as `hear` cleans it, without all else that it hears in it: most of the time of training went on that. */
export function cleaned(text: string): string {
  const words = written(text);
  tag(words);
  return spelled(words);
}

/** What the common words mean, and every word of the lines, in DEEP numbers each instead of a hundred. */
export function wordsOf(file: string, lines: readonly Line[]): Words {
  const source = JSON.parse(readFileSync(file, 'utf8')) as { words: string[]; vectors: Record<string, number[]> };
  const ours = new Set(lines.flatMap(({ text }) => tokens(cleaned(text))));
  const sayable = source.words.filter((word) => /^(?:[a-z]+|\d{1,4}|[?!])$/.test(word));
  const words = sayable.filter((word, i) => i < COMMON || ours.has(word));
  const wide = words.map((word) => source.vectors[word]!.slice(0, 100));
  const middle = wide[0]!.map((_each, k) => wide.reduce((sum, each) => sum + each[k]!, 0) / wide.length);
  for (const each of wide) middle.forEach((mid, k) => (each[k]! -= mid));
  // The directions the words differ in most, found by turning guesses towards them again and again.
  const spread = middle.map((_row, a) =>
    middle.map((_each, b) => wide.reduce((sum, each) => sum + each[a]! * each[b]!, 0)),
  );
  const roll = dice(7);
  const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, each, i) => sum + each * b[i]!, 0);
  let ways = Array.from({ length: DEEP }, () => middle.map(() => roll() - 0.5));
  for (let turn = 0; turn < 60; turn++) {
    ways = ways.map((way) => spread.map((row) => dot(row, way)));
    ways.forEach((way, i) => {
      for (const other of ways.slice(0, i)) {
        const much = dot(way, other);
        other.forEach((each, k) => (way[k]! -= much * each));
      }
      const size = Math.sqrt(dot(way, way));
      way.forEach((each, k) => (way[k] = each / size));
    });
  }
  return {
    words: words.join(' '),
    meanings: packed(
      wide.flatMap((each) => ways.map((way) => dot(each, way))),
      7,
    ).text,
  };
}

/** A reader as it is kept. */
export function pack(reader: Reader, stamp: string): Kept {
  const [rows, pools, out] = [packed(reader.rows, 7), packed(reader.pools, 127), packed(reader.out, 7)];
  const singles = (numbers: ArrayLike<number>) => Buffer.from(Float32Array.from(numbers).buffer).toString('base64');
  return {
    stamp,
    moves: reader.moves.join(' '),
    rows: rows.text,
    pools: pools.text,
    out: out.text,
    base: singles(reader.base),
    lean: singles(reader.lean),
    scales: singles([rows.scale, pools.scale, out.scale]),
    heat: reader.heat,
  };
}

function grouped<T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

/** Some lines of each move for learning, and the rest for trying. */
export function parted(lines: readonly Line[], seed: number, share = 0.15): { learn: Line[]; held: Line[] } {
  const roll = dice(seed);
  const [learn, held]: [Line[], Line[]] = [[], []];
  for (const own of grouped(lines, ({ move }) => move).values()) {
    const shuffled = own.map((line) => [roll(), line] as const).sort(([a], [b]) => a - b);
    const cut = Math.max(1, Math.round(own.length * share));
    shuffled.forEach(([, line], i) => (i < cut ? held : learn).push(line));
  }
  return { learn, held };
}

interface Tried extends Line {
  readonly reads: readonly Read[];
}
const tried = (reader: Reader, lines: readonly Line[]): Tried[] =>
  lines.map((line) => ({ ...line, reads: best(reader, likely(reader, tokens(cleaned(line.text)))) }));
const mean = (numbers: readonly number[]) => numbers.reduce((sum, each) => sum + each, 0) / (numbers.length || 1);
const first = (each: Tried) => Number(each.reads[0]!.move === each.move);
const third = (each: Tried) => Number(each.reads.slice(0, 3).some(({ move }) => move === each.move));

/** How far apart to set the moves so that it is as often right as it says: the right moves are then likeliest. */
function heatFor(reader: Reader, held: readonly Line[]): number {
  const heats = Array.from({ length: 29 }, (_each, i) => (12 + i) / 20);
  const losses = heats.map(() => 0);
  for (const { text, move } of held) {
    const chances = likely({ ...reader, heat: 1 }, tokens(cleaned(text)));
    const right = chances[reader.moves.indexOf(move)]!;
    heats.forEach((heat, i) => {
      let all = 0;
      for (const chance of chances) all += chance ** heat;
      losses[i]! -= Math.log(right ** heat / all + 1e-9);
    });
  }
  return heats[losses.indexOf(Math.min(...losses))]!;
}

/** How well a reader does on lines it never saw: by domain, how honest it is, and which moves it takes for others. */
function report(reader: Reader, held: readonly Line[]): string {
  const all = tried(reader, held);
  const percent = (each: readonly number[]) => `${(100 * mean(each)).toFixed(1)}%`.padStart(7);
  const row = (name: string, some: readonly Tried[]) =>
    `${name.padEnd(10)}${String(some.length).padStart(6)} lines${percent(some.map(first))}${percent(some.map(third))}`;
  const byDomain = grouped(all, ({ move }) => domainOf(move));
  const bySure = grouped(all, ({ reads }) => Math.min(9, Math.floor(reads[0]!.sure * 10)));
  const wrong = grouped(
    all.filter((each) => !first(each)),
    ({ move, reads }) => `${move} read as ${reads[0]!.move}`,
  );
  return [
    'lines never seen, right at once and among the first three',
    row('all', all),
    ...[...byDomain].map(([domain, some]) => row(domain, some)),
    '',
    'how sure it said it was, and how often it was right',
    ...[...bySure]
      .sort(([a], [b]) => a - b)
      .map(
        ([, some]) => `${percent(some.map(({ reads }) => reads[0]!.sure))}${percent(some.map(first))}  ${some.length}`,
      ),
    '',
    'moves most often taken for another',
    ...[...wrong]
      .sort(([, a], [, b]) => b.length - a.length)
      .slice(0, 60)
      .map(([pair, some]) => `${some.length}  ${pair}: ${some.map(({ text }) => `"${text}"`).join(' / ')}`),
  ].join('\n');
}

if (import.meta.main) {
  const [how, which] = process.argv.slice(2);
  const given = lessons();
  const words = how === '--words' ? wordsOf(which!, given.lines) : (JSON.parse(readFileSync(WORDS, 'utf8')) as Words);
  const meanings = meaningsOf(words);
  if (how === '--try') {
    const { learn, held } = parted(given.lines, Number(which ?? 1));
    const reader = unpack(pack(train(learn, given, meanings), ''), words);
    console.log(report(reader, held));
    console.log(`\nthe best heat for these lines is ${heatFor(reader, held)}, and HEAT is ${HEAT}`);
  } else {
    const reader = train(given.lines, given, meanings);
    if (how === '--words') writeFileSync(WORDS, `${JSON.stringify(words, null, 2)}\n`);
    writeFileSync(KEPT, `${JSON.stringify(pack(reader, stampOf(given)), null, 2)}\n`);
    console.log(`learned ${given.lines.length} lines of ${reader.moves.length} moves: ${KEPT}`);
  }
}
