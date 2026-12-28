import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Model } from '../../client/src/mission/render/g.ts';
import { distanceRig } from '../../client/src/mission/vehicles/vehicleLod.ts';
import { convoyCar, convoyCell } from './convoy.ts';
import type { Unit } from './skirmish.ts';

const unit: Unit = {
  id: 29,
  kind: 'panther',
  team: 0,
  x: 0,
  z: 0,
  yaw: 0,
  aim: 1.12,
  pitch: -0.09,
  speed: 5,
  travel: 30,
  steer: 0.6,
  left: 28,
  right: 32,
  roll: 0,
  slope: 0,
  hp: 90,
  maxHp: 100,
  fired: 1,
  struck: -1,
  flash: 0,
  death: -1,
};

test('travel, gun traverse, steering and health reach the production Panther rig without inventing an idle shot', () => {
  const car = convoyCar(unit, [20, 0, 1], 0.72, () => 0, 1, 1.04);
  assert.equal(car.yaw, 0.72);
  assert.equal(car.turret.yaw, unit.aim + 0.72);
  assert.equal(car.turret.pitch, unit.pitch);
  assert.equal(car.left, 28);
  assert.equal(car.right, 32);
  assert.equal(car.steer, 0.6);
  assert.equal(car.turret.fired, 1);
  assert.equal(car.roam?.springs.length, 4);
  assert.ok(car.roam.dirt > convoyCar(unit, [20, 0, 1], 0.72, () => 0, 0, 1.04).roam!.dirt);
  assert.equal(convoyCar({ ...unit, fired: -1 }, [20, 0, 1], 0.72, () => 0, 0, 1.04).turret.fired, null);
});

test('ten individual track rollers meet the road and a knocked-out Meerkat loses its crew and firing light', () => {
  const dead = convoyCar(
    { ...unit, kind: 'meerkat', hp: 0, death: 2 },
    [0, 0, 0],
    0,
    (x, z) => (x > 1 && z < -1 ? 0.08 : 0),
    1,
    3,
  );
  assert.equal(dead.roam!.springs.length, 10);
  assert.equal(dead.roam!.springs[1], 0.08);
  assert.equal(dead.roam!.springs[0], 0);
  assert.equal(dead.wrecked, 2);
  assert.equal(dead.turret.fired, null);
  assert.equal(dead.running, false);
  assert.equal(dead.roam!.crew, 0);
  assert.equal(dead.speed, 0);
});

test('standing, all seven walking frames, recoil and falling stay in the eight-heading sheet', () => {
  const walk = { ...unit, fired: -1 };
  assert.equal(convoyCell({ ...walk, speed: 0 }, 1), 11);
  assert.equal(convoyCell(unit, 1.01), 7);
  assert.equal(convoyCell(unit, 1.14), 10);
  const poses = new Set(Array.from({ length: 111 }, (_, i) => convoyCell({ ...walk, travel: i / 100 }, 50)));
  assert.deepEqual([...poses], [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(convoyCell({ ...unit, death: 1 }, 1.01), 15);
  assert.equal(convoyCell({ ...unit, death: 1 }, 70), 20);
});

test('distance copies retain the texture, UVs and colours, remove collapsed triangles and leave close meshes alone', () => {
  const texture = {} as OffscreenCanvas;
  const vertex = (x: number, y: number, u: number) => [x, y, 0, 0.5, 0.4, 0.9, u, 0];
  const hull: Model = {
    texture,
    vertices: new Float32Array([
      ...vertex(0, 0, 0),
      ...vertex(1, 0, 1),
      ...vertex(0, 1, 0),
      ...vertex(0, 0, 1),
      ...vertex(0.02, 0, 0),
      ...vertex(0.04, 0, 0),
    ]),
  };
  const reduced = distanceRig({ hull }, 0.14).hull;
  assert.equal(reduced.texture, texture);
  assert.equal(reduced.vertices.length, 24);
  assert.equal(hull.vertices.length, 48);
  assert.equal(hull.vertices[0], 0);
  for (let i = 0; i < 24; i++) if (i % 8 > 2) assert.equal(reduced.vertices[i], hull.vertices[i]);
});
