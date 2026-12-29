import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cargoOrder,
  fitAt,
  firstFit,
  footprint,
  moveCargo,
  occupied,
  salvage,
  validGrid,
  type CargoSlot,
} from './cargo.ts';

const gun: CargoSlot = { kind: 'weapon', tier: 4, count: 1, id: 'g1', x: 0, y: 0, variant: 4, locked: true };
const coins: CargoSlot = { kind: 'credits', tier: 0, count: 100, id: 'c', x: 1, y: 4 };
const grids = { vessel: { width: 10, height: 12, items: [gun] }, pack: { width: 3, height: 5, items: [coins] } };
const move = { from: 'vessel', to: 'pack', item: 'g1', x: 0, y: 0, turned: true };

test('a drag preserves the roll, rejects overlaps, stale serials and invalid targets, and commits both ends together', () => {
  const before = structuredClone(grids);
  for (const change of [
    {},
    { x: -1 },
    { x: 0.5 },
    { x: 2 },
    { x: NaN },
    { y: 1 },
    { item: 'g3' },
    { to: '__proto__' },
    { from: 'constructor' },
    { turned: false },
  ]) {
    assert.equal(moveCargo(grids, { ...move, ...change }), null);
  }
  const target = { ...grids, pack: { ...grids.pack, items: [{ ...coins, x: 2 }] } };
  assert.deepEqual(firstFit(target.pack, gun), { ...gun, turned: true });
  const result = moveCargo(target, move)!;
  assert.equal(result['vessel']!.items.length, 0);
  assert.deepEqual(result['pack']!.items[1], { ...gun, turned: true });
  assert.equal(occupied(result['pack']!), 11);
  assert.equal(moveCargo(result, move), null);
  assert.deepEqual(grids, before);
  assert.equal(target.pack.items.length, 1);
  assert.deepEqual(salvage(gun), [10, 3, 1]);
  assert.deepEqual(salvage(coins), [1, 0, 0]);
});

test('only a placement is accepted over the desk. Clients cannot mint a count, perk, dimension or value', () => {
  const order = { action: 'move', ...move };
  assert.deepEqual(cargoOrder({ ...order, width: 1, tier: 9, count: 30 }), order);
  for (const bad of [
    null,
    [],
    { ...order, x: -1 },
    { ...order, x: 0.5 },
    { ...order, turned: 'false' },
    { ...order, item: '' },
    { ...order, action: 'issue' },
  ]) {
    assert.equal(cargoOrder(bad), null);
  }
  assert.equal(validGrid({ ...grids.vessel, items: [gun, { ...gun, x: 5 }] }), false);
  assert.equal(validGrid({ ...grids.vessel, items: [gun, { ...gun, id: 'g2' }] }), false);
  assert.equal(validGrid({ ...grids.vessel, items: [gun, { ...gun, id: 'g2', x: 5 }] }), true);
});

test('packing agrees with the footprint of all ten frames in either orientation, including rack boundaries', () => {
  for (let variant = 0; variant < 10; variant++)
    for (const turned of [false, true]) {
      const item = { ...gun, variant, turned };
      const { width, height } = footprint(item, turned);
      const pack = { width, height, items: [] };
      assert.deepEqual(firstFit(pack, item), item);
      assert.deepEqual(
        moveCargo({ pack: { ...pack, items: [item] } }, { ...move, from: 'pack', turned })!['pack']!.items,
        [item],
      );
      assert.equal(firstFit({ ...pack, height: height - 1 }, item), null);
    }
  const shelves = {
    width: 5,
    height: 24,
    items: Array.from({ length: 55 }, (_unused, i) => ({ ...coins, id: String(i), x: i % 5, y: Math.floor(i / 5) })),
  };
  assert.equal(firstFit(shelves, gun)?.y, 11);
});

test('a tap keeps the chosen cell under the item, including rotations and moves across its old footprint', () => {
  const grid = { width: 5, height: 5, items: [gun] };
  assert.deepEqual(fitAt(grid, gun, 4, 2, true), { x: 0, y: 2, turned: false });
  assert.deepEqual(fitAt(grid, gun, 2, 1, true), { x: 0, y: 1, turned: false });
  assert.deepEqual(fitAt({ width: 2, height: 5, items: [] }, gun, 1, 4, false), { x: 0, y: 0, turned: true });
  assert.equal(fitAt(grid, coins, 2, 0, false), null);
  assert.equal(fitAt(grid, coins, 5, 0, false), null);
  assert.equal(fitAt(grid, coins, 0, -1, false), null);
});

test('locked items can be recovered and stowed, but cannot be left in a field source', () => {
  const loaded = grids.vessel,
    empty = { ...loaded, items: [] };
  const order = { from: 'pack', to: 'source', item: gun.id, x: 0, y: 0, turned: false };
  assert.equal(moveCargo({ pack: loaded, source: empty }, order), null);
  assert.ok(moveCargo({ pack: loaded, vessel: empty }, { ...order, to: 'vessel' }));
  assert.ok(moveCargo({ pack: empty, source: loaded }, { ...order, from: 'source', to: 'pack' }));
  for (const changes of [{ locked: 1 }, { kind: 'unknown' }, { kind: 'frag', count: 65536 }, { count: 2 ** 32 }]) {
    assert.ok(!validGrid({ ...loaded, items: [{ ...coins, ...changes } as CargoSlot] }));
  }
});

test('locked Credits keep their full count on recovery past the supply limit', () => {
  const pack = { ...grids.pack, items: [] };
  assert.ok(validGrid({ ...pack, items: [{ ...coins, kind: 'frag', count: 65535 }] }));
  for (const count of [65536, 2 ** 32 - 1]) {
    const stack = { ...coins, count, locked: true };
    const source = { ...pack, items: [stack] };
    assert.ok(validGrid(source));
    const order = { from: 'source', to: 'pack', item: stack.id, x: 0, y: 0, turned: false };
    const result = moveCargo({ pack, source }, order)!;
    assert.deepEqual(result['source']!.items, []);
    assert.ok(validGrid(result['pack']!));
    assert.deepEqual(result['pack']!.items, [{ ...stack, x: 0, y: 0, turned: false }]);
    assert.equal(moveCargo(result, { ...order, from: 'pack', to: 'source' }), null);
  }
});
