import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CargoGrid, type CargoItem, firstFit, validGrid } from '../cargo.ts';
import { STACK_MOST, vessel } from './cargo.ts';
import { crewOf } from './crewForTests.ts';
import { newRoster, storeGun } from './recruitRoster.ts';
import { gunItem, loadAboard, saveGrids, storageOf, stowStock } from './storage.ts';

// The reference packs one item into an immutable snapshot at a time.
function reference(items: CargoItem[]) {
  let grid: CargoGrid = { width: 10, height: 12, items: [] };
  for (const item of items) {
    let slot = firstFit(grid, item);
    if (!slot) {
      grid = { ...grid, height: grid.height + 12 };
      slot = firstFit(grid, item);
    }
    assert.ok(slot);
    grid = { ...grid, items: [...grid.items, slot] };
  }
  return grid;
}

test('300 loose supplies and guns keep first-fit order, rotations and locks across save and inspection', () => {
  const crew = newRoster('Mariner');
  crew.faction = 'Jovian';
  const kinds = ['frag', 'repairTool', 'medkit'] as const;
  crew.itemSerial = 120;
  crew.goods = Array.from({ length: crew.itemSerial }, (_unused, i) => ({
    id: 'i' + (i + 1).toString(36),
    kind: kinds[i % kinds.length]!,
    count: 1,
    tier: 0,
    ...(i % 7 === 0 && { locked: true }),
  }));
  for (let i = 0; i < 180; i++) storeGun(crew, i % 10, 'Veteran');
  const before = structuredClone(crew);
  const expected = reference([...crew.goods, ...crew.guns.map(gunItem)]);
  const grids = storageOf(crew);
  assert.deepEqual(grids[vessel], expected);
  assert.deepEqual(crew, before);
  assert.ok(validGrid(expected));
  saveGrids(crew, grids);
  const normalized = (grid: CargoGrid) => grid.items.map((item) => ({ ...item, turned: !!item.turned }));
  const saved = storageOf(crew)[vessel]!;
  assert.equal(saved.height, expected.height);
  assert.deepEqual(normalized(saved), normalized(expected));
  const last = crew.goods.at(-1)!;
  last.x = last.y = 0;
  assert.throws(() => storageOf(crew), /Invalid cargo manifest/);
});

test('a single unload space is shared by equal pack shapes until a larger footprint needs another rack', () => {
  const crew = crewOf(1).crew();
  const owner = crew.soldiers[0]!.id;
  crew.itemSerial = 122;
  crew.goods = Array.from({ length: 121 }, (_unused, i) => ({
    id: 'i' + (i + 1).toString(36),
    kind: 'frag' as const,
    tier: 0,
    count: 1,
    where: i < 119 ? vessel : owner,
    x: i < 119 ? i % 10 : i - 119,
    y: i < 119 ? Math.floor(i / 10) : 0,
  }));
  assert.equal(storageOf(crew)[vessel]!.height, 12);
  crew.goods.push({
    id: 'i' + crew.itemSerial.toString(36),
    kind: 'medkit',
    tier: 0,
    count: 1,
    where: owner,
    x: 2,
    y: 0,
  });
  assert.equal(storageOf(crew)[vessel]!.height, 24);
});

test('a repeat size still checks whether a packed gun serial already exists in the hold', () => {
  const crew = crewOf(1).crew();
  const owner = crew.soldiers[0]!.id;
  for (const [where, y] of [
    [vessel, 0],
    [owner, 0],
    [owner, 1],
  ] as const) {
    storeGun(crew, 8, 'Sidearm');
    crew.guns.at(-1)!.stowed = { where, x: 0, y };
  }
  assert.equal(storageOf(crew)[vessel]!.height, 12);
  crew.guns.at(-1)!.id = crew.guns.at(-3)!.id;
  assert.equal(storageOf(crew)[vessel]!.height, 24);
});

test('loading and topping up stock preserve old snapshots and rejected loads keep the current grid', () => {
  const grids = storageOf(newRoster('Mariner'));
  const hold = grids[vessel]!;
  Object.freeze(hold.items);
  Object.freeze(hold);
  const gun = { id: 'g1', kind: 'weapon' as const, variant: 0, count: 1, tier: 0 };
  loadAboard(grids, gun);
  const current = grids[vessel]!;
  assert.equal(hold.items.length, 0);
  assert.throws(() => loadAboard(grids, gun), /Could not stow/);
  assert.equal(grids[vessel], current);
  const stock = (count: number) => ({ item: 'material' as const, tier: 0, count });
  const serial = stowStock(grids, vessel, stock(2), true, 0);
  const next = stowStock(grids, vessel, stock(3), false, serial);
  const prior = grids[vessel];
  Object.freeze(prior.items);
  Object.freeze(prior);
  assert.equal(stowStock(grids, vessel, stock(STACK_MOST), false, next), 3);
  assert.deepEqual(
    prior.items.map((item) => item.count),
    [1, 2, 3],
  );
  assert.deepEqual(
    grids[vessel].items.map((item) => item.count),
    [1, 2, STACK_MOST, 3],
  );
  assert.ok(validGrid(grids[vessel]));
});
