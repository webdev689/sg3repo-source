import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planExpedition } from './expeditionPlan.ts';
import { screenId, structure } from './expeditionGround.ts';
import { ravagerTrace } from './shiftBreach.ts';
import type { G } from '../render/g.ts';

test('the new blast bank is a single removable part with open central lanes on every site', () => {
  for (let seed = 109; seed <= 163; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const room = plan.rooms.find((r) => r.role === 'box')!;
    const index = room.cover.findIndex((c) => c.kind === 'bank');
    const bank = room.cover[index]!;
    assert.ok(bank && bank.h > 4);
    assert.ok(Math.max(bank.w, bank.d) >= 7);
    assert.ok(Math.abs(bank.x - room.x) - bank.w / 2 >= 4);
    assert.ok(Math.abs(bank.z - room.z) - bank.d / 2 >= 4);
    const panels = structure(plan).filter((part) => part.id === screenId(room.id, index));
    assert.equal(panels.length, 1);
    const panel = panels[0]!;
    assert.equal(panel.kind, 'bay');
    assert.deepEqual([panel.w, panel.d, panel.h], [bank.w, bank.d, bank.h]);
  }
});

test('a trace follows an old step and expires independently of a breach', () => {
  const frame = (age: number, steady: boolean) => {
    const out: unknown[][] = [];
    const draw = (...values: unknown[]) => {
      out.push(values);
    };
    const g = { cam: { x: 0, z: 0 }, rod: draw, glow: draw } as unknown as G;
    ravagerTrace(g, { x: 1, z: 1, toX: 3, toZ: 1, age }, steady);
    return out;
  };
  assert.notDeepEqual(frame(0.21, false), frame(0.36, false));
  assert.deepEqual(frame(0.2, true), frame(1.54, true));
  assert.deepEqual(frame(2.4, false), []);
});
