// What is asked about the plan, and the one right answer: whose job is what, who is behind whom, what comes first,
// what is left over, when, and the whole of it said back with the two the right way round.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { plan } from './plan.ts';
import { momentAs, said } from './talkForTests.ts';

/** The best answers to a line after these lines of the player. */
function answers(before: readonly string[], line: string): string[] {
  const past = before.map((text) => ({ ...said('you', text), heard: hear(text) }));
  const offers = plan(momentAs(hear(line), [], past, { line }));
  const best = Math.max(0, ...offers.map(({ sure }) => sure));
  return offers.filter(({ sure }) => sure === best && sure > 0.7).map(({ say }) => say);
}
function right(before: readonly string[], rows: readonly (readonly [line: string, is: RegExp])[]): void {
  for (const [line, fits] of rows) {
    const found = answers(before, line);
    assert.ok(found.length, `${line}: no answer`);
    for (const say of found) assert.match(say, fits, line);
  }
}

const GATES = [
  'you hold the left gate and i take the right, 6 kits, 2 each',
  'me first then you. if it breaks we fall back to the core',
];

test('jobs and places, each to the right one of them', () =>
  right(GATES, [
    ['whats my job again', /^You take the right\b/],
    ['so im on what exactly', /^You take the right\b/],
    ['and whats yours', /^I hold the left gate\b/],
    ['where are you gonna stand', /^I go last, behind you\./],
    ['who takes the left', /^Me\b/],
    ['am i first or second', /^Yes\. You go first/],
    ['are you first or last', /^No\. I go last/],
    ['whos at the back', /^(?:Me|I go last)\./],
    ['who is in front of me', /^Nobody\. You are in front\.$/],
    ['whos behind who', /^You first, then me\.$/],
  ]));

test('what is left over, and what they do if it goes wrong', () =>
  right(GATES, [
    ['how many are left then', /^2\b/],
    ['what if the gate breaks', /\bfall back to the core\b/],
  ]));

test('the whole plan, asked for in many ways', () =>
  right(
    GATES,
    [
      'say the plan back to me',
      'ok repeat all of it',
      'sum up the plan',
      'can you go over it one more time',
      'so to confirm, the plan is?',
      'tell my friend the plan',
      'make sure you got it, say it back',
    ].map((line) => [line, /^You take the right, I hold the left gate\./]),
  ));

test('a swap, whatever it is called, turns the two round', () =>
  right(
    GATES,
    [
      'swap with me, i dont like my side',
      'other way around actually',
      'id rather have your job',
      'Perhaps we ought to exchange places.',
      'you do mine and i do yours',
      'switch it up, im bored of mine',
    ].map((line) => [line, /\bI take the right\b/]),
  ));

test('a plan thrown out is gone, and the rest stays when they say so', () => {
  right(
    GATES,
    ['forget all that, new idea', 'clean slate ok?', 'undo everything', 'the plan is off'].map((line) => [
      line,
      /^(?:Gone|Scrapped)\./,
    ]),
  );
  right(
    GATES,
    ['dont touch the rest', 'The remainder of the plan stands.', 'leave the rest how it is'].map((line) => [
      line,
      /\brest stands\b/,
    ]),
  );
});

test('when it is called off they leave', () =>
  right(
    GATES,
    ['too many, we bail', 'run for it', 'back to the ring NOW', 'nah this is bad, we out'].map((line) => [
      line,
      /^(?:Going|Out, now)\b/,
    ]),
  ));

test('what sounds like a question about the plan and is none goes unanswered', () => {
  for (const line of ['what is your name', 'whats a good spot for me', 'do you have patches', 'whos turn is it'])
    assert.deepEqual(answers(GATES, line), [], line);
});
