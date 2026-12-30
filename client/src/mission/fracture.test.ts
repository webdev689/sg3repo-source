import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawBreach, supports } from './fracture.ts';
import { sight } from './operations/drawnForTests.ts';
import { capture } from './operations/meshForTests.ts';
import { FieldWear, type FieldPart } from './operations/fieldDamage.ts';
import { generateRegion } from './operations/regions.ts';
import { provinces } from './operations/provinces.ts';
import { wallInView } from './wreck/bulkhead.ts';
import type { Point } from './render/g.ts';
import type { Opening } from '../rules/operation.ts';

const cut: Opening = {
  seed: 2321,
  left: -1.6,
  right: 2.2,
  shoulder: 2.4,
  high: 3.1,
  innerLeft: -0.9,
  innerRight: 1.43,
};
const wall: FieldPart = {
  id: 'wall-n',
  x: 21,
  y: 7.415,
  z: -16,
  w: 6.8,
  h: 4.83,
  d: 0.36,
  yaw: 0,
  kind: 'bay',
  paint: 0x474f57,
};

test('both faces of a rotated tear stay open between solid, chipped sides and under the crown', () => {
  for (const side of [true, false])
    for (const far of [true, false])
      for (const yaw of [0, 0.72]) {
        const b = { ...wall, w: side ? 1.45 : 6.8, d: side ? 5.2 : 0.36, yaw };
        const point = (u: number, y: number, v: number): Point => {
          const [x, z] = side ? [v, u] : [u, v];
          return [b.x + x * Math.cos(yaw) + z * Math.sin(yaw), 5 + y, b.z + z * Math.cos(yaw) - x * Math.sin(yaw)];
        };
        const draw = (hole: Opening) => capture((g) => drawBreach(g, b, hole, wall.paint, far));
        const mesh = draw(cut);
        assert.ok(mesh.length > 300 && mesh.every(Number.isFinite));
        assert.deepEqual(draw(cut), mesh);
        assert.notDeepEqual(draw({ ...cut, seed: 4857 }), mesh);
        for (const s of [-1, 1]) {
          const hit = (u: number, y: number) => sight(mesh, point(u, y, s * 3), point(u, y, -s * 3)).far;
          for (const y of [0.07, 1.7, 2.23]) for (const u of [-1.05, 0.01, 1.75]) assert.equal(hit(u, y), Infinity);
          for (const [u, y] of [
            [-2, 1.53],
            [2.49, 1.72],
            [1.85, 2.8],
            [0, 3.45],
          ] as const)
            assert.ok(hit(u, y) < 3.05, JSON.stringify({ side, far, yaw, s, u, y }));
        }
      }
});

test('an authoritative correction can relocate a hole with unchanged HP, then repair it without leaving cover', () => {
  const region = generateRegion(provinces[5], 7242, 'Fallen city');
  const wear = new FieldWear(region, [wall]);
  const intact = wear.solids;
  const hit = { id: 0, hp: 0, at: 2, dx: 0, dz: 1, scar: 1 };
  wear.take({ parts: [{ ...hit, opening: cut }], craters: [] }, 3);
  const first = wear.solids;
  assert.equal(first.length, 6);
  assert.equal(first[0], wall);
  assert.equal(wear.stands(wall), false);
  assert.ok(first.slice(1).every((p) => wear.stands(p)));
  assert.equal(wear.solids, first);
  wear.take({ parts: [{ ...hit, opening: { ...cut, seed: 312, left: -1.24 } }], craters: [] }, 3);
  assert.notEqual(wear.solids, first);
  assert.notEqual(wear.solids[1]!.w, first[1]!.w);
  wear.mend();
  assert.equal(wear.solids, intact);
  assert.ok(wear.stands(wall));
});

test('visibility treats the overhead remnants as suspended, not as five new floor walls', () => {
  const hull = supports(wall, cut).map(({ x, y, z, w, h, d }) => ({
    x,
    z,
    w,
    d,
    base: y - h / 2,
    high: y + h / 2,
    fracture: true,
    kind: 'hull' as const,
    broken: -1,
  }));
  const blocked = (x: number, y: number) => wallInView(hull, [21 + x, 5 + y, -19], [21 + x, 5 + y, -13]);
  assert.ok(!blocked(0, 1.6) && !blocked(0, 2.6));
  assert.ok(blocked(0, 3.3) && blocked(-1.3, 2.7) && blocked(-2.9, 1.6));
});
