import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rand, withFieldSeed } from '../field/kit.ts';
import { FLOATS } from '../render/geometry.ts';
import { provinces } from './provinces.ts';
import { drawLandmark, type LandmarkKind } from './settlements.ts';
import { capture } from './testMesh.ts';

const kinds: LandmarkKind[] = [
  'village',
  'overrun',
  'power',
  'wreck',
  'checkpoint',
  'mine',
  'convoy',
  'evac',
  'platform',
];
const mesh = (kind: LandmarkKind, seed: number, angle: number, world: string) =>
  capture((g) => drawLandmark(g, kind, -93, 38, 76, angle, seed, world));

test('the same settlement regenerates across visits and leaves field randomness alone', () => {
  const first = mesh('overrun', 408, 0, 'mire');
  let next = 0;
  withFieldSeed(1759, () => {
    next = rand();
  });
  withFieldSeed(1759, () => {
    mesh('mine', 42, 1.7, 'suture');
    assert.equal(rand(), next);
  });
  assert.deepEqual(mesh('overrun', 408, 0, 'mire'), first);
  assert.notDeepEqual(mesh('overrun', 409, 0, 'mire'), first);
  assert.notDeepEqual(mesh('overrun', 408, 0, 'tern'), first);
});

test('landmark meshes fit their level clearing and keep an 8 m approach, including the cage mouth', () => {
  for (const kind of kinds) {
    for (const [i, p] of provinces.entries()) {
      const theta = i * 1.036,
        data = mesh(kind, i * 1747, theta, p.id);
      const note = kind + ' on ' + p.id;
      const sides = 40;
      assert.ok(data.length > 1000 * FLOATS * 3 && data.length <= 3 * FLOATS * 14_000, note);
      assert.ok(data.every(Number.isFinite), note);
      let low = Infinity,
        top = -Infinity;
      const c = Math.cos(theta),
        s = Math.sin(theta);
      for (let k = 0; k < data.length; k += 3 * FLOATS) {
        let minX = Infinity,
          maxX = -Infinity,
          minY = Infinity,
          maxY = -Infinity,
          maxZ = -Infinity;
        for (let j = k; j < k + 3 * FLOATS; j += FLOATS) {
          const a = data[j]! + 93,
            b = data[j + 2]! - 76;
          const x = a * c + b * s,
            y = data[j + 1]! - 38,
            z = b * c - a * s;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          maxZ = Math.max(maxZ, z);
          assert.ok(x * x + z * z < sides * sides, note);
        }
        low = Math.min(low, minY);
        top = Math.max(top, maxY);
        assert.ok(
          minX >= 4 || maxX <= -4 || maxZ <= (kind === 'mine' ? -11 : 0) || maxY < 0.21 || minY > 4.21,
          note + ' obstructed',
        );
      }
      assert.ok(low <= 0.01 && top >= 6, note);
      if (kind === 'platform') assert.ok(low <= -29, note + ' pylons');
    }
  }
});
