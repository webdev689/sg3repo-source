// The few sums that most of the reader's training goes to, done four numbers at a time. They are WebAssembly, put
// together here by hand: plain JavaScript takes five times as long, and the training uses no packages.
// The codes, by their names in WebAssembly's own text: 0x20, 0x21 and 0x22 are local.get, .set and .tee; 0x41 and 0x43
// i32.const and f32.const; 0x6a, 0x6b and 0x74 i32.add, .sub and .shl; 0x92 f32.add; 0x38 f32.store;
// 0x03, 0x0d and 0x0b loop, br_if and end. What begins with 0xfd works on four numbers at once.
type Code = readonly number[];
const [I32, F32, V128] = [0x7f, 0x7d, 0x7b];
const simd = (code: number, ...rest: number[]) => [0xfd, ...long(code), ...rest];
const long = (n: number): number[] => (n < 128 ? [n] : [(n & 127) | 128, ...long(n >> 7)]);
const sized = (bytes: Code) => [...long(bytes.length), ...bytes];
const listed = (items: readonly Code[]) => sized([...long(items.length), ...items.flat()]);
const [STORE, SPLAT, ROOT] = [simd(11, 2, 0), simd(19), simd(227)];
const [ADD, SUB, MUL, DIV] = [simd(228), simd(229), simd(230), simd(231)];
const get = (local: number) => [0x20, local];
const set = (local: number) => [0x21, local];
const load = (local: number, skip = 0) => [...get(local), ...simd(0, 2, skip)];
const after = (local: number, size: number) => [
  ...get(local),
  0x41,
  ...(size < 64 ? [size] : [size | 128, 0]),
  0x6a,
  ...set(local),
];
const number = (value: number) => [0x43, ...new Uint8Array(Float32Array.of(value).buffer), ...SPLAT];
/** Does its steps again until a count has come down to nothing. */
const loop = (count: number, size: number, ...steps: Code[]) => [
  0x03,
  0x40,
  ...steps.flat(),
  ...get(count),
  0x41,
  size,
  0x6b,
  0x22,
  count,
  0x0d,
  0,
  0x0b,
];
const four = [0, 1, 2, 3];
/** From one row to the next: local 2 counts its numbers, and each takes four bytes. */
const rowOn = [...get(2), 0x41, 2, 0x74, 0x6a];
const sums: { takes: Code; counters?: number; vectors: number; does: Code[] }[] = [
  // add(to, from, count, much): to += from * much.
  {
    takes: [I32, I32, I32, F32],
    vectors: 1,
    does: [
      [...get(3), ...SPLAT, ...set(4)],
      loop(2, 4, get(0), load(0), load(1), get(4), MUL, ADD, STORE, after(0, 16), after(1, 16)),
    ],
  },
  // addFour(to, from, width, one, two, three, four): to += four rows of `width`, from `from` on, each times its own.
  {
    takes: [I32, I32, I32, F32, F32, F32, F32],
    counters: 3,
    vectors: 4,
    does: [
      // Locals 7, 8 and 9 are where the second, third and fourth row stand.
      ...[7, 8, 9].map((local) => [...get(local === 7 ? 1 : local - 1), ...rowOn, ...set(local)]),
      ...four.map((i) => [...get(3 + i), ...SPLAT, ...set(10 + i)]),
      loop(
        2,
        4,
        [...get(0), ...load(0)],
        ...[1, 7, 8, 9].map((local, i) => [...load(local), ...get(10 + i), ...MUL, ...ADD]),
        STORE,
        ...[0, 1, 7, 8, 9].map((local) => after(local, 16)),
      ),
    ],
  },
  // score(to, lines, rows, width, count, apart): what each of `count` rows makes with each of four lines. The four go
  // at once because the rows are too many to be read from far memory four times.
  {
    takes: [I32, I32, I32, I32, I32, I32],
    counters: 5,
    vectors: 5,
    does: [
      loop(
        4,
        1,
        // Locals 6 to 9 go along the four lines, 10 counts, 11 to 14 hold the sums and 15 the row.
        ...four.map((i) => [...(i ? [...get(5 + i), ...get(3), 0x41, 2, 0x74, 0x6a] : get(1)), ...set(6 + i)]),
        ...four.map((i) => [...number(0), ...set(11 + i)]),
        [...get(3), ...set(10)],
        loop(
          10,
          8,
          ...[0, 16].flatMap((skip) => [
            [...load(2, skip), ...set(15)],
            ...four.map((i) => [...get(11 + i), ...load(6 + i, skip), ...get(15), ...MUL, ...ADD, ...set(11 + i)]),
          ]),
          ...[2, 6, 7, 8, 9].map((local) => after(local, 32)),
        ),
        ...four.map((i) => [
          ...get(0),
          ...four.slice(0, i).flatMap(() => [...get(5), 0x6a]),
          ...four.flatMap((lane) => [...get(11 + i), ...simd(31, lane), ...(lane ? [0x92] : [])]),
          ...[0x38, 2, 0],
        ]),
        after(0, 4),
      ),
    ],
  },
  // step(now, slope, mean, square, count, pace): moves each number down its slope (Adam), and forgets the slope.
  {
    takes: [I32, I32, I32, I32, I32, F32],
    vectors: 4,
    does: [
      [...get(5), ...SPLAT, ...set(6)],
      loop(
        4,
        4,
        [...load(1), ...set(7), ...get(1), ...number(0), ...STORE],
        [...get(2), ...load(2), ...number(0.9), ...MUL, ...get(7), ...number(0.1), ...MUL, ...ADD, 0x22, 8, ...STORE],
        [...get(3), ...load(3), ...number(0.999), ...MUL, ...get(7), ...get(7), ...MUL, ...number(0.001), ...MUL],
        [...ADD, 0x22, 9, ...STORE],
        [...get(0), ...load(0), ...get(8), ...get(6), ...MUL, ...get(9), ...ROOT, ...number(1e-8), ...ADD, ...DIV],
        [...SUB, ...STORE],
        ...four.map((i) => after(i, 16)),
      ),
    ],
  },
];
const wasm = Uint8Array.from([
  0,
  0x61,
  0x73,
  0x6d,
  1,
  0,
  0,
  0,
  ...[1, ...listed(sums.map(({ takes }) => [0x60, ...sized(takes), 0]))],
  ...[2, ...listed([[1, 0x6d, 1, 0x6d, 2, 0, 1]])],
  ...[3, ...listed(Object.keys(sums).map((i) => [Number(i)]))],
  ...[7, ...listed(['add', 'addFour', 'score', 'step'].map((name, i) => [...sized([...Buffer.from(name)]), 0, i]))],
  ...[
    10,
    ...listed(
      sums.map(({ counters = 0, vectors, does }) => sized([2, counters, I32, vectors, V128, ...does.flat(), 0x0b])),
    ),
  ],
]);

export interface Sums {
  /** Room for so many numbers, all nothing, and where the sums find them: `at` counts in bytes. */
  room(size: number): Room;
  /** Adds a row of another to a row of one, or so much of it. */
  add(to: number, from: number, count: number, much: number): void;
  /** Adds so much of each of four rows that stand one after another to a row. */
  addFour(to: number, from: number, count: number, one: number, two: number, three: number, four: number): void;
  /** What each of `count` rows makes with each of four lines that stand one after another, `width` numbers in each.
   *  The sums of one line stand together, and those of the next begin `apart` bytes on. */
  score(to: number, lines: number, rows: number, width: number, count: number, apart: number): void;
  /** Moves numbers down their slopes by Adam's rule and forgets the slopes. */
  step(now: number, slope: number, mean: number, square: number, count: number, pace: number): void;
}
export interface Room {
  readonly at: number;
  readonly numbers: Float32Array;
}

/** The sums, with room for so many numbers in all. */
export function sumsFor(size: number): Sums {
  const memory = new WebAssembly.Memory({ initial: Math.ceil((size * 4) / 65536) + 1 });
  const made = new WebAssembly.Instance(new WebAssembly.Module(wasm), { m: { m: memory } });
  let used = 0;
  return {
    ...(made.exports as unknown as Omit<Sums, 'room'>),
    room(size) {
      const start = used;
      used += Math.ceil(size / 4) * 16;
      return { at: start, numbers: new Float32Array(memory.buffer, start, size) };
    },
  };
}
