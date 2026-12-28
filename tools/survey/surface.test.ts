import assert from 'node:assert/strict';
import { test } from 'node:test';
import { provinces, type Province } from '../../client/src/mission/operations/provinces.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import {
  basin,
  drawWashout,
  floodAt,
  impassable,
  inundation,
  washout,
} from '../../client/src/mission/operations/tide.ts';
import { drift, forecast } from '../../client/src/mission/operations/weather.ts';
import { surfaceAt } from '../../client/src/mission/operations/surface.ts';
import { traction, type MotionState, type SurveyRun } from './movement.ts';
import { traces } from './traces.ts';
import { acousticProfile, foot } from './soundHabitat.ts';
import type { FieldG, Point } from '../../client/src/mission/render/g.ts';

// A level causeway with its drain twelve metres off centre. All geometry enters the
// real survey via the same drainage arrows as a named region.
function ford(province: Province = provinces[7]) {
  const side = 65,
    radius = 128;
  const line = Array.from({ length: 31 }, (_, i) => ({ x: 0, y: 3, z: (i - 15) * 4, bridge: false }));
  const stations = side + 32;
  const flow = new Uint16Array(stations * stations);
  // Four reaches drain east. The last short one enters the pipe at x=-12.
  for (let i = 0; i < 4; i++) flow[48 * stations + 42 + i] = (118 << 8) | 5;
  const lanes = new Float32Array(side * side);
  for (let i = 0; i < lanes.length; i++) lanes[i] = Math.abs(((i % side) - 32) * 4);
  const terrain = {
    seed: 77,
    radius,
    shape: 'Switchbacks',
    roads: [{ from: 0, to: 1, line, minor: false, length: 120 }],
    nodes: [line[0], line.at(-1)],
    reserved: new Uint8Array(side * side),
    height: () => 3,
    roadDistance: (x: number) => Math.abs(x),
    raw: () => 3,
    heights: new Float32Array(side * side).fill(3),
    lanes,
    land: { grain: () => 0.55, habitat: () => 0.83, runoff: { flow } },
    trails: [],
    sites: [],
    tunnel: [],
    province,
  };
  return terrain as unknown as Region;
}

const clear = { missionSeed: 75, weather: 0.04, time: 3 };
const storm = { ...clear, weather: 0.95 };
const input = { dt: 1 / 60, x: 0.75, z: 1, sprint: true, brake: false, actions: [] };
const at = { x: 0, z: 0 };

test('a deep crossing closes only in the wet season, then gives the independent closure back', () => {
  const region = ford();
  assert.equal(washout(region, 1, 17, 0.23, -1), -1);
  assert.equal(washout(region, 1, 17, 0.23, 5), 5);
  const pool = floodAt(region, 1, 17, 0.96)!;
  assert.equal(washout(region, 1, 17, 0.96, 5), 0);
  assert.ok(impassable(pool, 0, 0, 3));
  assert.ok(!impassable(pool, 0, 9, 3));
  assert.equal(inundation(pool, 0, 0, 5), 0);
  assert.ok(!impassable(pool, 4, 0, 3.7));
  const flags = new Set(Array.from({ length: 160 }, (_, time) => washout(region, 71, time, -1, -1)));
  assert.deepEqual(flags, new Set([0, -1]));
  const other = ford();
  for (const q of other.roads[0]!.line) q.bridge = true;
  assert.equal(basin(other), null);
  assert.equal(basin(ford(provinces[1])), null);
});

test('a local flood mesh uses the same road crest and water level as the ground contacts', () => {
  const region = ford();
  const vertices: Point[] = [];
  const g = {
    cam: at,
    ground(a: Point, b: Point, c: Point) {
      vertices.push(a, b, c);
    },
  };
  drawWashout(g as unknown as FieldG, region, 1, 0.96);
  assert.ok(vertices.length > 0 && vertices.length < 2000);
  assert.ok(Math.abs(vertices.find(([x, , z]) => x === 0 && z === 0)![1] - 3.809) < 1e-6);
  vertices.length = 0;
  drawWashout(g as unknown as FieldG, region, 1, 0.2);
  assert.equal(vertices.length, 0);
});

test('boots, wading, mud and frozen channels sample the same contact even over a tile boundary', () => {
  const region = ford();
  const ground = surfaceAt(region, at, 3, storm),
    run = surfaceAt(region, { x: -18, z: -0.2 }, 3, storm);
  assert.equal(run.surface, 'water');
  assert.equal(ground.surface, 'paving');
  const ice = surfaceAt(ford(provinces[1]), { x: -18, z: -0.2 }, 3, clear);
  assert.equal(ice.surface, 'ice');
  assert.equal(surfaceAt(region, { x: -18, z: -0.2 }, 6, storm).surface, 'paving');
  const mud = surfaceAt(region, { x: 25, z: 0 }, 3, storm);
  assert.equal(mud.surface, 'mud');
  assert.ok(traction(input, mud, true).z < traction(input, ground, true).z);
  const wet = traction(input, run, false);
  assert.ok(Math.hypot(wet.x, wet.z) < 1);
  assert.equal(traction(input, { ...run, inundation: 0.43 }, false).sprint, false);
  assert.equal(input.sprint, true);
});

test('a stationary boot and a changed viewpoint never lay extra tracks', () => {
  function walk(frames: number) {
    const trail = traces(() => 3);
    let moves = 0;
    for (let i = 0; i <= frames; i++) {
      const motion = {
        x: (10 * i) / frames,
        z: 0,
        mode: 'ground',
        driving: false,
        travel: { height: 3 },
      } as MotionState;
      trail.update({ t: (i * 4) / frames } as SurveyRun, motion, { surface: 'mud', slip: 0.6, inundation: 0 });
      moves = motion.step!;
    }
    const still = { x: 10, z: 0, mode: 'ground', driving: false, travel: { height: 3 } } as MotionState;
    trail.update({ t: 5 } as SurveyRun, still, { surface: 'mud', slip: 0.6, inundation: 0 });
    assert.equal(still.step, moves);
    trail.reset();
    trail.update({ t: 0 } as SurveyRun, still, { surface: 'mud', slip: 0.6, inundation: 0 });
    assert.equal(still.step, 0);
    return moves;
  }
  assert.equal(walk(16), 11);
  assert.equal(walk(240), 11);
});

test('all worlds have stable local acoustic colour and distinct sole responses', () => {
  const voices = new Set<number>();
  for (const p of provinces) {
    const base = acousticProfile(p.climate, p.id, 0.04, 0.3);
    const storm = acousticProfile(p.climate, p.id, 0.95, 0.8);
    assert.ok(base.wind < storm.wind);
    assert.deepEqual(base, acousticProfile(p.climate, p.id, 0.04, 0.3));
    voices.add(base.grain);
  }
  assert.ok(voices.size >= 28);
  assert.notDeepEqual(foot.ice, foot.mud);
  assert.notDeepEqual(foot.water, foot.paving);
});

test('deterministic rain mist hugs the ground and reduced motion or dry air clears it', () => {
  const region = ford();
  function mist(time: number, setting: number, steady = false) {
    const cam = { ...at, y: 4.6, yaw: 0, pitch: 0, steadyLeaves: steady };
    const data = new Float32Array(16 * 56);
    let count = 0;
    const view = { eye: [0, 4.6, 0], ahead: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0] };
    const strikes = { view, dust: { data, next: () => count++ * 16 } };
    const g = { cam, strikes, tri() {}, quad() {} } as unknown as FieldG;
    drift(g, region, time, forecast(region, cam, time, setting));
    return Array.from({ length: count }, (_, i) => Array.from(data.slice(16 * i, 16 * i + 3)));
  }
  const puffs = mist(20, 1);
  assert.ok(puffs.length > 0 && puffs.length <= 56);
  assert.ok(puffs.every(([, y]) => y! > 3 && y! < 4.2));
  assert.deepEqual(puffs, mist(20, 1));
  assert.notDeepEqual(puffs, mist(21, 1));
  assert.equal(mist(20, 0).length, 0);
  assert.equal(mist(20, 1, true).length, 0);
});
