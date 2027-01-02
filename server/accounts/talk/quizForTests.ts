// Questions put to the commander for the tests of the quiz: a talk of some lines, each answered in turn.
import assert from 'node:assert/strict';
import { faults } from '../../../tools/talk/check.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { hear } from './hear.ts';
import { quiz } from './quiz.ts';
import { momentAs, said } from './talkForTests.ts';
import type { HeardTurn, Offer } from './types.ts';

/** What the quiz offers to the last of these lines, with the lines before it answered. */
export function quizzed(lines: readonly string[]): readonly Offer[] {
  const past: HeardTurn[] = [];
  let offers: readonly Offer[] = [];
  for (const line of lines) {
    offers = quiz(momentAs(hear(line), [], past));
    past.push(said('you', line));
    if (offers[0]) past.push(said('me', offers[0].say, offers[0].mark));
  }
  return offers;
}

/** In the commander's voice, and past the chat's filter. */
export function assertSaid(say: string, line = say): void {
  assert.deepEqual(faults(say), [], `${line}: ${say}`);
  assert.equal(refusalForLine(foldedLine(say)), null, say);
}

/** Each line, or talk with its lines set apart by " // ", and how the answer to the last of them begins. */
export function right(rows: readonly (readonly [talk: string, answer: string])[], move?: string): void {
  for (const [talk, answer] of rows) {
    const offers = quizzed(talk.split(' // '));
    const say = offers[0]?.say ?? 'nothing';
    assert.ok(say.startsWith(answer), `${talk}: "${say}" and not "${answer}"`);
    if (move) assert.equal(offers[0]?.mark.move, move, talk);
    for (const offer of offers) assertSaid(offer.say, talk);
  }
}

/** Lines the quiz must leave to somebody else. */
export function left(lines: readonly string[]): void {
  for (const line of lines) assert.equal(quizzed(line.split(' // '))[0]?.say, undefined, line);
}
