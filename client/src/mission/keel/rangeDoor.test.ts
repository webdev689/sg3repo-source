import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Group, shown, VERTEX_BYTES } from './frame.ts';
import { deckPieces } from './hangarPieces.ts';
import { HANGAR } from './kit.ts';
import { rangeDoor, RANGE_DOOR } from './rangeDoor.ts';
import { built } from './fittings.ts';
import { tiersOf } from '../../platform/vesselModules.ts';

test('the marked interlock is built into the existing port airlock, opposite Crew, on every vessel', () => {
  const tiles = new Proxy({}, { get: () => ({ x: 0, y: 0, w: 64, h: 64 }) });
  const atlas = { size: [64, 64], tiles };
  const fitted = deckPieces.filter((piece) => piece === rangeDoor);
  assert.equal(fitted.length, 1);
  const { groups, buffer } = built({ groups: [] as Group[], buffer: new ArrayBuffer(0), atlas }, fitted, HANGAR);
  const group = groups[0]!;
  assert.equal(group.zone, 'passage');
  for (let fit = 0; fit < 64; fit++) assert.ok(shown(group, tiersOf(fit)));
  const { x, low, high, fore, aft, station } = RANGE_DOOR;
  assert.deepEqual(station, { x: -1.281, z: 0.16, reach: 3.24 });
  const view = new DataView(buffer);
  let sign = 0,
    sight = 0;
  for (let at = 0; at < buffer.byteLength; at += VERTEX_BYTES) {
    const u = view.getFloat32(at, true),
      y = view.getFloat32(at + 4, true),
      z = view.getFloat32(at + 8, true);
    assert.ok(y >= low && y <= high && z >= fore && z <= aft);
    // Front faces must clear the old seal (-1.342) without reaching beyond the authored
    // collision. The header plate is the only addition above head height.
    const central = Math.abs(z - station.z) <= 0.47;
    assert.ok(u <= (central ? -1.262 : -1.398) + 1e-6 || (u <= x + 1e-6 && y > 2.1));
    if (view.getUint8(at + 19) !== 255 || u < -1.341) continue;
    if (y > 2.2) sign++;
    else if (central) sight++;
  }
  assert.ok(sign > 500 && sight > 250);
});

test('a touch on the recessed reader still passes through the interlock plane on approach', () => {
  const { station, fore, aft, low, high } = RANGE_DOOR;
  // Front corners of screenData and keys on the Keel's original airlock interlock.
  for (const x of [-0.8, 0])
    for (const z of [-2.6, 0, 1.8]) {
      assert.ok(Math.hypot(x - station.x, z - station.z) < station.reach);
      const along = (station.x - x) / (-1.443 - x);
      for (const edge of [-1.896, -1.495]) {
        const at = z + (edge - z) * along;
        assert.ok(at >= fore && at <= aft);
      }
      for (const edge of [1.413, 1.926]) {
        const at = 1.61 + (edge - 1.61) * along;
        assert.ok(at >= low && at <= high);
      }
    }
});
