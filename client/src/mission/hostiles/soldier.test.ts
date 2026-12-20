import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { fieldAtlas } from '../crew/fieldAtlas.ts';
import type { G, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { drawSoldier, patrolApproach, rifleTrail, soldierDirection, soldierPose } from './soldier.ts';

test('the reveal walks each file into its real post, stops on a footfall and hands control back in idle', () => {
  const posts = [
    [-10.6, -113],
    [5.4, -117],
    [-3.3, -119],
    [-20, -116.5],
    [17, -124],
    [8, -120],
    [15.2, -122.5],
    [22.2, -116],
    [-18.5, -126],
    [2, -125.8],
  ] as const;
  const frames = new Set<number>();
  for (let first = 0; first < 10; first++) {
    const guards = posts.map(([x, z], index) => ({ x, z, id: index + first }));
    const previous = guards.map((g) => patrolApproach(g, 0)!);
    for (let tick = 1; tick <= 360; tick++) {
      const age = tick / 60;
      for (const [i, guard] of guards.entries()) {
        const pose = patrolApproach(guard, age);
        if (age === 6) assert.equal(pose, undefined);
        if (!pose) continue;
        const last = previous[i]!;
        const step = Math.hypot(pose.x - last.x, pose.z - last.z);
        assert.ok(step < 0.0193);
        if (pose.frame === null) {
          assert.equal(pose.x, guard.x);
          assert.equal(pose.z, guard.z);
        } else frames.add(pose.frame);
        previous[i] = pose;
      }
      for (const [i, a] of previous.entries())
        for (let j = i + 1; j < previous.length; j++) {
          const b = previous[j]!;
          assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.2);
        }
    }
  }
  assert.equal(frames.size, 12);
});

function guard() {
  const e = { id: 0, status: 'attack', age: 0, cool: 0 } as Host;
  const gun: NonNullable<Host['rifle']> = {
    aim: [0, 1, 0],
    tracer: [0, 1, 0],
    facing: Math.PI,
    fired: null,
    reloading: false,
    suppressed: 0,
  };
  return { e, gun };
}

test('Dorset view rows follow the actor and camera through full turns', () => {
  for (const camera of [-5.1, 0, 1.8, 19]) {
    for (let row = 0; row < 8; row++) {
      const yaw = camera + Math.PI - (row * Math.PI) / 4;
      assert.equal(soldierDirection(camera, yaw), row);
      assert.equal(soldierDirection(camera, yaw + 6 * Math.PI), row);
    }
  }
});

test('the rifle lifts, holds its aim, then plays each burst from the trigger clock', () => {
  const { e, gun } = guard();
  assert.deepEqual(soldierPose(e, gun, 10), ['Raise', 0]);
  e.age = 0.14;
  assert.deepEqual(soldierPose(e, gun, 10.14), ['Raise', 7]);
  e.wind = true;
  e.age = 0.65;
  assert.deepEqual(soldierPose(e, gun, 10.65), ['Raise', 11]);
  e.age = 0.67;
  assert.deepEqual(soldierPose(e, gun, 10.67), ['AimFire', 0]);
  for (const [i, fire] of [10.68, 11, 11.32].entries()) {
    gun.fired = fire;
    gun.burst = i + 1;
    e.wind = false;
    e.dealt = true;
    e.age = fire - 10;
    assert.deepEqual(soldierPose(e, gun, fire), ['AimFire', 1]);
    assert.deepEqual(soldierPose(e, gun, fire + 0.08), ['AimFire', 4]);
    assert.deepEqual(soldierPose(e, gun, fire + 0.26), ['AimFire', 9]);
    e.age += 0.31;
    assert.deepEqual(soldierPose(e, gun, fire + 0.31), ['AimFire', 0]);
  }
  gun.suppressed = 0.4;
  assert.equal(soldierPose(e, gun, 11.34)[0], 'Idle');
});

test('the empty magazine leaves room for recoil and seats the replacement on the sound cue', () => {
  const { e, gun } = guard();
  gun.fired = 20;
  gun.reloading = true;
  e.status = 'idle';
  const sample = (cool: number) => {
    e.cool = cool;
    return soldierPose(e, gun, 21.7 - cool);
  };
  assert.deepEqual(sample(1.7), ['AimFire', 1]);
  assert.deepEqual(sample(1.56), ['Reload', 0]);
  assert.deepEqual(sample(0.49601), ['Reload', 25]);
  assert.deepEqual(sample(0.496), ['Reload', 26]);
  assert.deepEqual(sample(0), ['Reload', 35]);
});

test('the final shot settles into the twelve native Lower cels without an extra trigger delay', () => {
  const { e, gun } = guard();
  gun.fired = 31;
  e.status = 'idle';
  assert.deepEqual(soldierPose(e, gun, 31.299), ['AimFire', 9]);
  for (let i = 0; i < 12; i++) assert.deepEqual(soldierPose(e, gun, 31.3 + i * 0.02), ['Raise', 11 - i]);
  assert.equal(soldierPose(e, gun, 31.54)[0], 'Idle');
});

test('a guard can turn back to the patrol while the tracer keeps the original firing row', () => {
  const { e, gun } = guard();
  e.x = e.z = 0;
  e.status = 'walk';
  gun.aim = [0, 1, -24];
  gun.tracer = [0, 1, -43];
  gun.fired = 1;
  gun.heading = Math.PI / 2;
  const g = {
    cam: { x: 0, y: 1, z: 0, yaw: 0 },
    tile: (...args: unknown[]) => assert.equal((args[5] as number[])[0], 2 / 8),
    rod: () => {},
  } as unknown as G;
  const rows: number[] = [];
  drawSoldier(g, e, gun, 1.15, 0, true, undefined, undefined, {
    socket(gun, clip, dir, step, index) {
      assert.deepEqual([gun, clip, step, index], ['Dorset', 'AimFire', -1, 1]);
      rows.push(dir);
      return [55, 20];
    },
  });
  assert.deepEqual(rows, [4]);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  const packed = inflateSync(readFileSync(join(stage, ART['mission/crew/field'][0])));
  const rig = fieldAtlas(new Uint8Array(packed).buffer);
  test('Sentry shots leave the authored barrel and the light tracks recoil in every direction', () => {
    const { e, gun } = guard();
    e.x = e.z = 0;
    gun.aim = gun.tracer = [0, 1, -24];
    gun.facing = 0;
    gun.fired = 10;
    const unit = 1.85 / 60;
    const { ms, fires } = rig.clip('Dorset', 'AimFire');
    assert.deepEqual(fires, [1]);
    for (let dir = 0; dir < 8; dir++) {
      const yaw = ((dir - 4) * Math.PI) / 4;
      const point = (frame: number) => {
        const [u, v] = rig.socket('Dorset', 'AimFire', dir, -1, frame);
        const side = (u - 47.5) * unit;
        return [Math.cos(yaw) * side, (71.5 - v) * unit, Math.sin(yaw) * side];
      };
      const lights: number[][] = [];
      const origins: Point[] = [];
      const g = {
        cam: { x: 0, y: 1, z: 0, yaw },
        tile: () => {},
        rod: (from: Point) => origins.push(from),
        glow: (x: number, y: number, z: number) => lights.push([x, y, z]),
      } as unknown as G;
      drawSoldier(g, e, gun, 10 + ms[1]! / 1000, 0, true, undefined, undefined, rig);
      assert.deepEqual(origins, [point(1)]);
      assert.deepEqual(lights, [point(2)]);
    }
  });
}

test('feet follow travel rather than render time and adopt the lasting limp', () => {
  const { e, gun } = guard();
  e.status = 'walk';
  gun.step = (40 * 1.85) / 60;
  assert.deepEqual(soldierPose(e, gun, 0), ['Sprint', 8]);
  assert.deepEqual(soldierPose(e, gun, 20), ['Sprint', 8]);
  gun.fired = 19.85;
  assert.deepEqual(soldierPose(e, gun, 20), ['Sprint', 8]);
  e.limp = true;
  gun.step = (18 * 1.85) / 60;
  assert.deepEqual(soldierPose(e, gun, 20), ['Walk', 6]);
  gun.step *= 2;
  assert.deepEqual(soldierPose(e, gun, 21), ['Walk', 0]);
});

test('a tracer terminates at the actual impact, including a shot blocked by cover', () => {
  const rods: [Point, Point][] = [];
  let lights = 0;
  const g = {
    cam: { x: 0, y: 1, z: 0 },
    rod: (a: Point, b: Point) => rods.push([a, b]),
    glow: () => lights++,
  } as unknown as G;
  const origin: Point = [0, 1, -10];
  const end: Point = [0, 1, -3];
  rifleTrail(g, origin, end, 0.078, true);
  assert.equal(lights, 1);
  assert.equal(rods.length, 1);
  const [from, to] = rods[0]!;
  assert.deepEqual(to, end);
  assert.ok(from[2] > origin[2] && from[2] < end[2]);
  rifleTrail(g, origin, end, 0.12, false);
  rifleTrail(g, origin, origin, 0.06, false);
  rifleTrail(g, origin, end, -0.03, false);
  assert.equal(rods.length, 1);
});
