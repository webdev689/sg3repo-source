import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { worn } from './ecology.ts';
import { landing } from './landings.ts';
import { outcrops } from './outcrops.ts';
import { generateRegion } from './regions.ts';
import { partsWithin } from './missionGround.ts';
import { searchPlaces, searchPoint } from './searchPlaces.ts';
import { OpenGround } from './sortiePlan.ts';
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
  assert.equal(all.length, kinds.length + region.sites.length + 3, 'and the gateposts, the masts and the rocks');
  for (const { of, stands } of all)
    if (!['platform', 'gatepost', 'mast'].includes(of)) assert.ok(stands.length > 20, `${of} ${stands.length}`);
  assert.deepEqual(structures(generateRegion(province, seed, shape)), all);
});

test('a solid stands at a height a body meets, and is of a size the rules take', () => {
  for (const { of, stands } of all)
    for (const { x, y, z, w, h, d, ceiling, building } of stands) {
      const foot = region.height(x, z);
      if (ceiling) assert.ok(y - h / 2 > foot + 2, of);
      else if (building) assert.ok(y - h / 2 >= foot - 0.02 && y + h / 2 < foot + 10, building);
      else assert.ok(y + h / 2 > foot + 0.4 && y - h / 2 < foot + 2, `${of} ${y - foot} ${h}`);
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

test('two checkpoint cabins and all three watch floors remain searchable', () => {
  const checkpoint = region.landmarks.find((h) => h.kind === 'checkpoint')!;
  const parts = partsWithin(region, ({ x, z }) => Math.hypot(x - checkpoint.x, z - checkpoint.z) < 52);
  const ground = new OpenGround(region, checkpoint, parts, 90);
  const sources = searchPlaces(ground, parts, [], [], seed);
  assert.deepEqual(sources.map((one) => one.storey).sort(), [0, 0, 0, 1, 2]);
  for (const find of sources) {
    const part = parts[find.solid!]!;
    assert.equal(find.container, part.storage);
    assert.ok(Math.abs(find.y! - part.storageY!) < 0.001);
  }
});

test('open-country storage including freight shelters has room for a soldier at the door', () => {
  for (const { of, stands } of all)
    for (const part of stands) {
      if (!part.storage) continue;
      const at = searchPoint(part.x, part.z, part.yaw);
      assert.ok(part.storageY !== undefined);
      for (const other of stands) {
        if (other.y + other.h / 2 <= part.storageY + 0.35 || other.y - other.h / 2 >= part.storageY + 1.8) continue;
        const dx = at.x - other.x,
          dz = at.z - other.z,
          c = Math.cos(other.yaw),
          s = Math.sin(other.yaw);
        const u = Math.max(0, Math.abs(dx * c - dz * s) - other.w / 2);
        const v = Math.max(0, Math.abs(dx * s + dz * c) - other.d / 2);
        assert.ok(Math.hypot(u, v) >= 0.38, of + ' blocked ' + part.storage);
      }
    }
});
