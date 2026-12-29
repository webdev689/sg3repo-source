import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pauseObjective } from './introObjective.ts';
import { pausedCard } from './menuPauseText.ts';
import { freshPrefs } from './menuText.ts';
import { pausedAt } from './pausedForTests.ts';

test('the fallback objective covers the flyover and repairs, then yields to the live yard order', () => {
  assert.match(pauseObjective(pausedAt('strafe'))[1], /until Fletcher clears the yard/);
  assert.match(pauseObjective(pausedAt('repair'))[1], /Repair the Panther/);
  const transmat = { order: 'Board the Panther', action: 'Take the gun on its roof.', hint: '' };
  assert.deepEqual(pauseObjective(pausedAt('repair', { transmat })), [transmat.order, transmat.action]);
});

test('the chase and Meerkat fight show only the gunner’s controls', () => {
  for (const step of ['chase', 'tank']) {
    for (const touch of [false, true]) {
      const card = pausedCard(pausedAt(step, { touch }), freshPrefs(false));
      const keys = card.match(/<table id="controls".*?<\/table>/s)?.[0];
      assert.ok(keys);
      assert.match(keys, /Panther turret.*Right stick.*Hold RT.*Hold LT.*D-pad right.*Pause \/ Resume/);
      assert.match(keys, touch ? /Drag.*Hold Fire.*Hold Aim.*View/ : /Mouse.*left click or J.*right click or K/);
      assert.doesNotMatch(keys, /Codex|Jump \/ Climb|Throw grenade|Call orbital|Boost pack|Medpatch/);
    }
  }
  const onFoot = pausedCard(pausedAt('repair'), freshPrefs(false));
  assert.match(onFoot, /Jump \/ Climb.*Codex.*Throw grenade/);
  assert.doesNotMatch(onFoot, /Panther turret/);
});
