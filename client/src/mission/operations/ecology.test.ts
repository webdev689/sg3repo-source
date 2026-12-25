import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { flora, species, withFieldSeed } from '../field/kit.ts';
import type { FieldG, Picture } from '../render/g.ts';
import { backdrop, groundTile, paintField } from './ecology.ts';
import { gridOf, step } from './land.ts';
import { landing } from './landings.ts';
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

// A new mark needs a stated reason: the ground was meant to look otherwise, or a new version of Node rounds a sine
// otherwise in its last bit.
const mark = (...parts: readonly (Uint8Array | Uint32Array | Float64Array)[]) => {
  const sum = createHash('sha256');
  for (const { buffer, byteOffset, byteLength } of parts) sum.update(new Uint8Array(buffer, byteOffset, byteLength));
  return sum.digest('hex').slice(0, 16);
};

test('the ground of each kind of planet, and what blasts leave of it, looks as it did', () => {
  const pits = [
    { x: 41, z: 38, radius: 2.6, depth: 0.36 },
    { x: 42.5, z: 38, radius: 2.6, depth: 0.72 },
    { x: 43, z: 40.4, radius: 5, depth: 0.9, lip: 0.4 },
    { x: 52, z: 61, radius: 2, depth: 0.5, lip: 0.3, tx: 66, tz: 74 },
    { x: 300, z: 38, radius: 2.6, depth: 0.36 },
  ];
  // The marks of the whole region's colours, then of one tile with the blasts in it.
  const looks = {
    'juniper/sower-fen': '1a27d63b115b9e84 83c276980bcf40fc',
    'tern/chain-ridge': '992f512f921cea2e e9821315092fb037',
    'rusk/last-bore': 'ceee99854447423c ff3a90f7cb7112fa',
    'nacre/breakwater': '22146ace1a2a1790 e9449f168dd6bbdc',
    'brindle/canvas-road': 'bb11cf5bc299c282 56ae266c20bbaa4c',
    'castor/rotor-beach': '6e1393612132f490 eebaaeb896239133',
    'thorn/needle-field': 'a714e7aa19e3be2c 97b43ad86eb4a1a0',
  };
  const seen = Object.keys(looks).map((at) => {
    const { province, seed, shape } = landing(at)!,
      op = generateRegion(province, seed, shape),
      { albedo, wear, mask } = paintField(op),
      corners: number[] = [];
    const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'rod' | 'sprite'> = {
      ground(p, q, r, a, b, c) {
        corners.push(...p, ...q, ...r);
        for (const { light, slope, sun } of [a, b, c]) corners.push(...light, slope, sun);
      },
      tri() {},
      rod() {},
      quad() {},
      sprite() {},
    };
    withFieldSeed(1, () => groundTile(g as FieldG, op, { albedo, wear, mask }, 256, 256, 32, false, pits));
    assert.ok(corners.length > 24 * 2000, at);
    return [at, mark(albedo, wear, mask) + ' ' + mark(new Float64Array(corners))];
  });
  assert.deepEqual(Object.fromEntries(seen), looks);
});
