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

test('the land past the edge meets every corner of the survey, and its water covers each low cell once', () => {
  const op = generateRegion(provinces[3], 1942, 'Archipelago', 1472),
    { radius } = op;
  const rim = new Set<string>(),
    wet = new Set<string>();
  let faces = 0;
  const batch: Pick<FieldG, 'ground'> = {
    ground(p, q, r) {
      const points = [p, q, r];
      if (points.every(([, y]) => y === 0)) {
        const key = points.map(([x, , z]) => [x, z].join('/')).join(' ');
        assert.ok(!wet.has(key), key);
        assert.ok(points.some(([x, , z]) => Math.max(Math.abs(x), Math.abs(z)) > radius));
        wet.add(key);
        return;
      }
      faces++;
      for (const [x, y, z] of points)
        if (Math.max(Math.abs(x), Math.abs(z)) === radius) {
          assert.equal(y, op.height(x, z));
          rim.add([x, z].join('/'));
        }
    },
  };
  backdrop(batch as FieldG, op, paintField(op));
  assert.ok(wet.size > 400);
  assert.ok(faces < 40000, String(faces));
  const dry = (x: number, z: number) => op.height(x, z) > 0;
  for (let t = -radius; t <= radius; t += step)
    for (const [x, z] of [
      [t, radius],
      [t, -radius],
      [radius, t],
      [-radius, t],
    ] as const)
      if (dry(x, z)) assert.ok(rim.has([x, z].join('/')), `${x}, ${z}`);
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
