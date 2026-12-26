import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standsAt, type Stage } from '../operations/breakable.ts';
import { fieldParts, type FieldPart } from '../operations/fieldDamage.ts';
import { provinces } from '../operations/provinces.ts';
import { generateRegion } from '../operations/regions.ts';
import { searchPoint } from '../operations/searchPlaces.ts';
import { gold, ice } from './draw.ts';
import { fieldPlan, fieldView } from './fieldPlan.ts';
import { setFrame, type Frame, type Field } from './frame.ts';
import { landingAt, onMap } from './landing.ts';
import { REF_SCREEN } from './screen.ts';

const region = generateRegion(provinces[5], 7242, 'Fallen city');
const parts = fieldParts(region);

function place(solids: FieldPart[] = parts) {
  let stage: Stage = 0;
  const field: Field = {
    solids,
    height: region.height,
    stands(i) {
      const built = solids[i]!.built;
      return !built || standsAt(built.stages, stage);
    },
    draw() {},
  };
  return { field, damage: (to: Stage) => (stage = to) };
}

function at(p: FieldPart, field: Field, lift = 0) {
  return landingAt(field, searchPoint(p.x, p.z, p.yaw), p.storageY! + lift);
}

test('the wrist locates each surviving search point on its real deck after a breach and a correction', () => {
  const { field, damage } = place();
  for (const stage of [0, 1, 0] as const) {
    damage(stage);
    const count = new Map<string, number>();
    const fixtures = parts.filter((p, i) => p.storage && field.stands(i));
    assert.ok(fixtures.length > 500);
    for (const p of fixtures) count.set(p.building!, (count.get(p.building!) ?? 0) + 1);
    for (const p of fixtures) {
      const expected = {
        building: p.building,
        floor: p.storey! + 1,
        count: count.get(p.building!),
        height: p.storageY,
        stairs: false,
      };
      assert.deepEqual(at(p, field), expected, p.id);
      // A jump towards the ceiling does not move the map to the deck above.
      assert.deepEqual(at(p, field, 1.72), expected, p.id);
    }
  }
  const cottage = parts.find((p) => p.building?.startsWith('village-') && p.storey === 1 && p.built)!;
  const ground = parts.find((p) => p.building === cottage.building && p.storey === 0)!;
  assert.equal(at(cottage, field)?.count, 2);
  damage(1);
  assert.equal(at(ground, field)?.count, 1);
  assert.equal(at(cottage, field), undefined);
  damage(2);
  assert.equal(at(ground, field), undefined);
  damage(0);
  assert.equal(at(cottage, field)?.count, 2);
});

test('a turned staircase follows its slope and connects only the decks it serves', () => {
  const { field } = place();
  let tested = 0;
  for (const [id, p] of parts.entries()) {
    if (!p.stair || !field.stands(id) || Math.abs(Math.sin(p.yaw)) < 0.1) continue;
    tested++;
    const route = (t: number) => {
      const along = (t - 0.5) * p.d * p.stair!;
      const spot = { x: p.x + along * Math.sin(p.yaw), z: p.z + along * Math.cos(p.yaw) };
      return landingAt(field, spot, p.y + (t - 0.5) * p.h);
    };
    const lower = route(0.15)!,
      upper = route(0.85)!;
    assert.ok(lower?.stairs && upper?.stairs, p.id);
    assert.equal(lower.building, p.building);
    assert.equal(upper.floor, lower.floor + 1);
    assert.ok(Math.abs(upper.height - lower.height - p.h) < 0.001);
    assert.ok(onMap(field, p, lower) && onMap(field, p, upper));
    assert.ok(!onMap(field, p, { ...upper, height: upper.height + p.h }));
  }
  assert.ok(tested > 20);
});

test('selecting an upper room leaves the adjacent building on its own street level', () => {
  const { field } = place();
  const high = parts.find((p, i) => p.storey === 9 && field.stands(i))!;
  const active = at(high, field)!;
  const distance = (p: FieldPart) => Math.hypot(p.x - high.x, p.z - high.z);
  const other = parts
    .filter((p, i) => p.building !== high.building && p.storey === 9 && field.stands(i))
    .sort((a, b) => distance(a) - distance(b))[0]!;
  assert.ok(distance(other) < 48);
  const ground = (p: FieldPart) => parts.find((q) => q.building === p.building && q.storey === 0)!;
  assert.ok(onMap(field, high, active));
  assert.ok(!onMap(field, ground(high), active));
  assert.ok(onMap(field, ground(other), active));
  assert.ok(!onMap(field, other, active));
  const roof = parts
    .filter((p, i) => p.ceiling && p.building === high.building && field.stands(i))
    .sort((a, b) => b.y - a.y)[0]!;
  assert.ok(!onMap(field, roof, active));
  assert.equal(landingAt(field, roof, roof.y + roof.h / 2), undefined);
  // At this height the neighbouring building is still shown at ground level even when
  // the ground sample comes from a damaged street beneath the building.
  assert.ok(onMap({ ...field, height: () => other.storageY! }, ground(other), active));
});

test('the projected well marks the reachable end to ascend or descend, including after a collapse', () => {
  const tower = parts.find((p) => p.built && p.storey === 12 && Math.abs(Math.sin(p.yaw)) > 0.1)!;
  const solids = parts.filter((p) => p.building === tower.building);
  const { field, damage } = place(solids);
  const strokes: string[] = [];
  let from = 0,
    tip = 0;
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    strokeStyle: '',
    moveTo(_x: number, y: number) {
      from = y;
    },
    lineTo(x: number, y: number) {
      if (!x) tip = y;
    },
    stroke() {
      // In the lot's own frame ascent is towards negative z, starting at the front.
      assert.ok(this.strokeStyle === ice ? from > tip && tip > 0 : from < tip && tip < 0);
      strokes.push(this.strokeStyle);
    },
  };
  setFrame({ field, ctx, run: { craters: [] }, screen: REF_SCREEN } as unknown as Frame);
  const arrows = (level: number) => {
    strokes.length = 0;
    const p = solids.find((p, i) => p.storey === level - 1 && field.stands(i))!;
    fieldPlan(fieldView(p.x, p.z, true), at(p, field));
    return strokes.slice().sort();
  };
  const count = at(tower, field)!.count;
  assert.deepEqual(arrows(1), [ice]);
  assert.deepEqual(arrows(2), [ice, gold].sort());
  assert.deepEqual(arrows(count), [gold]);
  damage(1);
  assert.deepEqual(arrows(count - 2), [gold]);
});
