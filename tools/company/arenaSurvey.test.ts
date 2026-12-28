import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planExpedition } from '../../client/src/mission/operations/expeditionPlan.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { auditArena } from './arenaSurvey.ts';

test('every tier leaves room for a guardian and a ring of escorts with all gates shut', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const level = (seed - 1) % 5;
    const plan = planExpedition(seed, level, provinces[(seed + level) % provinces.length]);
    const result = auditArena(plan);
    assert.ok(result.guardian > 0 && result.guardian <= 12);
    assert.ok(result.escorts >= 8 && result.escorts <= 19);
    assert.equal(result.rooms, plan.rooms.length - 1);
    assert.equal(result.blocked, 0);
    assert.ok(result.approaches >= result.rooms);
    const bad = auditArena({ ...plan, box: { ...plan.box, x: plan.box.x + 9000 } });
    assert.equal(bad.guardian, 0);
    assert.equal(bad.escorts, 0);
  }
});
