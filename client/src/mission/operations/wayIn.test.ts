import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dirtColumns, dirtLane } from '../render/dirtLight.ts';
import type { FieldG, Picture, Point } from '../render/g.ts';
import { dirtProfile } from './dirtPaint.ts';
import { provinces } from './provinces.ts';
import { generateRegion, type Landmark, type Region } from './regions.ts';
import { wayIn } from './wayIn.ts';

/** What a way in lays: the paint it asks for, and each triangle with its places on the sheet. */
function laid(op: Region, place: Landmark) {
  const kinds: string[] = [],
    faces: { on: readonly Point[]; at: readonly (readonly [number, number])[] }[] = [];
  const patch: FieldG['patch'] = (_, on, at) => void faces.push({ on, at });
  const g = new Proxy({} as FieldG, { get: (_, name) => (name === 'patch' ? patch : () => {}) });
  wayIn(g, op, place, (_, kind) => {
    kinds.push(kind);
    return {} as Picture;
  });
  return { kinds, faces };
}

test('the way into a village is only its wheel tracks, on the ground and one way along the sheet at each end', () => {
  const region = generateRegion(provinces[0], 1041),
    village = region.landmarks.find((h) => h.kind === 'village')!;
  const { kinds, faces } = laid(region, village);
  assert.deepEqual(kinds, ['Wheel track']);
  assert.ok(faces.length > 20);
  for (const { on, at } of faces) {
    for (const [x, y, z] of on) assert.ok(Math.abs(region.height(x, z) + 0.004 - y) < 1e-6);
    // Never past the painted ground: beyond it on the sheet lies its relief.
    for (const [u, v] of at) assert.ok(u > -0.25 && u < 1.25 && v >= -1e-9 && v <= 1);
  }
  const city = { ...village, city: true } as unknown as Landmark;
  assert.deepEqual(laid(region, city).faces, []);
});

test('haul roads meet the through pavement with a continuous flared apron on the graded land', () => {
  // The through road is a minor one, 3.5 m to its edge, across the way in at 118 m.
  const access = { x: 0, z: 118, y: 8.26, bridge: false };
  const op = {
    province: provinces[0],
    height: (x: number, z: number) => 0.1 * x + 0.07 * z,
    roads: [{ from: 0, to: 1, minor: true, length: 0, line: [access] }],
    roadDistance: (_x: number, z: number) => Math.abs(z - 118),
  } as unknown as Region;
  for (const kind of ['mine', 'power'] as const) {
    const place = { x: 0, y: 0, z: 0, kind, seed: 15, angle: 0, radius: 42, access } as Landmark;
    const { kinds, faces } = laid(op, place);
    assert.deepEqual(kinds, ['Gravel']);
    const points = faces.flatMap(({ on }) => on);
    assert.equal(Math.max(...points.map((p) => p[2])), 114.5);
    assert.equal(Math.min(...points.map((p) => p[2])), 34);
    for (const [x, y, z] of points) assert.ok(Math.abs(y - op.height(x, z) - 0.004) < 1e-6);
    // At every metre along it, the paint that is whole covers all 8 m, with a truck's ruts to either side.
    for (let z = 34.5; z < 114; z++) {
      let whole = 0;
      const ruts: number[] = [];
      for (const { on, at } of faces) {
        const hits: [number, number][] = [];
        on.forEach(([x, , v], i) => {
          const j = (i + 1) % 3,
            [u, , w] = on[j]!;
          const t = (z - v) / (w - v);
          if (v < z !== w < z) hits.push([x + (u - x) * t, (at[i]![0] + (at[j]![0] - at[i]![0]) * t - 0.5) * dirtLane]);
        });
        if (hits.length < 2) continue;
        const [[a, from], [b, to]] = hits.sort((p, q) => p[0] - q[0]) as [[number, number], [number, number]];
        assert.ok(Math.abs(from) <= dirtColumns / 2 + 0.01 && Math.abs(to) <= dirtColumns / 2 + 0.01);
        const across = (pixel: number) => a + ((b - a) * (pixel - from)) / (to - from);
        whole += Math.max(0, Math.min(b, across(57)) - Math.max(a, across(-57)));
        const rut = dirtProfile('Gravel')[1] * (dirtLane / 2);
        for (const pixel of [-rut, rut]) if (pixel >= from && pixel < to) ruts.push(across(pixel));
      }
      assert.ok(whole > 8.1 && whole < 13, `${kind} at ${z} m: ${whole} m`);
      assert.equal(ruts.length, 4);
      ruts.sort((a, b) => a - b);
      assert.ok(Math.abs(ruts[1]! - ruts[0]! - 1.98) < 0.02 && Math.abs(ruts[3]! - ruts[2]! - 1.98) < 0.02);
    }
  }
});
