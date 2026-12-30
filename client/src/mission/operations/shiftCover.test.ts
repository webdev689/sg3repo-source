import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expeditionGround, screenId, structure } from './expeditionGround.ts';
import { planExpedition } from './expeditionPlan.ts';
import { firsts } from './provinces.ts';
import { MissionField } from './missionField.ts';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { FieldG } from '../render/g.ts';

test('loose furnishings break throughout the site. A room correction restores them', () => {
  for (let seed = 1; seed <= 54; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const expected = plan.rooms.flatMap((room) =>
      room.cover.flatMap((c, i) =>
        c.pier || !['bank', 'crate', 'rack', 'bed', 'table', 'tank', 'pipe'].includes(c.kind)
          ? []
          : [screenId(room.id, i)],
      ),
    );
    const box = plan.rooms.find((r) => r.role === 'box')!;
    assert.ok(expected.filter((id) => id.startsWith('shift-cover-' + box.id + '-')).length >= 2);
    assert.ok(expected.some((id) => !id.startsWith('shift-cover-' + box.id + '-')));
    assert.ok(plan.rooms.every((r) => r.cover.length <= 32));
    assert.deepEqual(
      structure(plan)
        .filter((o) => o.kind === 'bay')
        .map((o) => o.id),
      expected,
    );
  }
  const ground = expeditionGround(firsts[0]!, 1, 2);
  const field = new MissionField({} as FieldG, ground);
  const id = ground.parts.findIndex((o) => o.kind === 'bay');
  assert.ok(id >= 0);
  const expedition: ExpeditionState = {
    t: 0,
    powered: true,
    recovered: true,
    opened: true,
    shortcut: false,
    charge: null,
    warning: null,
    exit: { x: 0, z: 0, phase: 'locked', clock: 0, span: 0, radius: 6 },
    finds: [],
    use: null,
    outcome: null,
  };
  const hit = { id, hp: 0, at: 0, dx: 1, dz: 0, scar: 0.35 };
  field.follow({ t: 1, craters: [], land: { parts: [hit], print: 1 }, expedition });
  assert.ok(!field.stands(id));
  assert.ok(field.stands(id - 1));
  field.follow({ t: 2, craters: [], land: { parts: [], print: 1 }, expedition });
  assert.ok(field.stands(id));
});
