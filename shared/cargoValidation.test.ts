import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validGrid as original, validLegacyGrid as originalLegacy, type CargoGrid, type CargoSlot } from './cargo.ts';
import { validStorageGrid as validGrid } from './crew/validateStorage.ts';
import { roll } from './crew/recruitIdentity.ts';

const single: CargoSlot = { kind: 'credits', count: 1, tier: 0, id: 'one', x: 0, y: 0 };
const gun: CargoSlot = { ...single, kind: 'weapon', variant: 2, id: 'gun' };

const validLegacyGrid = (grid: CargoGrid) => validGrid(grid, true);
function compare(grid: CargoGrid) {
  assert.equal(validGrid(grid), original(grid));
  assert.equal(validLegacyGrid(grid), originalLegacy(grid));
}

test('cargo validation handles edge bits, oversized footprints and unusual dimensions', () => {
  for (const width of [1, 2, 5, 7, 10, 30, 31, 32, 33, 64, 65535]) {
    for (const height of [1, 4, 12, 4096, 4097, 65535]) {
      const corner = { ...single, x: width - 1, y: height - 1 };
      compare({ width, height, items: [corner] });
      compare({ width, height, items: [corner, { ...single, id: 'other', x: width - 1, y: height - 1 }] });
      compare({ width, height, items: [corner, { ...gun, x: width - 5, y: height - 2 }] });
      compare({ width, height, items: [corner, { ...gun, x: width - 5, y: height - 3 }] });
      compare({ width, height, items: [{ ...gun, x: width - 2, y: height - 5, turned: true }] });
      compare({ width, height, items: [{ ...gun, x: width - 1, y: height - 5, turned: true }] });
    }
  }
  for (const value of [0, -1, 0.5, 65536, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.equal(validGrid({ width: value, height: 4, items: [] }), false);
    assert.equal(validGrid({ width: 5, height: value, items: [gun] }), false);
  }
});

test('invalid cargo, misplaced items and duplicate serials fail with either validator', () => {
  const invalid: unknown[] = [
    null,
    {},
    { ...single, id: '' },
    { ...single, id: 'g'.repeat(257) },
    { ...single, x: NaN },
    { ...single, y: -1 },
    { ...single, x: 1.5 },
    { ...single, y: 65536 },
    { ...single, locked: 1 },
    { ...single, turned: 'no' },
    { ...single, kind: 'unknown' },
    { ...single, count: 0 },
    { ...single, count: 1.5 },
    { ...single, tier: 5 },
    { ...single, plus: 1 },
    { ...single, kind: 'scoutVest', plus: 11 },
    { ...gun, variant: 10 },
    { ...gun, variant: -1 },
    { ...gun, count: 2 },
    { ...gun, variant: undefined },
  ];
  for (const width of [10, 32, 33, 65535]) {
    const tail = { ...single, id: 'tail', x: width - 1, y: 5 };
    for (const bad of [...invalid, { ...tail, x: 0 }, { ...single, id: 'other', x: width }]) {
      const grid = { width, height: 6, items: [tail, bad as CargoSlot] };
      assert.equal(validGrid(grid), false);
      assert.equal(validLegacyGrid(grid), false);
    }
  }
});
test('legacy single-cell cores and relics use their historical dimensions only', () => {
  for (const kind of ['core', 'relic'] as const) {
    for (const width of [10, 32, 33]) {
      const item = { ...single, kind, x: width - 2, turned: true };
      const grid = { width, height: 2, items: [item, { ...single, id: 'neighbor', x: width - 1 }] };
      assert.equal(validLegacyGrid(grid), true);
      assert.equal(validGrid(grid), false);
      compare(grid);
      compare({ ...grid, items: [{ ...item, x: width - 1, y: 1 }] });
    }
  }
});

test('seeded mixed racks match pairwise validation across rotations and malformed coordinates', () => {
  const kinds: CargoSlot['kind'][] = [
    'weapon',
    'scoutHelm',
    'fieldVest',
    'alloy',
    'medkit',
    'credits',
    'core',
    'relic',
    'repairTool',
    'honorblade',
    'wire',
    'brassTelescope',
  ];
  for (let trial = 0; trial < 2500; trial++) {
    let sequence = 0;
    const draw = (max: number) => Math.floor(roll('cargo', trial, sequence++) * max);
    const width = [5, 8, 10, 24, 31, 32, 33, 64][draw(8)]!,
      height = 1 + draw(80);
    const items: CargoSlot[] = [];
    for (let index = 0, n = draw(24); index < n; index++) {
      const kind = kinds[draw(kinds.length)]!;
      items.push({
        ...single,
        kind,
        id: 'serial-' + (draw(40) === 0 ? 0 : index),
        x: draw(width) + (draw(50) === 0 ? 0.2 : 0),
        y: draw(height) - (draw(50) === 0 ? 1 : 0),
        turned: !!draw(2),
        ...(kind === 'weapon' && { variant: draw(11) }),
      });
    }
    compare({ width, height, items });
  }
});

test('a full 300-gun vessel scans each rack entry once', () => {
  const source = Array.from({ length: 300 }, (_unused, index) => ({
    ...gun,
    id: 'gun-' + index,
    y: Math.floor(index / 2) * 2,
    x: (index % 2) * 5,
  }));
  const full = { width: 10, height: 300, items: source };
  compare(full);
  let reads = 0;
  const items: CargoSlot[] = [];
  for (const [index, slot] of source.entries()) {
    Object.defineProperty(items, index, {
      get() {
        reads++;
        return slot;
      },
    });
  }
  const vessel = { ...full, items };
  assert.equal(validGrid(vessel), true);
  assert.equal(reads, items.length);
  assert.equal(validLegacyGrid(vessel), true);
  assert.equal(reads, 2 * items.length);
  const overflow = { ...vessel, items: [...items, { ...single, x: 9, y: 299 }] };
  assert.equal(validGrid(overflow), false);
  compare(overflow);
});
