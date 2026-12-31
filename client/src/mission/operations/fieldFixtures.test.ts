import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from '../render/g.ts';
import { withFieldSeed } from '../field/kit.ts';
import { cityStock } from './cityCover.ts';
import { cityParts } from './cityParts.ts';
import { drawLot } from './cityLandmarks.ts';
import { planCity } from './cityPlan.ts';
import { colony } from './colony.ts';
import { sight } from './drawnForTests.ts';
import { barricade, FieldWear, partCode } from './fieldDamage.ts';
import { drawEquipment, equipRows } from './fieldFixtures.ts';
import { drawImpact } from './impactArt.ts';
import { capture } from './meshForTests.ts';
import { firsts } from './provinces.ts';
import type { Region } from './regions.ts';
import { insetKit, siteKit } from './siteKit.ts';

test('each firing step gains a separate case. Only that case disappears with its contact', () => {
  const row = barricade('wall', 17, () => 9, 61, 0.63);
  const parts = equipRows(row),
    kit = parts[4]!,
    seat = row[1]!;
  assert.deepEqual(parts.slice(0, 4), row);
  assert.deepEqual(equipRows(row, 4), row);
  assert.equal(parts.length, 5);
  assert.equal(kit.mount, seat.id);
  assert.equal(partCode(kit), 1);
  assert.ok(Math.abs(kit.y - kit.h / 2 - (seat.y + seat.h / 2)) < 1e-8);
  const mesh = (hp: number) => capture((g) => drawEquipment(g, kit, hp));
  const ray = (away: number): Point => [kit.x + away * Math.sin(kit.yaw), kit.y, kit.z + away * Math.cos(kit.yaw)];
  assert.ok(Math.abs(sight(mesh(4), ray(1), ray(-1)).far - (1 - kit.d / 2)) < 0.04);
  assert.notDeepEqual(mesh(1), mesh(4));
  assert.equal(mesh(0).length, 0);
  const region = { height: () => 9, radius: 128, bed: () => 9, province: firsts[0] } as unknown as Region;
  const wear = new FieldWear(region, parts);
  const paint = () =>
    capture((g) => {
      Object.assign(g, {
        cam: { x: 17, y: 11, z: 65 },
        cache: (key: string, render: () => void) => {
          if (key.startsWith('ops-cover')) render();
        },
      });
      wear.draw(g, 'field', 12, true, () => 'visible');
    });
  const intact = paint();
  assert.ok(sight(intact, ray(1), ray(-1)).far < 1);
  wear.take({ craters: [], parts: [{ id: 4, hp: 0, scar: 0.2, at: 1, dx: 1, dz: 0 }] }, 12);
  assert.ok(wear.stands(seat));
  assert.ok(!wear.stands(kit));
  assert.ok(sight(paint(), ray(1), ray(-1)).far > 2);
  wear.mend();
  assert.deepEqual(paint(), intact);
});

test('city railings, hoarding, market stalls and freight leave only the adjacent props on both detail levels', () => {
  const city = planCity(7242, 1.1);
  const parts = cityParts(city);
  const checked = new Set<string>();
  for (const b of city.blocks.flatMap((k) => k.buildings)) {
    const stock = cityStock(b);
    for (const item of stock) {
      if (checked.has(item.loose)) continue;
      const part = parts.find((p) => p.id === item.id)!;
      assert.equal(part.kind, 'bay');
      assert.equal(part.loose, item.loose);
      assert.ok(!part.built && !part.storage);
      const draw = (broken: boolean, level: 0 | 1) =>
        capture((g) =>
          withFieldSeed(7, () => {
            const kit = colony(insetKit(siteKit(g, 0, 0, 0, 0, 4), 0, 0, 0, b.seed), 'storm');
            drawLot(kit, b, level, 0, 'plain', undefined, (id) => (broken && id === item.id ? 0 : 4));
          }),
        );
      const distance = (mesh: number[], [x, z, , d, , h]: typeof item) =>
        sight(mesh, [x, h * 0.49, z + d / 2 + 0.3], [x, h * 0.49, z]).far;
      for (const level of [0, 1] as const) {
        const intact = draw(false, level),
          broken = draw(true, level);
        assert.ok(distance(intact, item) < 0.5, item.id);
        assert.ok(distance(broken, item) > item[3] / 2 + 0.29, item.id);
        const other = stock.find((p) => p.id !== item.id);
        if (other) assert.equal(distance(broken, other), distance(intact, other));
      }
      checked.add(item.loose);
    }
  }
  assert.deepEqual([...checked].sort(), ['case', 'fence', 'sheet', 'stall']);
});

test('loose debris tumbles and settles at local grade, with a distinct silhouette for metal and upholstery', () => {
  const p = equipRows(barricade('wall', 0, () => 12, 0, 0))[4]!;
  const shape = (age: number, loose: 'pipe' | 'bed' | 'console', steady = false) =>
    capture((g) =>
      drawImpact(g, { ...p, loose, quiet: true, broken: true, dx: 1, dz: 0, seed: 12 }, age, () => 12, steady),
    );
  assert.ok(shape(10, 'pipe').length);
  assert.notDeepEqual(shape(0.2, 'pipe'), shape(10, 'pipe'));
  assert.notDeepEqual(shape(10, 'pipe'), shape(10, 'bed'));
  assert.notDeepEqual(shape(10, 'bed'), shape(10, 'console'));
  assert.deepEqual(shape(10, 'pipe'), shape(70, 'pipe'));
  assert.deepEqual(shape(10, 'pipe'), shape(0.1, 'pipe', true));
});
