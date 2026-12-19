import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { courtSight, courtObstructed } from '../gpu/courtSight.ts';
import { expandCourt } from '../gpu/districts.ts';
import { shipName, shuttleName, type City, type Part } from '../gpu/raumData.ts';
import { blocked } from './commanderPlates.ts';
import { lens } from '../gpu/raumPath.ts';

function wall(height: number, material = 0, slope = 0) {
  const data = new Float32Array(72);
  for (const [index, x] of [-2, 2, 2, -2, 2, -2].entries()) {
    data[index * 12] = x;
    data[index * 12 + 1] = [2, 4, 5].includes(index) ? height : 0;
    data[index * 12 + 2] = -6 + x * slope;
    data[index * 12 + 11] = material;
  }
  return data;
}
function part(id: string, first = 0): Part {
  return { id, first, count: 6, min: [-2, 0, -8], max: [2, 5, -4], track: [] };
}
function city(...parts: Part[]) {
  return { parts } as City;
}
test('Standing sight clears a curb, counter, alpha cutouts, vehicles and the cinematic ships', () => {
  const parts = [
    part('planter'),
    part('counter', 6),
    part('sign', 12),
    part('vehicle', 18),
    part(shipName, 24),
    part(shuttleName, 30),
  ];
  parts[3]!.track.push([0, 0, 0, 0]);
  const sight = courtSight(city(...parts), [wall(0.2), wall(1.5), wall(4, 12), wall(4), wall(4), wall(4)]);
  assert.equal(sight.length, 0);
  assert.equal(courtObstructed(sight, 0, 0, 0, -12), false);
  assert.equal(courtObstructed([], 0, 0, 0, -12), undefined);
});

test('A diagonal facade blocks both ways, including across a grid boundary and through the shared edge', () => {
  const sight = courtSight(city(part('low'), part('district', 6)), [wall(0.4), wall(3.5, 0, 1)]);
  assert.equal(sight.length, 2);
  for (const x of [-1.99, -1, 0, 1, 1.99]) {
    assert.ok(courtObstructed(sight, x, 4, x, -15));
    assert.ok(courtObstructed(sight, x, -15, x, 4));
  }
  assert.equal(courtObstructed(sight, 2.01, 0, 2.01, -12), false);
  assert.equal(courtObstructed(sight, 0, 0, 0, -5), false);
  assert.equal(courtObstructed(sight, 0, -9, 0, -12), false);
});

test('Indexed and ordinary rotated-segment tests agree across changing viewpoints', () => {
  const sight = courtSight(city(part('facade')), [wall(4.2, 0, -0.37)]);
  const brute = sight.slice();
  for (let i = 0; i < 500; i++) {
    const view = lens([Math.cos(i) * 7, 1.65, Math.sin(i) * 7 - 6], 0, 0, 0, 1);
    const peer = { id: 'p', name: 'P', level: 1, x: Math.sin(3.2 * i) * 9, z: Math.cos(3.2 * i) * 9 - 6 };
    assert.equal(courtObstructed(sight, view.eye[0], view.eye[2], peer.x, peer.z), blocked(view, peer, brute));
  }
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage)
  test('Staged city keeps the three arrival sightlines and four open gateways clear', () => {
    const file = gunzipSync(readFileSync(join(stage, 'homecoming', 'scene.bin')));
    const length = file.readUInt32LE();
    const scene = JSON.parse(file.toString('utf8', 4, length + 4)) as City;
    const vertices = new Float32Array(
      file.buffer,
      file.byteOffset + 4 + Math.ceil(length / 4) * 4,
      (file.byteLength - 4 - Math.ceil(length / 4) * 4) / 4,
    );
    const merged = expandCourt(scene, vertices, () => [0, 0, 1, 1]);
    const chunks = [
      vertices,
      ...scene.parts.slice(-4).map(({ first, count }) => merged.subarray(first * 12, (first + count) * 12)),
    ];
    const sight = courtSight(scene, chunks);
    assert.ok(sight.length > 0);
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        assert.equal(courtObstructed(sight, side * 16.4, end * 13, side * 19, end * 13), false);
    for (const x of [-2, 0, 2]) assert.equal(courtObstructed(sight, 0, 20, x, 15), false);
    for (const x of [-15.5, 15.5])
      for (const sign of [-1, 1]) {
        assert.equal(courtObstructed(sight, x, 23 * sign, x, 35 * sign), false);
        assert.equal(courtObstructed(sight, x, 28 * sign, x + 6, 28 * sign), true);
      }
  });
