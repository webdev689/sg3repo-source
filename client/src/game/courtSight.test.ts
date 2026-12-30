import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { courtSight, courtObstructed } from '../gpu/courtSight.ts';
import { avenues, expandCourt } from '../gpu/districts.ts';
import { shipName, shuttleName, type City, type Part } from '../gpu/raumData.ts';
import { clear, goals, CourtGuide } from './courtGuide.ts';
import { blocked } from './commanderPlates.ts';
import { CourtCrowd } from './courtCrowd.ts';
import { canAddress, courtResident } from './courtResidents.ts';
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

test('The sight grid covers the new outer edge from both directions', () => {
  const posts = wall(3.4);
  for (let i = 2; i < posts.length; i += 12) posts[i] = -80;
  const sight = courtSight(city({ ...part('outer'), min: [-2, 0, -80], max: [2, 3.4, -80] }), [posts]);
  assert.equal(courtObstructed(sight, 0, -76, 0, -82), true);
  assert.equal(courtObstructed(sight, 0, -82, 0, -76), true);
  assert.equal(courtObstructed(sight, 3, -82, 3, -76), false);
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
    // Compare the original concourse with the playable result on a quarter-metre grid.
    const squares = () => {
      let count = 0;
      for (let x = -25; x <= 25; x += 0.25)
        for (let z = -24; z <= 24; z += 0.25) if (clear(scene.blocks, x, z)) count++;
      return count;
    };
    const oldFloor = squares();
    const lookout = scene.parts.find(({ id }) => id === 'Lookout')!;
    const original = vertices.slice(lookout.first * 12, (lookout.first + lookout.count) * 12);
    const halls = avenues.map(({ faction }) => scene.parts.find((part) => part.id === faction)!.count);
    const merged = expandCourt(scene, vertices, () => [0, 0, 1, 1]);
    // The radios stay at the entrance. The posts and rails translate intact to
    // the new edge, including every vertex, normal, colour, UV and material.
    for (let i = 2; i < original.length; i += 12) if (original[i]! < -25) original[i] = original[i]! - (83.5 - 25.57);
    assert.deepEqual(merged.subarray(lookout.first * 12, (lookout.first + lookout.count) * 12), original);
    assert.ok(lookout.min[2] < -83.5);
    // Keep the first 72 metres across and 56 metres out clear to the skyline.
    // This catches a wall or bridge even if it has no walking collider.
    const minimum = (j: number) => Math.min(merged[j]!, merged[j + 12]!, merged[j + 24]!);
    const maximum = (j: number) => Math.max(merged[j]!, merged[j + 12]!, merged[j + 24]!);
    for (const piece of scene.parts) {
      if (piece.track.length || piece.id === shipName || piece.id === shuttleName || piece.min[2] > -82) continue;
      for (let i = piece.first * 12; i < (piece.first + piece.count) * 12; i += 36) {
        if (minimum(i + 2) >= -82 || maximum(i + 2) <= -138 || minimum(i) >= 36 || maximum(i) <= -36) continue;
        assert.ok(minimum(i + 1) > 1.65 || maximum(i + 1) < 1.65, piece.id + ' obscures the horizon');
      }
    }
    const added = (squares() - oldFloor) / 16;
    assert.ok(added > 300, 'Keep the walkable plaza clear of all four workshops.');
    const guide = new CourtGuide((x, z) => clear(scene.blocks, x, z));
    for (const [index, { faction }] of avenues.entries()) {
      const hall = scene.parts.find((part) => part.id === faction)!;
      assert.equal(hall.count, halls[index], 'preserve every triangle of ' + faction);
      assert.ok(Math.min(Math.abs(hall.min[2]), Math.abs(hall.max[2])) >= 59.99);
      const { x, z } = goals[index]!;
      assert.ok(guide.follow({ x: 0, z: 20, yaw: 0 }, index)?.distance);
      assert.equal(guide.follow({ x, z: Math.sign(z) * 41, yaw: 0 }, index)?.arrived, false);
      assert.ok(guide.follow({ x, z, yaw: 0 }, index)?.arrived);
      // Only the southwest storefront remains. Test both sides of its boundary,
      // including the 34 cm walking clearance and the unobstructed rear lane.
      for (const edge of [15.5, 19, 20.5])
        assert.equal(clear(scene.blocks, Math.sign(x) * edge, Math.sign(z) * 5.5), index !== 2, faction + ' shop wall');
      for (const edge of [21, 23, 24.85])
        for (let depth = 0; depth <= (edge === 21 ? 5.625 : 6.25); depth += 0.125)
          assert.ok(clear(scene.blocks, Math.sign(x) * edge, Math.sign(z) * depth), faction + ' delivery lane');
      for (let depth = 6.125; depth <= 21; depth += 0.125) {
        for (const edge of [15.5, 19, 20.5, 24.85])
          assert.ok(clear(scene.blocks, Math.sign(x) * edge, Math.sign(z) * depth), faction + ' plaza');
      }
      assert.ok(!clear(scene.blocks, Math.sign(x) * 21.82, Math.sign(z) * 13), 'bench seat');
      for (let depth = 22; depth <= 64; depth += 0.125)
        assert.ok(clear(scene.blocks, x, Math.sign(z) * depth), faction + ' full lane');
    }
    // Half-metre flood from Arrivals. Walk each edge at the same clearance as the game.
    const reached = new Set<string>();
    const queue: [number, number][] = [[0, 20]];
    reached.add('0/20');
    for (const [x, z] of queue) {
      for (const [stepX, stepZ] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ] as const) {
        const nextX = x + stepX,
          nextZ = z + stepZ,
          key = nextX + '/' + nextZ;
        if (
          reached.has(key) ||
          !clear(scene.blocks, nextX, nextZ) ||
          !clear(scene.blocks, x + stepX / 2, z + stepZ / 2)
        )
          continue;
        reached.add(key);
        queue.push([nextX, nextZ]);
      }
    }
    for (const point of [
      '0/-22',
      '0/-83',
      '-9/-82',
      '9/-82',
      '8/0',
      '-8/0',
      '-15.5/-41',
      '15.5/-41',
      '-15.5/41',
      '15.5/41',
    ])
      assert.ok(reached.has(point), point);
    const chunks = [
      vertices,
      ...scene.parts
        .filter((part) => part.first * 12 >= vertices.length)
        .map(({ first, count }) => merged.subarray(first * 12, (first + count) * 12)),
    ];
    assert.equal(
      chunks.reduce((sum, chunk) => sum + chunk.length, 0),
      merged.length,
    );
    const sight = courtSight(scene, chunks);
    for (const x of [-2, 0, 2]) assert.equal(courtObstructed(sight, x, -22, x, -83), false, 'open approach');
    for (const x of [-12, 12])
      for (const z of [-39.5, -48])
        assert.equal(courtObstructed(sight, 0, z, x, z), false, 'open loading bays along the bridge');
    assert.equal(clear(scene.blocks, -9.07, -79), false, 'viewer');
    assert.equal(clear(scene.blocks, -8, -79), true, 'approach to the eyepiece');
    const staff = scene.people.filter((person) => /^(vendor-atelier|envoy-[0-3])$/.test(person.id));
    assert.equal(staff.length, 5);
    assert.deepEqual(
      staff
        .filter(({ id }) => id.startsWith('vendor-'))
        .map(({ id }) => id)
        .sort(),
      ['vendor-atelier'],
    );
    const actors = scene.people.map(courtResident);
    const medic = actors.find((person) => person.id === 'square-medic')!;
    const [sellerX, sellerZ] = staff.find((person) => person.id === 'vendor-atelier')!.track[0]!;
    const [callerX, callerZ, heading] = medic.track.find((pose) => pose[3] === 'talk')!;
    assert.equal(
      courtObstructed(sight, callerX, callerZ, sellerX, sellerZ),
      false,
      'medic calls through the Atelier opening',
    );
    assert.ok(Math.cos(heading - Math.atan2(sellerX - callerX, sellerZ - callerZ)) > 0.96);
    assert.deepEqual(
      actors.filter(canAddress).map(({ id }) => id),
      staff.map(({ id }) => id),
    );
    for (const index of avenues.keys()) {
      const entrance = { x: index % 2 ? 15.5 : -15.5, z: index < 2 ? -20.65 : 20.65 };
      const crowd = new CourtCrowd({ ...scene, people: actors });
      crowd.sample(64, sight, entrance);
      const guards = crowd
        .sample(64.8, sight, entrance)
        .filter(({ person, pose }) => person.id.endsWith('-gate') && pose.action === 'salute');
      assert.deepEqual(
        guards.map(({ person }) => person.id),
        ['detail-' + index + '-gate'],
      );
    }
    for (const person of staff) {
      const [x, z] = person.track[0]!;
      const isEnvoy = person.id.startsWith('envoy-');
      const approach = isEnvoy ? goals[Number(person.id.at(-1))]! : { x: x - 2.6 * Math.sign(x), z };
      assert.equal(Math.abs(z) > 65, isEnvoy);
      assert.ok(Math.hypot(approach.x - x, approach.z - z) < 3.9);
      assert.ok(clear(scene.blocks, approach.x, approach.z), person.id);
      assert.ok(
        reached.has(Math.round(approach.x * 2) / 2 + '/' + Math.round(approach.z * 2) / 2),
        person.id + ' is reachable',
      );
      assert.ok(!clear(scene.blocks, x, z), person.id + ' stays behind the counter');
      assert.equal(courtObstructed(sight, approach.x, approach.z, x, z), false, person.id);
      if (isEnvoy)
        for (const offset of [-0.75, 0.75])
          assert.equal(courtObstructed(sight, approach.x + offset, approach.z, x, z), false, person.id);
      assert.ok(person.track.every((sample) => Math.hypot(sample[0] - x, sample[1] - z) < 0.05));
    }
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
else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });
