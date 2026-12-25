import assert from 'node:assert/strict';
import { test } from 'node:test';
import { built } from './fittings.ts';
import { type Group, VERTEX_BYTES } from './frame.ts';
import { hangarPieces } from './hangarPieces.ts';
import { hullPieces } from './hullPieces.ts';
import { type Bake, HANGAR, Kit, SPACE } from './kit.ts';

const SIZE = [1000, 500] as const;
/** Every tile, 100 pixels in from the sheet's corner and 64 across. */
const tiles = new Proxy({}, { get: () => ({ x: 100, y: 100, w: 64, h: 64 }) });

/** The vertices `draw` makes: where each stands, where in the sheet, of its pixels, and its light. */
function vertices(draw: (kit: Kit) => void, bake: Bake) {
  const kit = new Kit({ size: SIZE, tiles }, bake);
  draw(kit);
  const view = new DataView(kit.finish());
  return Array.from({ length: view.byteLength / VERTEX_BYTES }, (_none, index) => {
    const byte = index * VERTEX_BYTES;
    return {
      at: [0, 4, 8].map((axis) => view.getFloat32(byte + axis, true)) as [number, number, number],
      sheet: [0, 1].map((axis) => (view.getUint16(byte + 12 + axis * 2, true) / 65535) * SIZE[axis]!),
      light: [16, 17, 18].map((ink) => view.getUint8(byte + ink)),
      glow: view.getUint8(byte + 19),
    };
  });
}

test('each level of each module has a piece of its own, unlike any other', () => {
  const kinds = hullPieces.map(({ slot, tier }) => `${slot} ${tier}`);
  assert.deepEqual(kinds, ['bays 2', 'bays 3', 'drives 2', 'drives 3', 'bridge 2', 'bridge 3']);
  assert.deepEqual(
    hangarPieces.map(({ slot, tier }) => `${slot} ${tier}`),
    ['bays 2', 'bays 3'],
  );
});

test('a piece keeps to its tiles, is lit, and stands where its pictures reach', () => {
  for (const { name, draw } of hullPieces) {
    const all = vertices(draw, SPACE);
    assert.ok(all.length > 600 && all.length < 40_000, `${name} is ${all.length} vertices`);
    for (const { at, sheet, light, glow } of all) {
      assert.ok(Math.hypot(at[0], at[1], at[2]) < 9.8, `${name} reaches ${at.join()}`);
      for (const place of sheet) assert.ok(place > 99.9 && place < 164.1, `${name} reads its sheet at ${place}`);
      assert.ok(glow === 255 || (glow === 0 && Math.max(...light) > 30), `${name} has an unlit face`);
    }
  }
});

test('the hangar’s pieces stand in the hangar, clear of the vehicles on its lifts', () => {
  for (const { name, draw } of hangarPieces)
    for (const { at } of vertices(draw, HANGAR)) {
      const [x, y, z] = at;
      assert.ok(Math.abs(x) < 8 && y > -4.2 && y < 3.1 && z > 21 && z < 31.3, `${name} reaches ${at.join()}`);
      assert.ok(Math.abs(x) > 5.4 || y > -0.3, `${name} is in a vehicle’s way at ${at.join()}`);
    }
});

test('a built piece is a part of the ship, in the ship’s own zone, darker where another stands close', () => {
  const group: Group = { name: 'Hull', slot: 'fixed', tier: 0, zone: 'Hull', first: 0, count: 3 };
  const ship = { groups: [group], buffer: new ArrayBuffer(3 * VERTEX_BYTES), atlas: { size: SIZE, tiles } };
  const slab = (kit: Kit) => kit.block([0, 0, 0], [1, 1, 1], 'plate', 0.05);
  const { groups, buffer } = built(ship, [{ name: 'Slab', slot: 'bays', tier: 2, draw: slab }], SPACE);
  const added = groups[1]!;
  assert.deepEqual([added.slot, added.tier, added.zone, added.first], ['bays', 2, 'Hull', 3]);
  assert.equal(buffer.byteLength, (3 + added.count) * VERTEX_BYTES);
  const top = (draw: (kit: Kit) => void) =>
    Math.max(...vertices(draw, SPACE).flatMap(({ at, light }) => (Math.abs(at[1] - 0.5) < 1e-6 ? light : [])));
  const covered = (kit: Kit) => (slab(kit), kit.block([0, 0.8, 0], [2, 0.2, 2], 'plate'));
  assert.ok(top(covered) < top(slab), 'the lid’s shade falls on the slab');
});
