import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landing } from './landings.ts';
import { generateRegion } from './regions.ts';
import { structures } from './structures.ts';

const { province, seed, shape } = landing('rusk/cinder-cone')!,
  region = generateRegion(province, seed, shape),
  all = structures(region);
const over = (x: number, z: number, of?: string) =>
  all
    .filter((place) => !of || place.of === of)
    .flatMap(({ stands }) => stands)
    .filter((s) => {
      const [dx, dz, cos, sin] = [x - s.x, z - s.z, Math.cos(s.yaw), Math.sin(s.yaw)];
      return Math.abs(dx * cos - dz * sin) <= s.w / 2 && Math.abs(dx * sin + dz * cos) <= s.d / 2;
    });

test('every place in open country has solids of its own, and the same region always the same ones', () => {
  const kinds = region.landmarks.filter((h) => !h.city && h.kind !== 'village' && h.kind !== 'overrun');
  assert.equal(all.length, kinds.length + region.sites.length + 1);
  for (const { of, stands } of all) if (of !== 'platform') assert.ok(stands.length > 20, `${of} ${stands.length}`);
  assert.deepEqual(structures(generateRegion(province, seed, shape)), all);
});

test('a solid stands at a height a body meets, and is of a size the rules take', () => {
  for (const { of, stands } of all)
    for (const { x, y, z, w, h, d } of stands) {
      const foot = region.height(x, z);
      assert.ok(y + h / 2 > foot + 0.4 && y - h / 2 < foot + 2, `${of} ${y - foot} ${h}`);
      for (const size of [w, h, d]) assert.ok(size >= 0.1 && size <= 256, `${of} ${size}`);
    }
});

test('a burnt-out escort stops a body, and the road beside it does not', () => {
  const convoy = region.landmarks.find((h) => h.kind === 'convoy')!;
  const wrecks = all.find(({ of }) => of === 'convoy')!.stands.filter((s) => s.w === 4.6 && s.d === 2);
  assert.equal(wrecks.length, 2);
  for (const { x, z } of wrecks) {
    assert.ok(Math.hypot(x - convoy.x, z - convoy.z) < convoy.radius);
    assert.ok(over(x, z, 'convoy').length);
  }
  const { line } = region.roads[0]!,
    clear = line.filter(({ x, z }) => !over(x, z, 'rock').length);
  assert.equal(clear.length, line.length);
});
