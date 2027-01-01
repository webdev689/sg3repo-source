import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginsInstruction, readDrill, scenario } from './commandGrammar.ts';

test('an enemy in trouble, shields that are down and a call for help now are no rule for the crew', () => {
  for (const line of [
    'when they are pinned down, flank them',
    'if the enemy is surrounded, attack',
    'when the shields are down, push',
    "i'm down at the gate, revive me",
  ])
    assert.equal(beginsInstruction(line), false, line);
  assert.equal(readDrill('when they are pinned down, flank them', {}).gap, 'unclear');
  assert.equal(scenario('what if the enemy is surrounded?'), undefined);
});
test('the crew’s own trouble still opens a lesson, whoever caused it', () => {
  for (const [line, when] of [
    ['when the enemy pins us down, lay down fire', 'pinned'],
    ["when they're down, revive them", 'down'],
    ['when we are pinned, flank them', 'pinned'],
    ["if i'm down, the nearest pilot revives me", 'down'],
    ['on evac, regroup', 'extract'],
  ] as const) {
    assert.ok(beginsInstruction(line), line);
    assert.equal(readDrill(line, {}).draft.when, when, line);
  }
});
