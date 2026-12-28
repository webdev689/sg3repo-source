import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { flora, species, withFieldSeed } from '../field/kit.ts';
import type { Colour, FieldG, Picture } from '../render/g.ts';
import { FINISH } from '../render/geometry.ts';
import { backdrop, gentle, groundTile, paintField, soil } from './ecology.ts';
import { gridOf, step } from './land.ts';
import { landing } from './landings.ts';
import { outcrops } from './outcrops.ts';
import { backdropAxis } from './outerLand.ts';
import { provinces } from './provinces.ts';
import { generateRegion, type Region } from './surveyRegion.ts';

// Exercise the same seeded batches the renderer builds on either side of
// the distance threshold. Catch an RNG draw added inside a distance branch.
const isRock = (colour: Colour) => typeof colour === 'number' && colour >>> 24 === FINISH.stone;
function mesh(op: Region, paint: ReturnType<typeof paintField>, i: number, j: number, distant: boolean) {
  const size = 32,
    span = step * size,
    { extent, count } = gridOf(op),
    id = (j * (count - 1)) / size + i;
  const solid: unknown[] = [],
    rock: number[] = [],
    canopy: number[][] = [];
  let small = 0;
  const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'rod' | 'sprite'> = {
    ground(...args) {
      solid.push(args);
    },
    tri(...args) {
      if (isRock(args[3])) rock.push(args[0][0], args[0][2]);
      else solid.push(args);
    },
    quad(...args) {
      if (!isRock(args[4])) solid.push(args);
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
    // Hold the foot mesh constant while swapping the vegetation and rock detail.
    // The next test exercises the finer mesh against a coarse neighbour.
    groundTile(g as FieldG, op, paint, i * size, j * size, size, distant, undefined, false);
    outcrops(g as FieldG, op, paint.wear, i * span - extent, j * span - extent, span, id, distant);
  });
  return { solid, rock, canopy, small };
}

test('switching tile detail retains terrain, contact shade, outcrops, crystal seams and tree identities', () => {
  const saved = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture));
  try {
    let tall = 0,
      cover = 0,
      rocks = 0;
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
        assert.ok(isDeepStrictEqual(close.solid, far.solid), `tile ${i}, ${j}`);
        // Far off a rock has fewer sides, but each still stands where it stood.
        assert.ok(far.rock.every((at) => close.rock.some((other) => Math.abs(at - other) < 3)));
        rocks += far.rock.length;
        tall += close.canopy.length;
        cover += close.small;
      }
    }
    assert.ok(tall > 50 && cover > 150 && rocks > 100);
  } finally {
    flora.splice(0, flora.length, ...saved);
  }
});

test('adjacent high pass tiles retain every shared boundary vertex at opposite detail levels', () => {
  const op = generateRegion(provinces[1], 1041),
    paint = paintField(op);
  let centres = 0;
  const edge = (i: number, far: boolean) => {
    const seen = new Set<number>();
    const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'rod' | 'sprite'> = {
      tri() {},
      ground(a, b, c) {
        for (const [x, y, z] of [a, b, c]) {
          if (x === 0 && Number.isInteger(z / 4) && y === op.height(x, z)) seen.add(z);
          if (!Number.isInteger(x / step) || !Number.isInteger(z / step)) {
            assert.ok(!far && Number.isInteger(x / step + 0.5) && Number.isInteger(z / step + 0.5));
            assert.ok(Math.abs(y - op.height(x, z)) < 1e-6, 'the raised centre is where the player stands');
            centres++;
          }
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
  assert.ok(centres > 0 && centres % 4 === 0, 'each lifted cell is a four-triangle fan');
});

test('the land past the edge meets the survey and the collision surface, with one sheet over each low cell', () => {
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
      // Check the actual interior of every drawn triangle, including all four seams and the coarser hills.
      const x = (p[0] + q[0] + r[0]) / 3,
        z = (p[2] + q[2] + r[2]) / 3;
      assert.ok(Math.abs(op.height(x, z) - (p[1] + q[1] + r[1]) / 3) < 1e-8, `${x}, ${z}`);
      for (const [x, y, z] of points)
        if (Math.max(Math.abs(x), Math.abs(z)) === radius) {
          assert.equal(y, op.height(x, z));
          rim.add([x, z].join('/'));
        }
    },
  };
  const sampled = new Set<string>();
  const raw = (x: number, z: number) => {
    const key = x + '/' + z;
    assert.ok(!sampled.has(key), 'repeated exterior height sample at ' + key);
    sampled.add(key);
    return op.raw(x, z);
  };
  backdrop(batch as FieldG, { ...op, raw }, paintField(op));
  // No additional probes between the 32 m vertices just to estimate a normal.
  const axis = backdropAxis(radius),
    interior = axis.filter((t) => Math.abs(t) <= radius).length;
  assert.equal(sampled.size, axis.length ** 2 - interior ** 2);
  assert.ok(wet.size > 400);
  assert.ok(faces < 40000, String(faces));
  for (const x of [radius + 16, radius + 256]) {
    const left = x - x * Number.EPSILON;
    assert.ok(left < x && Math.abs(op.height(left, 0) - op.height(x, 0)) < 1e-8);
  }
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
        assert.ok((own.puddle ?? 0) >= 0 && (own.puddle ?? 0) <= 1, value);
        assert.ok(own.slope >= -1 && own.slope <= 1 && own.light.every((v) => v >= 0 && v < 1.4), value);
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
  // R3 weathered rock and runoff change the colour field and the raised centres beneath the cuts.
  const looks = {
    'juniper/sower-fen': 'add6bd5d2ea7b95a 0d3e90ec7593c077',
    'tern/chain-ridge': 'fc2ad468cf0fae1b 036b2567daf5284d',
    'rusk/last-bore': 'fabe83bd7f89bb5f 0712e19bb1c1eb9b',
    'nacre/breakwater': 'c08f94d38d8c193f aeabf4a1a8632fd5',
    'brindle/canvas-road': 'c0c1b077883099ca 675806fc999b38f2',
    'castor/rotor-beach': '700809e22c569a8b 9534be68462fa537',
    'thorn/needle-field': 'a0444a7c0f1487fe 206879a196af5891',
  };
  const seen = Object.keys(looks).map((at) => {
    const { province, seed, shape } = landing(at)!,
      op = generateRegion(province, seed, shape),
      { albedo, wear, mask, puddle } = paintField(op),
      corners: number[] = [];
    const g: Pick<FieldG, 'ground' | 'tri' | 'quad' | 'rod' | 'sprite'> = {
      ground(p, q, r, a, b, c) {
        corners.push(...p, ...q, ...r);
        for (const { light, slope, sun, puddle } of [a, b, c]) corners.push(...light, slope, sun, puddle ?? 0);
      },
      tri() {},
      rod() {},
      quad() {},
      sprite() {},
    };
    withFieldSeed(1, () => groundTile(g as FieldG, op, { albedo, wear, mask, puddle }, 256, 256, 32, false, pits));
    assert.ok(corners.length > 27 * 2000, at);
    assert.ok(
      puddle.some((v) => v > 128),
      at,
    );
    return [at, mark(albedo, wear, mask, puddle) + ' ' + mark(new Float64Array(corners))];
  });
  assert.deepEqual(Object.fromEntries(seen), looks);
});

test('the ground tells how level it is without a step where bare rock begins to show', () => {
  const at = (rise: number) => soil(0x808080, rise, 0).slope;
  assert.equal(at(0), -1 + 1 / gentle);
  const edge = Math.sqrt(gentle ** 2 - 1);
  assert.ok(Math.abs(at(edge - 1e-6)) < 1e-4 && Math.abs(at(edge + 1e-6)) < 1e-4);
  for (let rise = 0; rise < 2; rise += 0.01) assert.ok(at(rise + 0.01) >= at(rise));
});
