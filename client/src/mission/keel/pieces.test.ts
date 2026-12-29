import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRIDGE_Z } from '../../platform/vessel.ts';
import { modules, LEVELS, tiersOf, withLevel } from '../../platform/vesselModules.ts';
import { watchStations } from '../../platform/watchStations.ts';
import { built } from './fittings.ts';
import { type Group, VERTEX_BYTES, shown, culled, viewOf } from './frame.ts';
import { deckPieces, hangarPieces } from './hangarPieces.ts';
import { hullPieces } from './hullPieces.ts';
import { type Bake, HANGAR, Kit, SPACE } from './kit.ts';
import { Inspection } from './inspection.ts';
import { pressureDoors } from './pressureDoors.ts';
import { watchPieces } from './watchPieces.ts';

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
  assert.deepEqual(
    kinds,
    modules.flatMap(({ id }) => LEVELS.map((_, index) => id + ' ' + (index + 1))),
  );
  assert.deepEqual(watchPieces.map(({ slot, tier }) => slot + ' ' + tier).sort(), [...kinds].sort());
  for (const part of [...watchPieces, ...pressureDoors, ...hangarPieces])
    assert.equal(deckPieces.filter((p) => p === part).length, 1, part.name);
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

test('the bridge inspection keeps the foredeck and both aerials in frame throughout its drift', () => {
  const parts = hullPieces.filter((piece) => piece.slot === 'bridge');
  const points = parts.flatMap((piece) => {
    const all = vertices(piece.draw, SPACE).map(({ at }) => at);
    if (piece.tier === 2)
      assert.ok(
        all.every(([x, y]) => x < 1.13 && y <= 2.65),
        'the sensor banks stay low',
      );
    if (piece.tier === 3)
      assert.ok(
        all.every(([x, y, z]) => x > -0.05 && y <= 4.03 && Math.abs(z) < 1.61),
        'the command gallery fits around the original tower',
      );
    return all;
  });
  for (const aspect of [0.6, 1, 16 / 9, 3.4]) {
    for (const phase of [-1, 0, 1]) {
      const camera = new Inspection().camera('bridge', ((2 + phase / 2) * Math.PI) / 0.33, aspect, false);
      const view = viewOf(camera, aspect, 1, 0);
      let extent = 0;
      for (const [x, y, z] of points) {
        const project = (i: number) =>
          (x - view[0]!) * view[i]! + (y - view[1]!) * view[i + 1]! + (z - view[2]!) * view[i + 2]!;
        const depth = project(12);
        assert.ok(depth > 0);
        extent = Math.max(
          extent,
          Math.abs((project(4) * view[16]!) / depth),
          Math.abs((project(8) * view[17]!) / depth),
        );
      }
      assert.ok(extent > 0.65 && extent < 0.94, `bridge fills ${extent} at aspect ${aspect}, phase ${phase}`);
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

test('thin lights retain both faces even below the tolerance for a tile boundary', () => {
  const kit = new Kit({ size: SIZE, tiles: { litAmber: { x: 100, y: 100, w: 8, h: 8, metres: 2 } } }, HANGAR);
  kit.lamp([0, 0, 0], [0.35, 0.018, 0.02], 'litAmber');
  const buffer = new DataView(kit.finish());
  const sides = new Set<number>();
  for (let b = 0; b < buffer.byteLength; b += 3 * VERTEX_BYTES) {
    const z = (n: number) => buffer.getFloat32(b + n * VERTEX_BYTES + 8, true);
    if (z(0) === z(1) && z(1) === z(2)) sides.add(Math.sign(z(0)));
  }
  assert.deepEqual([...sides].sort(), [-1, 1]);
});

test('each watch opens with its station, stays in reach and leaves the walk and chart glass clear', () => {
  const ship = { groups: [] as Group[], buffer: new ArrayBuffer(0), atlas: { size: SIZE, tiles } };
  const { groups, buffer } = built(ship, watchPieces, HANGAR);
  const view = new DataView(buffer);
  for (const g of groups) {
    const { name, slot, tier, first, count } = g;
    const module = modules.findIndex(({ id }) => id === slot);
    assert.equal(shown(g, tiersOf(withLevel(63, module, tier - 1))), false, name);
    assert.equal(shown(g, tiersOf(withLevel(0, module, tier))), true, name);
    const station = watchStations.find((s) => s.slot === slot && s.tier === tier);
    if (tier < 3) assert.ok(station, name);
    if (slot === 'bridge') assert.ok(!culled(g, { eye: [0, 1.6, -7], yaw: 0, pitch: 0, hfov: 95 }, 16 / 9), name);
    let reachable = false;
    for (let i = first; i < first + count; i++) {
      const b = i * VERTEX_BYTES;
      const x = view.getFloat32(b, true),
        y = view.getFloat32(b + 4, true),
        z = view.getFloat32(b + 8, true);
      if (slot === 'bridge') {
        assert.ok(Math.hypot(x, z - BRIDGE_Z) < 1.68, name);
        assert.ok(y < 1.03 || Math.abs(x) > 1.3, name);
      } else if (slot === 'bays') assert.ok(z >= 20.6065 && z < 21.5, name);
      else assert.ok(x >= 6.0645 || x <= -5.369, name);
      if (!station || y < 0.94 || y > 1.25) continue;
      const dx = x - station.x,
        dz = z - station.z;
      if (dx * Math.sin(station.yaw) - dz * Math.cos(station.yaw) > 0.5 && Math.hypot(dx, dz) < 0.72) reachable = true;
    }
    if (station) assert.ok(reachable, name);
  }
});

test('lift signs stay above the rail and preserve both complete stencils facing the passage', () => {
  const signs = deckPieces.find(({ name }) => name === 'Lift signs')!;
  const all = vertices(signs.draw, HANGAR);
  assert.equal(signs.slot, 'fixed');
  for (const {
    at: [, y, z],
  } of all)
    assert.ok(y > 3.5 && z < 21);
  for (const side of [-1, 1]) {
    const letters = all.filter(({ at: [x, , z], glow }) => x * side > 0 && Math.abs(z - 20.438) < 0.001 && !glow);
    assert.equal(letters.length, 6);
    for (const {
      at: [x, y],
      sheet: [u, v],
    } of letters) {
      assert.equal(Math.round(u!), x > side * 2.97 ? 100 : 164);
      assert.equal(Math.round(v!), y > 4.14 ? 100 : 164);
    }
  }
});
