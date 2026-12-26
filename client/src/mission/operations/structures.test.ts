import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { worn } from './ecology.ts';
import { planHold } from './holdPlan.ts';
import { distance, type XZ } from './land.ts';
import { landing } from './landings.ts';
import { partsWithin } from './missionGround.ts';
import { outcrops } from './outcrops.ts';
import { firsts } from './provinces.ts';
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
  const [rocks, places] = [true, false].map((rock) => all.filter(({ of }) => (of === 'rock') === rock));
  assert.equal(places!.length, kinds.length + region.sites.length + 2, 'and the gateposts and the masts');
  assert.ok(rocks!.flatMap(({ stands }) => stands).length > 20);
  assert.equal(new Set(rocks!.map(({ tile }) => tile)).size, 256);
  for (const { of, stands } of places!)
    if (!['platform', 'gatepost', 'mast'].includes(of)) assert.ok(stands.length > 20, `${of} ${stands.length}`);
  assert.deepEqual(structures(generateRegion(province, seed, shape)), all);
});

test('a mission has every solid on its part of a region, however little of the rest is made', () => {
  for (const [i, world] of firsts.entries()) {
    const seed = 7314 + i,
      land = i % 2 ? generateRegion(world, seed, undefined, 1024, planHold) : generateRegion(world, seed),
      [middle] = land.landmarks;
    for (const at of [middle!, land.sites[i % 6]!, { x: 616, z: -616 }]) {
      const [round, square] = [
        (p: XZ) => distance(p, at) < 408,
        (p: XZ) => Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z)) < 173,
      ];
      const [near, held] = [partsWithin(land, at, 408, round), partsWithin(land, at, 173 * Math.SQRT2, square)];
      assert.ok(near.length > 100 && near.length > held.length, `${world.id} ${near.length} ${held.length}`);
      assert.equal(new Set(near.map(({ id }) => id)).size, near.length, 'each by a name of its own');
      assert.deepEqual(near, partsWithin(land, at, Infinity, round), world.id);
      assert.deepEqual(held, partsWithin(land, at, Infinity, square), world.id);
    }
    for (const { of, at, far, stands } of structures(land))
      for (const stand of stands) assert.ok(distance(stand, at) <= far, `${world.id} ${of} ${distance(stand, at)}`);
  }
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
  assert.ok(all.some(({ of, stands }) => of === 'rock' && stands.length));
  const { line } = region.roads[0]!,
    clear = line.filter(({ x, z }) => !over(x, z, 'rock').length);
  assert.equal(clear.length, line.length);
});

test('the rock over a mountain tunnel is solid to where the hillside takes it in, and the road through it is not', () => {
  const site = landing('kestrel/tempest-bay')!,
    hills = generateRegion(site.province, site.seed, site.shape),
    { tunnel } = hills,
    rock = structures(hills).find(({ of }) => of === 'tunnel')!.stands;
  const inside = (x: number, z: number, high: number) =>
    rock.some((s) => {
      const [dx, dz, cos, sin] = [x - s.x, z - s.z, Math.cos(s.yaw), Math.sin(s.yaw)];
      if (Math.abs(high - s.y) > s.h / 2) return false;
      return Math.abs(dx * cos - dz * sin) <= s.w / 2 && Math.abs(dx * sin + dz * cos) <= s.d / 2;
    });
  let walled = 0;
  for (let i = 2; i < tunnel.length - 2; i++) {
    const [a, b, at] = [tunnel[i - 1]!, tunnel[i + 1]!, tunnel[i]!],
      long = Math.hypot(b.x - a.x, b.z - a.z);
    for (const side of [-1, 1])
      for (let out = 0; out < 24; out += 1.5) {
        const [x, z] = [at.x + (side * out * (b.z - a.z)) / long, at.z - (side * out * (b.x - a.x)) / long],
          foot = hills.height(x, z);
        if (out < 7) assert.ok(!inside(x, z, foot + 1), `station ${i}, ${out} m out`);
        // Well under the rock, and short of where it meets the hillside.
        const over = at.y - 2 + ((25 - out) / 20) * 12;
        if (out > 8.5 && over > foot + 2.5) {
          walled++;
          assert.ok(inside(x, z, foot + 1), `station ${i}, ${out * side} m out`);
        }
      }
  }
  assert.ok(walled > 60, `${walled}`);
});

test('the rocks a glade is cleared of plants among still lie where the rules have them', () => {
  const drawn: number[][] = [],
    bare = new Uint8Array(region.heights.length).fill(1),
    stone = (grown?: Uint8Array) => {
      const found: number[] = [];
      for (let id = 0; id < 40; id++) {
        const pen = { sprite: () => assert.ok(!grown, 'a plant in a glade'), tri() {}, quad: () => found.push(id) };
        outcrops(pen as unknown as G, region, worn(region), -200 + id * 10, -200, 64, id, false, undefined, grown);
      }
      return found;
    };
  drawn.push(stone(), stone(bare));
  assert.ok(drawn[0]!.length > 20);
  assert.deepEqual(drawn[1], drawn[0]);
});
