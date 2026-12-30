import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flora, species } from '../field/kit.ts';
import type { G, Picture, Point } from '../render/g.ts';
import { disturbed, type Cleared } from './clearance.ts';
import { worn } from './ecology.ts';
import type { Cut } from './fieldDamage.ts';
import { planHold } from './holdPlan.ts';
import { distance, type XZ } from './land.ts';
import { landing } from './landings.ts';
import { partsWithin } from './missionGround.ts';
import { outcrops } from './outcrops.ts';
import { firsts } from './provinces.ts';
import { generateRegion } from './regions.ts';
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
  const [rocks, places] = [true, false].map((rock) => all.filter(({ of }) => (of === 'rock') === rock));
  assert.equal(places!.length, kinds.length + region.sites.length + 3, 'and the gateposts, the masts and the decks');
  assert.ok(rocks!.flatMap(({ stands }) => stands).length > 20);
  assert.equal(new Set(rocks!.map(({ tile }) => tile)).size, 256);
  for (const { of, stands } of places!)
    if (!['platform', 'gatepost', 'mast', 'deck'].includes(of)) assert.ok(stands.length > 20, `${of} ${stands.length}`);
  assert.deepEqual(structures(generateRegion(province, seed, shape)), all);
});

test('a browser that rounds a length otherwise in its last bit has the same solids in the same order', () => {
  const told = (places: typeof all) =>
    places.flatMap(({ stands }) => stands.map((s) => [s.x, s.y, s.z, s.w, s.h, s.d].map((v) => v.toFixed(3)).join()));
  // Each place's solids are made as they are first asked for.
  const { hypot } = Math,
    [ours, theirs] = [told(all), structures(generateRegion(province, seed, shape))];
  // Keep the same rounding perturbation without retaining a call record for every vertex in a region.
  try {
    Math.hypot = (...sides: number[]) => hypot(...sides.map((side) => side / 3)) * 3;
    assert.deepEqual(told(theirs), ours);
  } finally {
    Math.hypot = hypot;
  }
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
  // A bridge's deck is under a body's feet (`decks.test.ts`).
  for (const { of, stands } of all.filter(({ of }) => of !== 'deck'))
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

test('the outside of a curved tunnel stays closed across every joint without narrowing the road', () => {
  const radius = 40,
    count = 22;
  const tunnel = Array.from({ length: count }, (_, i) => ({
    x: radius * Math.cos(i / 10),
    z: radius * Math.sin(i / 10),
    y: 12,
    bridge: false,
  }));
  const hill = { ...region, tunnel, height: () => 12 };
  const walls = structures(hill).find(({ of }) => of === 'tunnel')!.stands;
  const occupied = (angle: number, out: number) => {
    const x = (radius + out) * Math.cos(angle),
      z = (radius + out) * Math.sin(angle);
    return walls.some((s) => {
      const dx = x - s.x,
        dz = z - s.z,
        co = Math.cos(s.yaw),
        si = Math.sin(s.yaw);
      return (
        Math.abs(dx * co - dz * si) <= s.w / 2 &&
        Math.abs(dx * si + dz * co) <= s.d / 2 &&
        Math.abs(13 - s.y) <= s.h / 2
      );
    });
  };
  for (let i = 1; i < count - 1; i++)
    for (const offset of [-0.005, 0, 0.005]) {
      const angle = (i + offset) / 10;
      for (const side of [-1, 1]) {
        assert.ok(!occupied(angle, side * 7), 'traffic clears the lining');
        for (const out of [9, 12, 15, 18])
          assert.ok(occupied(angle, side * out), 'wall at ' + i + ', ' + side * out + ' m out');
      }
    }
});

test('a cleared place and a blast take plants from among the rocks, which lie where the rules have them', () => {
  const wet = generateRegion(firsts[0]!, 7314),
    bare = worn(wet),
    old = flora.splice(0, flora.length, ...species.map(() => ({}) as Picture));
  const drawn = (cuts?: readonly Cut[], cleared?: Cleared) => {
    const plants: XZ[] = [],
      rocks: Point[][] = [];
    const pen: Pick<G, 'sprite' | 'tri' | 'quad'> = {
      sprite: (_image, x, _y, z) => void plants.push({ x, z }),
      tri: (...[a, b, c]) => void rocks.push([a, b, c]),
      quad: (...[a, b, c, d]) => void rocks.push([a, b, c, d]),
    };
    for (const id of [101, 102, 117, 133]) {
      const [x, z] = [(id % 16) * 128 - wet.radius, Math.floor(id / 16) * 128 - wet.radius];
      outcrops(pen as G, wet, bare, x, z, 128, id, false, undefined, cuts, cleared);
    }
    return { plants, rocks };
  };
  try {
    const whole = drawn(),
      glade = drawn(undefined, () => true),
      hit = whole.plants[Math.floor(whole.plants.length / 2)]!,
      cuts = [{ ...hit, radius: 1.4, depth: 0.4 }],
      blasted = drawn(cuts);
    assert.ok(whole.plants.length > 300 && whole.rocks.length > 200);
    assert.equal(glade.plants.length, 0);
    assert.deepEqual(glade.rocks, whole.rocks);
    assert.ok(blasted.plants.length < whole.plants.length);
    assert.deepEqual(
      blasted.plants,
      whole.plants.filter(({ x, z }) => !disturbed(cuts, x, z)),
    );
    assert.deepEqual(blasted.rocks, whole.rocks);
  } finally {
    flora.splice(0, flora.length, ...old);
  }
});

test('two checkpoint cabins and all three watch floors remain searchable', () => {
  const checkpoint = region.landmarks.find((h) => h.kind === 'checkpoint')!;
  const parts = partsWithin(region, checkpoint, 52, ({ x, z }) => Math.hypot(x - checkpoint.x, z - checkpoint.z) < 52);
  const ground = new OpenGround(region, checkpoint, parts, 90);
  ground.flood(ground.near({ x: checkpoint.x, z: checkpoint.z }), 1, 2);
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

test('the survey edge keeps checkpoint floors and storage with their parent building', () => {
  const checkpoint = region.landmarks.find((h) => h.kind === 'checkpoint')!;
  const broad = partsWithin(
    region,
    checkpoint,
    60,
    (one) => Math.hypot(one.x - checkpoint.x, one.z - checkpoint.z) < 60,
  );
  const owner = broad.find((part) => part.building && part.storage)!.building;
  const group = broad.filter((part) => part.building === owner);
  const narrow = partsWithin(region, checkpoint, 60, ({ x, z }) => x === group[0]!.x && z === group[0]!.z);
  assert.ok(group.length > 3);
  assert.deepEqual(
    narrow.filter((part) => part.building === owner),
    group,
  );
});
