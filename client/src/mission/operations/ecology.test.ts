import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flora, species, withFieldSeed } from '../field/kit.ts';
import type { FieldG, Picture } from '../render/g.ts';
import { backdrop, groundTile, paintField } from './ecology.ts';
import { gridOf, step } from './land.ts';
import { outcrops } from './outcrops.ts';
import { provinces } from './provinces.ts';
import { generateRegion, type Region } from './regions.ts';

// Exercise the same seeded batches the renderer builds on either side of
// the distance threshold. Catch an RNG draw added inside a distance branch.
function mesh(op: Region, paint: ReturnType<typeof paintField>, i: number, j: number, distant: boolean) {
  const size = 32,
    span = step * size,
    { extent, count } = gridOf(op),
    id = (j * (count - 1)) / size + i;
  const solid: unknown[] = [],
    canopy: number[][] = [];
  let small = 0;
  const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'rod' | 'sprite'> = {
    ground(...args) {
      solid.push(args);
    },
    tri(...args) {
      solid.push(args);
    },
    quad(...args) {
      solid.push(args);
    },
    rod(...args) {
      solid.push(args);
    },
    sprite(img, x, y, z, w, h) {
      if (h < 3.4) {
        small++;
        return;
      }
      canopy.push([flora.indexOf(img), x, y, z, w, h]);
    },
  };
  withFieldSeed(op.seed + 19391 * id, () => {
    groundTile(g as FieldG, op, paint, i * size, j * size, size, distant);
    outcrops(g as FieldG, op, paint.wear, i * span - extent, j * span - extent, span, id, distant);
  });
  return { solid, canopy, small };
}

test('switching tile detail retains terrain, contact shade, outcrops, crystal seams and tree identities', () => {
  const saved = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture));
  try {
    let tall = 0,
      cover = 0;
    for (const p of [provinces[0], provinces[5]]) {
      const op = generateRegion(p, 7314),
        paint = paintField(op);
      const scar = op.landmarks.find((h) => h.kind === 'overrun')!;
      const coords = [
        [6, 6],
        [7, 6],
        [3, 11],
        [8, 7],
        [Math.floor((scar.x + op.radius) / 128), Math.floor((scar.z + op.radius) / 128)],
      ] as const;
      for (const [i, j] of coords) {
        const close = mesh(op, paint, i, j, false),
          far = mesh(op, paint, i, j, true);
        assert.equal(far.small, 0);
        assert.deepEqual(close.canopy, far.canopy);
        assert.deepEqual(close.solid, far.solid);
        tall += close.canopy.length;
        cover += close.small;
      }
    }
    assert.ok(tall > 50 && cover > 150);
  } finally {
    flora.splice(0, flora.length, ...saved);
  }
});

test('adjacent high pass tiles retain every shared boundary vertex at opposite detail levels', () => {
  const op = generateRegion(provinces[1], 1041),
    paint = paintField(op);
  const edge = (i: number, far: boolean) => {
    const seen = new Set<number>();
    const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'rod' | 'sprite'> = {
      tri() {},
      ground(a, b, c) {
        for (const [x, y, z] of [a, b, c]) {
          if (x === 0 && Number.isInteger(z / 4) && y === op.height(x, z)) seen.add(z);
        }
      },
      rod() {},
      quad() {},
      sprite() {},
    };
    withFieldSeed(i, () => groundTile(g as FieldG, op, paint, i, 256, 32, far));
    return [...seen].sort((a, b) => a - b);
  };
  const line = Array.from({ length: 33 }, (_, i) => i * step);
  assert.deepEqual(edge(224, false), line);
  assert.deepEqual(edge(256, true), line);
});

test('offshore water joins the large survey once per tile with no overlap', () => {
  const op = generateRegion(provinces[3], 1942, 'Archipelago', 1472);
  const keys = new Set<string>();
  const batch: Pick<FieldG, 'ground' | 'quad'> = {
    ground() {},
    quad(a, b, c, d) {
      const [x, y, z] = a;
      assert.equal(y, 0);
      assert.deepEqual(b, [x, 0, z + 128]);
      assert.deepEqual(c, [x + 128, 0, z + 128]);
      assert.deepEqual(d, [x + 128, 0, z]);
      assert.equal(Math.abs((x + op.radius) % 128), 0);
      assert.equal(Math.abs((z + op.radius) % 128), 0);
      assert.ok(x >= op.radius || x + 128 <= -op.radius || z >= op.radius || z + 128 <= -op.radius);
      const key = x + '/' + z;
      assert.equal(keys.has(key), false);
      keys.add(key);
    },
  };
  backdrop(batch as FieldG, op, paintField(op));
  assert.ok(keys.size > 4);
});

test('neighbouring triangles agree on the light and slope of every corner they share, across tiles', () => {
  const op = generateRegion(provinces[4], 3460),
    paint = paintField(op);
  const seen = new Map<string, string>();
  let shared = 0;
  const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'rod' | 'sprite'> = {
    ground(p, q, r, a, b, c) {
      for (const [at, own] of [
        [p, a],
        [q, b],
        [r, c],
      ] as const) {
        const key = [at[0], at[2]].join('/'),
          value = JSON.stringify(own),
          known = seen.get(key);
        assert.ok(own.slope >= 0 && own.slope <= 1 && own.light.every((v) => v >= 0 && v < 1.4), value);
        if (known) {
          assert.equal(value, known, key);
          shared++;
        }
        seen.set(key, value);
      }
    },
    tri() {},
    rod() {},
    quad() {},
    sprite() {},
  };
  for (const [i, j] of [
    [0, 0],
    [1, 0],
    [0, 1],
  ] as const)
    withFieldSeed(i + j, () => groundTile(g as FieldG, op, paint, i * 32, j * 32, 32));
  assert.ok(shared > 9000);
});
