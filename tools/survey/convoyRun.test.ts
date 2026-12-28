import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { pilot, roadBook, type RunPlan } from './crossing.ts';
import { journeys } from './drives.ts';
import type { MotionState } from './movement.ts';

test('the drive list covers every ground planet and refers only to named landings', () => {
  const visited = new Set<string>();
  for (const name of Object.keys(journeys)) {
    const site = landing(name);
    assert.ok(site, name);
    visited.add(site.province.id);
  }
  assert.deepEqual(visited, new Set(provinces.map((p) => p.id)));
});

test('a village on its own access point produces no invalid or duplicate final waypoints', () => {
  const line = Array.from({ length: 51 }, (_, i) => ({ x: 0, y: 4, z: -10 * i, bridge: i >= 20 && i <= 25 }));
  const access = line[43]!;
  const region = {
    radius: 512,
    trails: [],
    bed: () => 4,
    roads: [{ from: 0, to: 1, length: 500, line }],
    landmarks: [{ ...access, kind: 'village', access, radius: 30 }],
    water: 0,
    height: (_x: number, z: number) => (z <= -200 && z >= -250 ? -4 : 4),
  } as unknown as Region;
  const plan = roadBook(region);
  assert.ok(plan);
  assert.equal(plan.path.at(-1), access);
  const wet = { ...region, height: (x: number, z: number) => (x > 31 ? -2 : region.height(x, z)) };
  assert.ok(plan.start.x > 31);
  const dryStart = roadBook(wet)!.start;
  assert.ok(dryStart.x <= 31 && wet.height(dryStart.x, dryStart.z) > 0);
  assert.ok(plan.chain.every((value, i) => Number.isFinite(value) && (!i || value > plan.chain[i - 1]!)));
});

function straight(yaw = 0): RunPlan {
  const point = (metres: number) => ({ x: metres * Math.sin(yaw), z: -metres * Math.cos(yaw) });
  return {
    start: { ...point(-9), y: 2, yaw, pitch: 0 },
    path: [point(0), point(100)],
    chain: [0, 100],
    town: point(112),
    cross: 23,
    shore: 61,
    total: 100,
  };
}

function approach() {
  const plan = straight();
  const steer = pilot(plan);
  return (speed = 0, x = 0, z = -97) => {
    const driver = { driving: true, x, z, speed, yaw: 0 } as MotionState;
    return steer(plan.start, driver, 0.05).info;
  };
}

test('a stop needs one continuous braking interval with the Panther at rest', () => {
  const tick = approach();
  for (let i = 0; i < 19; i++) assert.equal(tick().done, false);
  assert.equal(tick(2).done, false);
  for (let i = 0; i < 27; i++) assert.equal(tick().done, false);
  const arrival = tick();
  assert.equal(arrival.failed, false);
  assert.equal(arrival.done, true);
  assert.equal(arrival.fraction, 1);
});

test('reverse motion, sideways sliding and a blocked verge never count as arrival', () => {
  const reverse = approach(),
    slide = approach(),
    verge = approach();
  for (let i = 0; i < 40; i++) {
    assert.equal(reverse(-2).done, false);
    assert.equal(slide(0, i / 20).done, false);
    assert.equal(verge(0, 21).done, false);
  }
  for (let i = 0; i < 40; i++) verge(0, 21);
  const stalled = verge(0, 21);
  assert.equal(stalled.done, true);
  assert.equal(stalled.failed, true);
  assert.equal(stalled.phase, 'Route blocked');
});

test('braking on a straight road is independent of the compass direction at the last waypoint', () => {
  function brake(yaw: number) {
    const plan = straight(yaw);
    const m = { driving: true, x: 91 * Math.sin(yaw), z: -91 * Math.cos(yaw), speed: 8, yaw } as MotionState;
    return pilot(plan)(plan.start, m, 0.05).input.brake;
  }
  assert.equal(brake(0), brake(Math.PI / 2));
  assert.equal(brake(Math.PI), brake(0));
});
