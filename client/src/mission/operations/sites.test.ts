import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rand, withFieldSeed } from '../field/kit.ts';
import type { G } from '../render/g.ts';
import { box, face, FLOATS, rod } from '../render/geometry.ts';
import { facilities } from './provinces.ts';
import { drawSite } from './sites.ts';

// Capture exactly the triangles the world renderer would upload. There is no camera in this cache.
function build(kind: string, seed: number, angle: number) {
  const mesh: number[] = [];
  const g = {
    box: (...args) => box(mesh, ...args),
    rod: (...args) => rod(mesh, ...args),
    quad: (...args) => face(mesh, ...args),
    tri: (a, b, c, ink) => face(mesh, a, b, c, null, ink),
  } satisfies Pick<G, 'box' | 'rod' | 'quad' | 'tri'>;
  drawSite(g as G, kind, 67, 15, -80, angle, seed);
  return mesh;
}

test('site construction does not consume the random stream of a neighbouring field cell', () => {
  const a = build('siphon', 241, 0.7);
  let expected = 0;
  withFieldSeed(80, () => {
    expected = rand();
  });
  withFieldSeed(80, () => {
    build('relay', 241, 0.7);
    assert.equal(rand(), expected);
  });
  assert.deepEqual(a, build('siphon', 241, 0.7));
  assert.notDeepEqual(a, build('siphon', 242, 0.7));
});

test('all six facility meshes stay on the pad with an eight metre approach and four metres of headroom', () => {
  for (const kind of Object.keys(facilities)) {
    for (const seed of [0, 1, 4, 83, 175841, 0xffffffff]) {
      const angle = (seed % 11) * 0.45;
      const mesh = build(kind, seed, angle);
      const c = Math.cos(angle),
        s = Math.sin(angle);
      assert.ok(mesh.length > 0 && mesh.length <= 5000 * 3 * FLOATS, kind);
      assert.ok(mesh.every(Number.isFinite), kind);
      for (let i = 0; i < mesh.length; i += 3 * FLOATS) {
        let minX = Infinity,
          maxX = -Infinity,
          minY = Infinity,
          maxY = -Infinity,
          maxZ = -Infinity;
        for (let j = 0; j < 3; j++) {
          const k = i + j * FLOATS;
          const dx = mesh[k]! - 67,
            dz = mesh[k + 2]! + 80;
          const x = dx * c + dz * s,
            z = dz * c - dx * s,
            y = mesh[k + 1]! - 15;
          assert.ok(x * x + z * z < 25 * 25, kind);
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          maxZ = Math.max(maxZ, z);
        }
        // Low deck plates sit below the wheels. The lane continues two metres beyond the marker.
        assert.ok(minX >= 4 || maxX <= -4 || maxZ <= -2 || maxY < 0.21 || minY > 4.21, kind + ' seed ' + seed);
      }
    }
  }
});
