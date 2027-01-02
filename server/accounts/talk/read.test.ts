import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { hear } from './hear.ts';
import { features, halves, meaning, read, tokens, unpack, DEEP, POOLS, ROWS } from './read.ts';
import common from './meanings.json' with { type: 'json' };
import numbers from './reader.json' with { type: 'json' };

const SAYS = join(import.meta.dirname, '../../../tools/talk/says');
const lines = readdirSync(SAYS).flatMap((name) =>
  Object.entries(JSON.parse(readFileSync(join(SAYS, name), 'utf8')) as Record<string, string[]>).flatMap(
    ([move, texts]) => texts.map((text) => ({ move, text })),
  ),
);
/** One line in so many, spread over every domain. */
const some = lines.filter((_line, i) => i % 23 === 0);

test('a line is its words and numbers, and where it asks, without its other marks', () => {
  assert.deepEqual(
    tokens("She hasn't touched her food since 7:30!"),
    'she has not touched her food since 7 30 !'.split(' '),
  );
  assert.deepEqual(tokens('soooo u up??'), 'soo you up ? ?'.split(' '));
  assert.deepEqual(tokens('café... naïve'), ['cafe', 'naive']);
  assert.deepEqual(tokens(' :) '), []);
});

test('the same words give the same rows, and each group of them counts the same', () => {
  const { rows, counts } = features(tokens('my cat is ill'));
  assert.deepEqual(features(tokens('My cat is ill.')).rows, rows);
  assert.ok(rows.every((row) => Number.isInteger(row) && row >= 0 && row < ROWS));
  assert.equal(rows.length, counts.length);
  const words = counts.slice(0, 4).reduce((sum, count) => sum + count * count, 0);
  assert.ok(Math.abs(words - 1) < 1e-9);
});

test('halves of bytes come back with their signs', () => {
  assert.deepEqual([...halves(Buffer.from([0x21, 0x9f, 0x70]).toString('base64'))], [1, 2, -1, -7, 0, 7]);
});

test('a word nobody wrote in the library stands near what it means', () => {
  const { meanings } = unpack(numbers, common);
  const near = (one: string, other: string) => {
    const [x, y] = [one, other].map((word) => meaning([word], meanings));
    const dot = (a: Float64Array, b: Float64Array) => a.reduce((sum, each, i) => sum + each * b[i]!, 0);
    return dot(x!, y!) / Math.sqrt(dot(x!, x!) * dot(y!, y!));
  };
  assert.ok(near('hamster', 'rabbit') > near('hamster', 'tuesday') + 0.2);
  assert.ok(near('sister', 'brother') > near('sister', 'sofa') + 0.2);
  assert.ok(near('pizza', 'sandwich') > near('pizza', 'boss') + 0.2);
  assert.deepEqual(meaning(['qqzzx'], meanings), new Float64Array(POOLS * DEEP));
});

test('it gives the eight likeliest moves, the likeliest first, with chances that are no more than one in all', () => {
  for (const line of ['hello there', 'she has not touched her food', '', '?', 'qqzzx blorp', 'ok '.repeat(60), '👍'])
    for (const before of [{}, { mine: 'hello.hi', yours: 'no.such_move' }]) {
      const reads = read(line, before);
      assert.equal(reads.length, 8);
      assert.ok(
        reads.every(({ move, sure }, i) => /^\w+\.\w+$/.test(move) && sure >= 0 && sure <= (reads[i - 1]?.sure ?? 1)),
      );
      assert.ok(reads.reduce((sum, { sure }) => sum + sure, 0) < 1 + 1e-9);
      assert.deepEqual(read(line, before), reads);
    }
});

test('it knows most of the lines it learned from, though it is kept from learning them by heart', () => {
  const among = (most: number) =>
    some.filter(({ move, text }) =>
      read(hear(text).clean)
        .slice(0, most)
        .some((each) => each.move === move),
    ).length / some.length;
  assert.ok(among(1) > 0.55, `right at once: ${among(1)}`);
  assert.ok(among(3) > 0.75, `among the first three: ${among(3)}`);
});

test('what was said before tells apart lines that mean nothing alone', () => {
  const moved = some.filter(({ text, move }) => {
    const sure = (before: object) => read(text, before).find((each) => each.move === move)?.sure ?? 0;
    return sure({ mine: move, yours: move }) !== sure({});
  });
  assert.ok(moved.length > some.length / 2);
});

test('it is quick to load and to read', () => {
  const start = performance.now();
  for (const { text } of some) read(text);
  // A tenth of this on a quiet machine: the room is for a busy one.
  assert.ok((performance.now() - start) / some.length < 5);
});
