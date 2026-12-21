import assert from 'node:assert/strict';
import { test } from 'node:test';
import { envoyApproach, relocateWorkshop } from './districtAlley.ts';
import { avenues } from './districts.ts';
import type { City, Part } from './raumData.ts';
import { position } from './raumData.ts';

test('an entire workshop turns with its original counter, operator, equipment, lights and plants', () => {
  for (const [index, { faction }] of avenues.entries()) {
    const side = index % 2 ? 1 : -1;
    const along = index < 2 ? -1 : 1;
    const hall: Part = {
      id: faction,
      first: 0,
      count: 3,
      min: [19 * side - 3, 0, 13 * along - 4],
      max: [19 * side + 3, 9, 13 * along + 4],
      track: [],
    };
    const arm: Part = {
      id: faction + ' / actuator',
      first: 3,
      count: 1,
      min: [0, 0, 0],
      max: [1, 1, 1],
      track: [
        [19 * side, 2, 13 * along, 0],
        [19 * side, 3, 13 * along, 0.4],
      ],
    };
    const name = 'envoy-' + index;
    const city: City = {
      parts: [hall, arm],
      tex: {},
      movers: [],
      lights: [[[19 * side, 2, 13 * along], 4, [1, 1, 1], 1, null]],
      glows: [[[19 * side, 2, 13 * along], 2, [1, 1, 1], 1, arm.id]],
      flora: [[19 * side, 0, 13 * along, 1, 1, 'fern.0']],
      people: [
        {
          id: name,
          name,
          outfit: 2,
          role: faction,
          lines: ['Welcome.'],
          track: [[19 * side, 13 * along, (-side * Math.PI) / 2, 'read', 1]],
        },
      ],
      blocks: [
        { x: 19 * side, z: 13 * along, w: 4, d: 2, c: 0, s: 1 },
        { x: 16 * side, z: 2.86 * along, w: 3, d: 3, c: 1, s: 0 },
      ],
      cutData: { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' },
    };
    const vert = (x: number, y: number, z: number) => [x, y, z, -side, 0, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 12];
    const mesh = new Float32Array([
      ...vert(19 * side, 2, 13 * along),
      ...vert(19 * side, 2, 13 * along + 1),
      ...vert(19 * side, 3, 13 * along),
      ...vert(1, 0, 0),
    ]);
    const original = mesh.slice();
    relocateWorkshop(city, mesh, index, faction);
    const centre = side * 15.5,
      desk = along * 66.6;
    assert.deepEqual(hall.min, [centre - 4, 0, Number((desk - 3).toFixed(2))]);
    assert.deepEqual(hall.max, [centre + 4, 9, Number((desk + 3).toFixed(2))]);
    assert.deepEqual(mesh.slice(36), original.slice(36), 'keep moving mesh local to its own actuator');
    assert.deepEqual(mesh.slice(6, 12), original.slice(6, 12), 'retain original signage and materials');
    assert.equal(mesh[5], -along);
    assert.equal(mesh[0], centre);
    assert.ok(Math.abs(mesh[2]! - desk) < 0.0001);
    const tip = position([...arm.track[0]!, 0, 0], [0, 0, 1]);
    assert.equal(tip[0], mesh[12]);
    assert.ok(Math.abs(tip[2] - mesh[14]!) < 0.0001);
    assert.ok(Math.abs(arm.track[1]![3] - arm.track[0]![3] - 0.4) < 1e-6);
    assert.deepEqual(city.lights[0]![0], [centre, 2, desk]);
    assert.deepEqual(city.glows[0]![0], [19 * side, 2, 13 * along], 'attached effects inherit the parent turn once');
    assert.deepEqual(city.flora[0]!.slice(0, 3), [centre, 0, desk]);
    const [x, z, yaw, clip, age] = city.people[0]!.track[0]!;
    assert.deepEqual([x, z, clip, age], [centre, desk, 'read', 1]);
    assert.equal(Math.cos(yaw), -along);
    assert.deepEqual(envoyApproach(index), { x: centre, z: along * 64 });
    assert.equal(city.blocks[0]!.z, desk);
    assert.equal(Math.abs(city.blocks[0]!.c), 1);
    assert.equal(city.blocks[1]!.x, 16 * side);
  }
});
