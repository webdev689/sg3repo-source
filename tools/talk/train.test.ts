import assert from 'node:assert/strict';
import test from 'node:test';
import common from '../../server/accounts/talk/meanings.json' with { type: 'json' };
import numbers from '../../server/accounts/talk/reader.json' with { type: 'json' };
import { hear } from '../../server/accounts/talk/hear.ts';
import { likely, meaningsOf, tokens, unpack } from '../../server/accounts/talk/read.ts';
import { sumsFor } from './sums.ts';
import { cleaned, dice, lessons, pack, parted, roughen, stampOf, train } from './train.ts';

test('the reader was trained on the lines and moves as they are now', () => {
  assert.equal(numbers.stamp, stampOf(lessons()), 'the lines changed: run `node tools/talk/train.ts`');
});

test('the stamp changes with a line, with its move, and with what a move follows', () => {
  const given = { lines: [{ text: 'hi', move: 'hello.hi' }], told: new Map([['hello.hi', { when: 'Greets.' }]]) };
  const stamp = stampOf(given);
  assert.equal(stampOf(structuredClone(given)), stamp);
  assert.notEqual(stampOf({ ...given, lines: [{ text: 'hey', move: 'hello.hi' }] }), stamp);
  assert.notEqual(stampOf({ ...given, lines: [{ text: 'hi', move: 'bye.hi' }] }), stamp);
  assert.notEqual(stampOf({ ...given, told: new Map([['hello.hi', { when: 'Greets.', after: ['bye'] }]]) }), stamp);
});

test('the sums done four at a time are the sums', () => {
  const [width, count] = [32, 5];
  const sums = sumsFor(2000);
  const roll = dice(3);
  const rooms = Array.from({ length: 4 }, () => sums.room(width * count));
  for (const { numbers } of rooms) for (let i = 0; i < numbers.length; i++) numbers[i] = roll() - 0.5;
  const [now, slope, mean, square] = rooms as [
    (typeof rooms)[0],
    (typeof rooms)[0],
    (typeof rooms)[0],
    (typeof rooms)[0],
  ];
  square.numbers.forEach((each, i) => (square.numbers[i] = Math.abs(each)));
  const was = rooms.map(({ numbers }) => Float64Array.from(numbers));
  const close = (a: ArrayLike<number>, b: ArrayLike<number>) =>
    Array.from(a, (each, i) => assert.ok(Math.abs(each - b[i]!) < 1e-5, `${each} is not ${b[i]}`));

  const scores = sums.room(4 * count);
  sums.score(scores.at, mean.at, now.at, width, count, 4 * count);
  close(
    scores.numbers,
    Array.from({ length: 4 * count }, (_each, i) => {
      let sum = 0;
      for (let k = 0; k < width; k++)
        sum += was[2]![Math.floor(i / count) * width + k]! * was[0]![(i % count) * width + k]!;
      return sum;
    }),
  );

  sums.step(now.at, slope.at, mean.at, square.at, width * count, 0.01);
  const moved = was[2]!.map((each, i) => 0.9 * each + 0.1 * was[1]![i]!);
  const sized = was[3]!.map((each, i) => 0.999 * Math.abs(each) + 0.001 * was[1]![i]! ** 2);
  close(mean.numbers, moved);
  close(square.numbers, sized);
  close(
    now.numbers,
    was[0]!.map((each, i) => each - (0.01 * moved[i]!) / Math.sqrt(sized[i]!)),
  );
  close(slope.numbers, new Float64Array(width * count));

  const summed = sums.room(width);
  sums.addFour(summed.at, mean.at, width, 1, -2, 3, 0.5);
  close(
    summed.numbers,
    Array.from(summed.numbers, (_each, k) =>
      [1, -2, 3, 0.5].reduce((sum, much, row) => sum + much * moved[row * width + k]!, 0),
    ),
  );

  sums.add(slope.at, mean.at, width, 2);
  close(
    slope.numbers.subarray(0, width),
    moved.subarray(0, width).map((each) => 2 * each),
  );
});

test('a line is cleaned for training as it is when it is heard', () => {
  const [{ lines }, roll] = [lessons(), dice(3)];
  for (const { text } of lines.filter((_each, i) => i % 40 === 0))
    for (const line of [text, roughen(text, roll)]) assert.equal(cleaned(line), hear(line).clean);
});

test('a line is roughened the way people type, and the same way each time', () => {
  const line = 'she has not touched her breakfast since this morning';
  const rough = (seed: number) => roughen(line, dice(seed), 0.1, 0.3);
  const ways = Array.from({ length: 50 }, (_each, seed) => rough(seed));
  assert.deepEqual(
    ways,
    Array.from({ length: 50 }, (_each, seed) => rough(seed)),
  );
  assert.ok(new Set(ways).size > 40);
  for (const way of ways) assert.ok(way.length > line.length / 3 && way.length < line.length + 10, way);
  assert.equal(roughen('ok', dice(1), 1, 0), 'ok');
});

test('it learns which move a line is, the same each time, and keeps it in a small form that reads alike', () => {
  const subjects = 'cat dog hamster tortoise parrot rabbit goldfish ferret lizard pony'.split(' ');
  const jobs = 'boss shift office meeting manager customer overtime deadline rota client'.split(' ');
  const lines = [
    ...subjects
      .flatMap((each) => [`my ${each} is ill`, `the ${each} will not eat`])
      .map((text) => ({ text, move: 'a.pet' })),
    ...jobs.flatMap((each) => [`my ${each} is awful`, `i hate this ${each}`]).map((text) => ({ text, move: 'b.work' })),
    ...subjects
      .flatMap((each) => [`what is a ${each}`, `how big is a ${each} ?`])
      .map((text) => ({ text, move: 'c.ask' })),
  ];
  const { learn, held } = parted(lines, 5, 0.2);
  assert.equal(learn.length + held.length, lines.length);
  const given = { lines, told: new Map() };
  const meanings = meaningsOf(common);
  // Said often enough to take as many steps as it does for the whole library.
  const often = Array.from({ length: 12 }, () => learn).flat();
  const reader = train(often, given, meanings);
  const small = unpack(pack(reader, ''), common);
  assert.deepEqual(train(often, given, meanings).out, reader.out);
  for (const { text, move } of held) {
    const [full, kept] = [reader, small].map((each) => likely(each, tokens(text)));
    assert.equal(reader.moves[full!.indexOf(Math.max(...full!))], move, text);
    full!.forEach((each, i) => assert.ok(Math.abs(each - kept![i]!) < 0.1, text));
  }
});
