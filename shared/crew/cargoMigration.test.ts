import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footprint, salvage, stackLimit, validGrid, validLegacyGrid } from '../cargo.ts';
import { countCargo, parts, rewards, scrap, skins, STACK_MOST, vessel, type ItemKey } from './cargo.ts';
import { crewOf } from './crewForTests.ts';
import { recruitFile, savedMarket } from './recruitSave.ts';
import { crewKeys } from './starfarer.ts';
import { handleCargo, storageOf, type Supply } from './storage.ts';

function legacy() {
  const { crew, kept, open } = crewOf(1);
  const saved = crew();
  saved.market = { version: 1, lastPurchase: 0, patches: 0, weapons: [], glyphs: [3], outfits: [] };
  const who = saved.soldiers[0]!.id;
  const file = () => recruitFile(open, saved.commander);
  const submit = (goods: Supply[]) => {
    saved.goods = goods;
    saved.itemSerial = goods.length;
    kept.set(crewKeys(saved.commander).primary, JSON.stringify(saved));
  };
  return { saved, who, submit, file };
}

test('both crew and market imports relocate expanded relics before checking their new grid', () => {
  const { saved, who, submit, file } = legacy();
  const common = { tier: 0, count: 1, y: 0 };
  const { width, height } = storageOf(saved)[who]!;
  submit([
    { ...common, id: 'i1', kind: 'core', x: 0, where: who, locked: true },
    { ...common, id: 'i2', kind: 'wire', x: 1, where: who },
    { ...common, id: 'i3', kind: 'relic', x: width - 1, y: height - 1, where: who },
    { ...common, id: 'i4', kind: 'relic', x: 9, where: vessel, count: 15, locked: true },
    { ...common, id: 'i5', kind: 'core', x: 1, where: vessel },
    { ...common, id: 'i6', kind: 'coil', x: 2, where: vessel },
    { ...common, id: 'i7', kind: 'frag', tier: 2, x: 2, where: who, count: 16, locked: true },
  ]);
  const original = structuredClone(saved);
  assert.throws(() => storageOf(saved));
  assert.deepEqual(savedMarket(saved, saved.commander), saved.market);
  assert.deepEqual(saved, original, 'the market only reads the crew');
  const decoded = file();
  assert.ok(decoded.aged);
  const changed = decoded.crew!;
  const storage = storageOf(changed);
  for (const grid of Object.values(storage)) assert.ok(validGrid(grid));
  const aboard = storage[vessel]!.items;
  assert.equal(aboard.find((slot) => slot.id === 'i4')?.count, 15);
  assert.ok(aboard.find((slot) => slot.id === 'i4')?.locked);
  assert.equal(aboard.find((slot) => slot.id === 'i6')?.x, 2);
  assert.equal(aboard.find((slot) => slot.id === 'i5')?.kind, 'core');
  const frags = aboard.find((slot) => slot.id === 'i7')!;
  assert.deepEqual([frags.tier, frags.count, frags.locked], [2, 16, true]);
  const pack = storage[who]!.items;
  assert.equal(pack.length, 3);
  assert.ok(pack.find((slot) => slot.id === 'i1')?.locked);
  assert.equal(pack.find((slot) => slot.id === 'i2')?.x, 1);
  assert.equal(pack.find((slot) => slot.id === 'i3')?.kind, 'relic');
  assert.deepEqual(changed.guns, saved.guns);
  assert.equal(changed.itemSerial, 7);
  decoded.write(changed);
  assert.equal(file().aged, false);
  assert.deepEqual(file().crew, changed);
});

test('only the oversized piece leaves an otherwise full pack and a crowded vessel can add a rack', () => {
  const { saved, who, submit, file } = legacy();
  const start = storageOf(saved);
  const full: Supply[] = [];
  for (const where of [who, vessel]) {
    const { width, height } = start[where]!;
    for (let i = 0; i < width * height; i++) {
      const id = 'i' + (full.length + 1).toString(36);
      const kind = i ? 'wire' : 'core';
      full.push({ id, kind, tier: 0, count: 1, where, x: i % width, y: Math.floor(i / width) });
    }
  }
  submit(full);
  const imported = file();
  const after = storageOf(imported.crew!);
  assert.equal(after[who]!.items.length, start[who]!.width * start[who]!.height - 1);
  assert.ok(after[vessel]!.height > start[vessel]!.height);
  assert.equal(after[vessel]!.items.filter(({ kind }) => kind === 'core').length, 2);
  assert.equal(after[vessel]!.items.length + after[who]!.items.length, full.length);
  assert.equal(imported.crew!.itemSerial, full.length);
  imported.write(imported.crew!);
  assert.deepEqual(storageOf(file().crew!), after);
});

test('old pack limits return the whole stack to the vessel without changing its serial, grade or lock', () => {
  const { who, submit, file } = legacy();
  for (const kind of [
    ...parts,
    ...skins,
    ...rewards,
    'repairTool',
    'medkit',
    'frag',
    'vortex',
    'inferno',
    'relic',
    'archive',
    'lens',
  ] as const) {
    const tier = kind === 'grip' ? 4 : 0;
    const count = stackLimit({ kind, tier }) + 1;
    submit([{ id: 'i1', kind, tier, count, where: who, x: 0, y: 0, locked: true }]);
    const result = file();
    assert.ok(result.aged, kind);
    const after = storageOf(result.crew!);
    assert.equal(after[who]!.items.length, 0);
    assert.deepEqual(
      after[vessel]!.items.map((slot) => [slot.id, slot.kind, slot.tier, slot.count, slot.locked]),
      [['i1', kind, tier, count, true]],
    );
  }
});

test('migration rejects invalid original overlaps, positions, and quantities on both read paths', () => {
  const { saved, who, submit, file } = legacy();
  for (const change of [{ x: 1 }, { x: -1 }, { x: 30 }, { count: STACK_MOST + 1 }, { id: 'i2' }]) {
    submit([
      { id: 'i1', kind: 'core', tier: 0, count: 1, where: who, x: 0, y: 0, ...change },
      { id: 'i2', kind: 'wire', tier: 0, count: 1, where: who, x: 1, y: 0 },
    ]);
    assert.throws(file, /unreadable/);
    assert.equal(savedMarket(saved, saved.commander), undefined);
  }
  const core = { id: 'i1', kind: 'core', x: 4, y: 3, tier: 0, count: 1 } as const;
  const grid = { width: 5, height: 4, items: [core] };
  assert.equal(validGrid(grid), false);
  assert.ok(validLegacyGrid(grid));
  assert.deepEqual(footprint(core), { width: 2, height: 2 });
});

test('an attachment breaks down singly while a complete scrap stack gives the yield of every piece', () => {
  const { saved, who } = legacy();
  const breakOne = (kind: ItemKey, tier: number, count: number, gain: number) => {
    const before = countCargo(saved, 'material');
    const id = 'i' + ((saved.itemSerial ?? 0) + 1).toString(36);
    saved.itemSerial = (saved.itemSerial ?? 0) + 1;
    (saved.goods ??= []).push({ id, kind, tier, count });
    const slot = storageOf(saved)[vessel]!.items.find((entry) => entry.id === id)!;
    assert.deepEqual(salvage(slot), [gain, 0, 0]);
    handleCargo(saved, storageOf(saved), who, { action: 'dismantle', item: id, from: vessel });
    assert.equal(countCargo(saved, 'material') - before, gain);
    return saved.goods.find((entry) => entry.id === id)?.count;
  };
  for (const [tier, gain] of [1, 1, 2, 2, 3].entries()) assert.equal(breakOne('grip', tier, 9, gain), 8);
  for (const [index, kind] of scrap.entries())
    assert.equal(breakOne(kind, 0, 4, [4, 4, 4, 4, 4, 8, 12][index]!), undefined);
});
