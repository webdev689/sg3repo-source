import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rand, withFieldSeed } from '../field/kit.ts';
import { FLOATS } from '../render/geometry.ts';
import { firsts, type Terrain } from './provinces.ts';
import { drawLandmark, type LandmarkKind } from './settlements.ts';
import { siteFrame } from './siteKit.ts';
import { capture } from './testMesh.ts';
import { clash, offLane, planTown, planYard, rim, yardKinds } from './townPlan.ts';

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
const mesh = (kind: LandmarkKind, seed: number, angle: number, terrain: Terrain, radius = 40, far = false) =>
  capture((g) => drawLandmark(g, kind, -93, 38, 76, angle, seed, terrain, radius, far));

test('the same settlement regenerates across visits and leaves field randomness alone', () => {
  const first = mesh('overrun', 408, 0, 'ocean');
  let next = 0;
  withFieldSeed(1759, () => {
    next = rand();
  });
  withFieldSeed(1759, () => {
    mesh('mine', 42, 1.7, 'crystal');
    assert.equal(rand(), next);
  });
  assert.deepEqual(mesh('overrun', 408, 0, 'ocean'), first);
  assert.notDeepEqual(mesh('overrun', 409, 0, 'ocean'), first);
  assert.notDeepEqual(mesh('overrun', 408, 0, 'frost'), first);
});

test('landmark meshes fit their level clearing and keep an 8 m approach, including the cage mouth', () => {
  for (const kind of kinds.filter((k) => k !== 'village' && k !== 'overrun')) {
    for (const [i, p] of firsts.entries()) {
      const theta = i * 1.036,
        data = mesh(kind, i * 1747, theta, p.terrain);
      const note = kind + ' on ' + p.id;
      const sides = 40;
      // The rig stands alone off the coast, the largest of them and drawn once: its legs and tanks are round.
      const most = kind === 'platform' ? 18_000 : 14_000;
      assert.ok(data.length > 1000 * FLOATS * 3 && data.length <= 3 * FLOATS * most, note);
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

test('a town keeps its lots apart, its lanes open to wheels, and a home on every size of ground', () => {
  for (const radius of [42, 56, 68])
    for (let seed = 1; seed < 40; seed++) {
      const { lots, lanes, square } = planTown(seed * 7717, radius, false),
        note = radius + ' m, seed ' + seed;
      assert.ok(lots.filter((l) => l.kind === 'cottage' || l.kind === 'terrace').length >= (radius - 30) / 4, note);
      for (const kind of ['hall', 'store', 'workshop'] as const)
        assert.ok(
          lots.some((l) => l.kind === kind),
          note,
        );
      for (const [i, l] of lots.entries()) {
        assert.ok(
          rim(l).every((p) => Math.hypot(p.x, p.z) < radius),
          note,
        );
        assert.ok(
          rim(l).every((p) => lanes.every((lane) => offLane(lane, p.x, p.z) > lane.half)),
          note,
        );
        assert.ok(
          rim(l).every((p) => Math.hypot(p.x - square!.x, p.z - square!.z) >= square!.radius),
          note,
        );
        assert.ok(!lots.slice(i + 1).some((o) => clash(l, o, 0.5)), note);
      }
    }
  for (const kind of yardKinds)
    for (let seed = 1; seed < 20; seed++) assert.ok(planYard(kind, seed * 311, 25).lots.length >= 3, kind);
});

test('a town keeps to its ground and a carter can drive its street under every wire, near or far', () => {
  for (const [i, { terrain }] of firsts.entries())
    for (const kind of ['village', 'overrun'] as const) {
      const radius = [68, 56, 42][i % 3]!,
        seed = 1747 * i + 9,
        { lanes, square } = planTown(seed, radius, kind === 'overrun');
      const near = mesh(kind, seed, 0, terrain, radius),
        far = mesh(kind, seed, 0, terrain, radius, true);
      assert.ok(near.length < 3 * FLOATS * 42_000 && far.length < near.length / 4, terrain);
      const { mirror } = siteFrame(0, 0, 0, 0, seed);
      for (const data of [near, far])
        for (let k = 0; k < data.length; k += FLOATS) {
          const x = (data[k]! + 93) * mirror,
            y = data[k + 1]! - 38,
            z = data[k + 2]! - 76;
          assert.ok(Math.hypot(x, z) < radius + 1.5, terrain);
          if (y < 0.25 || y > 4 || (kind === 'overrun' && z < square!.z + square!.radius + 6)) continue;
          assert.ok(
            offLane(lanes[0]!, x, z) > 2.4,
            `${kind} on ${terrain} at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`,
          );
        }
    }
});
