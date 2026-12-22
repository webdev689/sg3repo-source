import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rand, withFieldSeed } from '../field/kit.ts';
import type { G } from '../render/g.ts';
import { box, face, FLOATS, rod } from '../render/geometry.ts';
import { provinces } from './provinces.ts';
import { drawLandmark, type LandmarkKind } from './settlements.ts';

const kinds: LandmarkKind[] = [
  'village',
  'overrun',
  'power',
  'wreck',
  'checkpoint',
  'mine',
  'convoy',
  'evac',
  'city',
  'platform',
];
function mesh(kind: LandmarkKind, seed: number, angle: number, world: string) {
  const data: number[] = [];
  const g: Pick<G, 'box' | 'tri' | 'quad' | 'rod'> = {
    box: (...args) => box(data, ...args),
    rod: (...args) => rod(data, ...args),
    quad: (...args) => face(data, ...args),
    tri: (a, b, c, t) => face(data, a, b, c, null, t),
  };
  drawLandmark(g as G, kind, -93, 38, 76, angle, seed, world);
  return data;
}

test('the same settlement regenerates across visits and leaves field randomness alone', () => {
  const first = mesh('overrun', 408, 0, 'mire');
  let next = 0;
  withFieldSeed(1759, () => {
    next = rand();
  });
  withFieldSeed(1759, () => {
    mesh('city', 42, 1.7, 'suture');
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
      const sides = kind === 'city' ? 74 : 40;
      assert.ok(
        data.length > 1000 * FLOATS * 3 && data.length <= 3 * FLOATS * (kind === 'city' ? 56_000 : 14_000),
        note,
      );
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
