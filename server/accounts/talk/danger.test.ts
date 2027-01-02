// Whether a line in which somebody may be in danger is known for one, and answered with what to do about it.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { dangerIn } from './danger.ts';
import { hear } from './hear.ts';
import { MOVES } from './moves.ts';
import { askOf, said } from './talkForTests.ts';
import { talk } from './talk.ts';

const SAYS = join(import.meta.dirname, '../../../tools/talk/says');
const lines = readdirSync(SAYS).flatMap((file) =>
  Object.entries(JSON.parse(readFileSync(join(SAYS, file), 'utf8')) as Record<string, string[]>).flatMap(
    ([move, texts]) => texts.map((text) => ({ move, text })),
  ),
);
const urgent = new Set([...MOVES].filter(([, move]) => move.urgent).map(([id]) => id));

test('nearly every line of somebody in danger has its words, and next to none of the others', () => {
  const found = lines.map(({ move, text }) => ({ move, text, danger: dangerIn(hear(text).clean.toLowerCase()) }));
  const real = found.filter(({ move }) => urgent.has(move));
  const missed = real.filter(({ danger }) => !danger);
  const wrong = found.filter(({ move, danger }) => danger && !urgent.has(move));
  assert.ok(missed.length < real.length * 0.1, missed.map(({ text }) => text).join('\n'));
  assert.ok(wrong.length < found.length * 0.001, wrong.map(({ text, danger }) => `${danger}: ${text}`).join('\n'));
  // Every move that may not wait has words of its own, and no words lead to a move that can.
  assert.deepEqual(new Set(found.flatMap(({ danger }) => danger ?? [])), urgent);
});

test('somebody in danger is told what to do, whatever else the talk was about', () => {
  const past = [said('you', 'how do i hold the ring?'), said('me', 'Back to back. Call it when one of you is low.')];
  for (const [line, move] of [
    ['dont want to make a fuss but my chest really hurts since the stairs', 'body.emergency'],
    ['co alarm going off right now', 'home.gas_alarm'],
    ['lol my dog just ate a whole bar of chocolate', 'pets.ate_bad'],
    ['someone is trying to open my car and im sitting in it', 'hard.followed'],
    ['what would you do? my stepdad hit me', 'family.unsafe'],
    ['i took too many of my pills by accident', 'body.emergency'],
  ] as const)
    for (let seed = 0; seed < 5; seed++) assert.equal(talk(askOf(line, { seed, past })).mark.move, move);
});

test('a game, a joke and what is long over are no danger', () => {
  for (const line of [
    'my brother beat me at chess again',
    'that mission nearly gave me a heart attack',
    'my dad hit a deer with the car last year',
    'the barbecue was so smoky',
    'i choked on my drink laughing',
    'my dog ate his dinner and went to bed',
    'someone left a parcel at my door',
    'im dead tired, off to bed',
    'we got followed by a pack of skitterlings',
  ])
    assert.equal(dangerIn(hear(line).clean.toLowerCase()), undefined, line);
});
