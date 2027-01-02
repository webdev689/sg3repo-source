// The guessing games: the commander's number never moves, every clue is true of it, and the reveal is the same number.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { left, quizzed, right } from './quizForTests.ts';
import { quiz } from './quiz.ts';
import { commander, momentAs, NOW, said } from './talkForTests.ts';
import { numbersIn, plainly } from './quizWords.ts';
import type { HeardTurn } from './types.ts';

/** A talk with a commander of this name, its lines answered in turn. */
function game(id: string, lines: readonly string[]): readonly string[] {
  const past: HeardTurn[] = [];
  return lines.map((line, turn) => {
    const seed = turn * 7919 + 3;
    const [offer] = quiz(momentAs(hear(line), [], past, { seed, self: { ...commander, id } }));
    past.push({ ...said('you', line), at: NOW - 600_000 + turn * 1000 });
    if (offer) past.push({ ...said('me', offer.say, offer.mark), at: NOW - 600_000 + turn * 1000 });
    return offer?.say ?? '';
  });
}
const numberOf = (say: string) => numbersIn(plainly(say.replace(/\bone\b/gi, '1')))[0]!;

test('over many games the clues and the guesses are true of the number that is told at the end', () => {
  const seen = new Set<number>();
  for (let turn = 0; turn < 60; turn++) {
    const ask = ['think of a number 1 to 20', 'is it bigger than 10', 'is it even', 'is it over 15', 'i give up'];
    const [, bigger, even, over, told] = game(`p${turn}`, ask) as [string, string, string, string, string];
    const secret = numberOf(told);
    seen.add(secret);
    assert.ok(secret >= 1 && secret <= 20, told);
    assert.equal(/^(?:No|Not)\b/.test(bigger), secret <= 10, `${secret}: ${bigger}`);
    assert.equal(/^(?:No|Not)\b/.test(even), secret % 2 === 1, `${secret}: ${even}`);
    assert.equal(/^(?:No|Not)\b/.test(over), secret <= 15, `${secret}: ${over}`);
  }
  assert.ok(seen.size > 10, 'the numbers differ from one commander to the next');
});

test('the number is found by asking, and stays what it was afterwards', () => {
  const lines = ['pick a number 1 to 5', '1', '2', '3', '4', '5'];
  const hit = game('p7', lines).findIndex((say, turn) => turn > 0 && !/^(?:No|Not)\b/.test(say));
  assert.ok(hit > 0);
  const [told] = game('p7', [...lines.slice(0, hit + 1), 'did you really pick one']).slice(-1);
  assert.equal(numberOf(told!), hit, told);
});

test('the number is doubled when they ask for that', () => {
  const [, told, twice] = game('p7', ['pick a number between 1 and 10', 'i give up', 'now double it']);
  assert.equal(numberOf(twice!), numberOf(told!) * 2);
});

test('their number is hunted down by halves', () => {
  for (const secret of [1, 37, 62, 100]) {
    const lines = ['guess my number, its between 1 and 100'];
    for (let turn = 0; turn < 9; turn++) {
      const guess = numberOf(game('p7', lines).at(-1)!);
      if (guess === secret) break;
      lines.push(guess < secret ? 'higher' : 'lower');
    }
    assert.equal(numberOf(game('p7', lines).at(-1)!), secret);
  }
});

test('clues that cannot all be true are called out', () =>
  right([['im thinking of a number between 1 and 3 // higher // no', 'Nothing fits']]));

test('dice land inside their sides', () => {
  for (let turn = 0; turn < 40; turn++) {
    const [roll] = game(`p${turn}`, ['roll a d20']);
    assert.ok(numberOf(roll!) >= 1 && numberOf(roll!) <= 20, roll);
  }
});

test('with no game going a number is only a number', () => {
  left(['12', 'higher', 'give me a clue', 'i give up', 'pick me for the next one']);
  assert.equal(quizzed(['7'])[0], undefined);
});
