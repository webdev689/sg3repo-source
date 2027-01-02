// The commander plans with the player: every talk in `planTalks*.ts` must leave the two with the plan it tells, and
// every way to answer a line must be right, keep the laws on dialogue and pass the chat's filter.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faults } from '../../../tools/talk/check.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { run, talksIn } from './planForTests.ts';
import { TALKS } from './planTalks.ts';
import { LAST_TALKS } from './planTalksLast.ts';
import { MORE_TALKS } from './planTalksMore.ts';

const talks = [TALKS, MORE_TALKS, LAST_TALKS].flatMap(talksIn);

test('there are enough talks to learn from', () => assert.ok(talks.length >= 80, `${talks.length} talks`));

for (const talk of talks)
  test(`talk: ${talk.name}`, () => {
    for (const { row, wrong } of run(talk)) assert.deepEqual(wrong, [], row.say);
  });

test('whoever the commander is, what they say keeps the laws', () => {
  for (const talk of talks)
    for (const nerve of [10, 50, 90])
      for (const { row, says } of run({ ...talk, nerve }, nerve))
        for (const say of says) {
          assert.deepEqual(faults(say), [], `${talk.name}, ${row.say}: ${say}`);
          assert.equal(refusalForLine(foldedLine(say)), null, say);
        }
});

const first = (line: string, nerve: number) => {
  const [talk] = talksIn(`@ one ${nerve}\n- ${line}`);
  return run(talk!)[0]!.says.join(' ');
};

test('a careful commander takes the safe side and a bold one the other, each with a reason', () => {
  const choices: readonly (readonly [string, RegExp, RegExp])[] = [
    ['would you go brutal or stay on hard?', /^Hard\. .{20}/, /^Brutal\. .{20}/],
    ['should we do hard or normal tonight', /^Normal\. .{20}/, /^Hard\. .{20}/],
    ['the camp: do we go in loud or sneak past the nests', /[Ss]neak/, /[Ll]oud/],
    ['got the recorder. do we get out or go deeper', /^Get out\. .{20}/, /[Dd]eeper\. .{20}/],
  ];
  for (const [line, careful, bold] of choices) {
    assert.match(first(line, 10), careful);
    assert.match(first(line, 90), bold);
  }
});
