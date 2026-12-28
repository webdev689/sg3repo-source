import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import { expeditionGround, structure } from './expeditionGround.ts';
import { planExpedition } from './expeditionPlan.ts';
import { FieldWear } from './fieldDamage.ts';
import { provinces } from './provinces.ts';
import { glassParts, windowFrame } from './shiftGlass.ts';
import { sill, head } from './shiftVistas.ts';

test('three replaceable panes fill an exposed bay and leave its pressure wall intact', () => {
  const faces = new Set<string>();
  for (let seed = 101; seed < 180; seed++) {
    const plan = planExpedition(seed, 1);
    const panes = glassParts(plan);
    if (seed < 109) {
      assert.deepEqual(panes, []);
      continue;
    }
    const hull = structure(plan);
    let index = 0;
    for (const r of plan.rooms) {
      const frame = windowFrame(r, plan);
      if (!frame) continue;
      faces.add(frame.side);
      for (const i of [-1, 0, 1]) {
        const part = panes[index++]!;
        assert.ok(part.glass && part.kind === 'bay');
        assert.ok(part.h > 4 && part.d <= 0.14);
        const c = Math.cos(part.yaw),
          s = Math.sin(part.yaw);
        const dx = part.x - frame.x,
          dz = part.z - frame.z;
        assert.ok(Math.abs(dx * c - dz * s - i * part.w) < 0.00001);
        assert.ok(Math.abs(dx * s + dz * c - part.d / 2) < 0.00001);
        assert.equal(part.w * 3, 2 * frame.half);
        assert.ok(Math.abs(part.y - part.h / 2 - frame.floor - sill) < 0.00001);
        assert.ok(Math.abs(part.y + part.h / 2 - frame.floor - head) < 0.00001);
        const x = part.x - 0.21 * s,
          z = part.z - 0.21 * c;
        assert.ok(hull.some((h) => h.kind === 'shell' && Math.abs(h.x - x) < h.w / 2 && Math.abs(h.z - z) < h.d / 2));
      }
    }
    assert.equal(index, panes.length);
  }
  assert.equal(faces.size, 4);
});

test('the field keeps an impact at its contact then leaves persistent fragments instead of wall rubble', () => {
  const ground = expeditionGround(provinces[0], 111, 1);
  const wear = new FieldWear(ground.region, ground.parts);
  const id = ground.parts.findIndex((c) => c.glass);
  assert.ok(id >= 0);
  const part = ground.parts[id]!;
  const x = part.x + 0.49 * Math.cos(part.yaw);
  const y = part.y + 0.18;
  const z = part.z - 0.49 * Math.sin(part.yaw);
  const draw = (t: number, steady = false) => {
    const chips: Point[] = [],
      cracks: Point[] = [];
    const view: Pick<G, 'cam' | 'cache' | 'tri' | 'rod'> = {
      cam: { x, y, z, pitch: 0, yaw: 0 },
      cache(_, emit) {
        emit();
      },
      tri(a, b, c) {
        chips.push(a, b, c);
      },
      rod(a, b) {
        cracks.push(a, b);
      },
    };
    wear.draw(view as G, 'glass', t, steady, () => 'visible');
    return { chips, cracks };
  };
  const damage = (hp: number, time: number) => {
    wear.take(
      {
        parts: [{ id, hp, scar: 2, dx: 0, dz: 1, at: time }],
        contact: { id, x, y, z },
        craters: [],
      },
      time,
    );
    assert.equal(wear.hp(part.id), hp);
  };
  assert.deepEqual(draw(0), { chips: [], cracks: [] });
  damage(3, 0.1);
  const strike = draw(0.12);
  assert.ok(strike.cracks.some(([u, h, v]) => Math.hypot(x - u, y - h, z - v) < 0.08));
  assert.deepEqual(draw(7).cracks, strike.cracks);
  damage(1, 8);
  assert.ok(draw(8.1).cracks.length > strike.cracks.length);
  damage(0, 9);
  const burst = draw(9.05);
  assert.deepEqual(burst.cracks, []);
  assert.ok(burst.chips.length > strike.chips.length);
  assert.notDeepEqual(burst.chips, draw(9.4).chips);
  assert.deepEqual(draw(9.1, true), draw(16));
  assert.deepEqual(draw(16), draw(66));
  assert.ok(!wear.stands(part));
  wear.reset();
  assert.ok(wear.stands(part));
  assert.deepEqual(draw(0), { chips: [], cracks: [] });
});
