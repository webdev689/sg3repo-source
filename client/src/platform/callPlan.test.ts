import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recruitCalls } from '../../../shared/crew/recruitIdentity.ts';
import { callPlan, slides, tract } from './callPlan.ts';

test('each recruit handle has a distinct, voiced radio reading, including the numbered fallback', () => {
  const readings = new Set<string>();
  for (const call of recruitCalls) {
    const plan = callPlan(call, 1.2);
    const code = plan.units.map((unit) => unit.id).join('');
    assert.ok(!readings.has(code), call);
    readings.add(code);
    assert.ok(
      plan.units.some((unit) => unit.stress > 0),
      call,
    );
    assert.ok(
      plan.units.every(({ id }) => Object.hasOwn(tract, id) || Object.hasOwn(slides, id)),
      call,
    );
    assert.ok(plan.duration > 0 && plan.duration <= 1.2, call);
    assert.ok(callPlan(call + '-2', 1.2).units.length > plan.units.length, call);
  }
});
