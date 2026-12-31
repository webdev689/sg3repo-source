import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stackLimit, validGrid, type CargoGrid, type CargoSlot } from '../cargo.ts';
import { moveAndStack } from '../stackMove.ts';
import { STACK_MOST, vessel } from './cargo.ts';
import { crewOf, now } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { aboard } from './flightForTests.ts';
import { gearDesk } from './gearDesk.ts';
import { storeGun } from './recruitRoster.ts';
import { organizeStorage, type Organization, type Storage } from './storage.ts';

const patch = { kind: 'medkit', tier: 1, count: 2, x: 0, y: 0 } as const;
const frag = { ...patch, kind: 'frag' } as const;
const load = { kind: 'material', tier: 0, count: 4, x: 0, y: 0 } as const;
const amount = (grid: CargoGrid) => grid.items.map(({ id, count }) => [id, count]);

test('dragging onto a partial pile fills it first, then others, keeping any remainder in the original cell', () => {
  const who = 's1-1';
  const source = { ...patch, id: 'i3', x: 4, turned: true };
  const other = { ...patch, id: 'i1' };
  const chosen = { ...patch, id: 'i2', x: 2 };
  const move = { from: who, to: who, item: source.id, x: 2, y: 0, turned: false };
  for (const count of [1, 2, 3]) {
    const first = { ...source, count };
    const grid = { width: 5, height: 2, items: [other, chosen, first] };
    const after = moveAndStack({ [who]: grid }, move)![who]!;
    assert.deepEqual(after.items[1], { ...chosen, count: 3 });
    assert.deepEqual(after.items[0], { ...other, count: count > 1 ? 3 : 2 });
    assert.deepEqual(after.items[2], count > 2 ? { ...source, count: 1 } : undefined);
    assert.ok(validGrid(after));
    assert.equal(moveAndStack({ [who]: after }, move), null);
    assert.equal(grid.items[2]!.count, count);
  }
  for (const changed of [{ locked: true }, { tier: 0 }, { kind: 'frag' as const }, { count: 3 }]) {
    const grid = { width: 5, height: 2, items: [other, { ...chosen, ...changed }, source] };
    assert.equal(moveAndStack({ [who]: grid }, move), null, 'a blocked target does not redirect a move');
  }
});

function station() {
  const made = crewOf(2);
  const board = () => gearDesk(made.open, made.owner.alias)!;
  const [id, mate] = board().crew.map((one) => one.id) as [string, string];
  const act = (organize: Organization, revision = board().revision) => {
    const request = orderOf({ desk: 'gear', order: { id, revision, organize } });
    assert.ok(request);
    runOrder(made.open, made.owner, request, now);
    return board();
  };
  return { ...made, board, id, mate, act };
}

test('combining field finds in a pack fills the chosen pile first, then other piles, preserving deployed serials', () => {
  const chosen = { ...frag, id: 'i2', x: 1 };
  const other = { ...frag, id: 'i1' };
  const source = { ...frag, id: 'field-5', x: 2 };
  const move = { from: 'pack', to: 'pack', item: source.id, x: 1, y: 0, turned: false };
  for (const count of [1, 2, 3]) {
    const pack = { width: 3, height: 1, items: [other, chosen, { ...source, count }] };
    const packed = moveAndStack({ pack }, move)!.pack!;
    assert.deepEqual(packed.items[1], { ...chosen, count: 3, found: 1 });
    assert.deepEqual(packed.items[0], count > 1 ? { ...other, count: 3, found: 1 } : other);
    assert.deepEqual(packed.items[2], count > 2 ? { ...source, count: 1 } : undefined);
    assert.equal(moveAndStack({ pack }, { ...move, item: other.id }), null);
    assert.equal(moveAndStack({ source: pack }, { ...move, from: 'source', to: 'source' }), null);
  }
});

test('stacking in place combines only equal grades and locks inside each hold, in cell order, once', () => {
  const { have, board, id, mate, act, crew } = station();
  have((roster) => {
    roster.itemSerial = 12;
    roster.goods = [
      { ...frag, id: 'i1', where: id, x: 2 },
      { ...frag, id: 'i2', where: id },
      { ...frag, id: 'i3', where: id, x: 1 },
      { ...frag, id: 'i4', where: id, x: 3, locked: true },
      { ...frag, id: 'i5', where: id, x: 4, tier: 2 },
      { ...frag, id: 'i6', where: mate },
      { ...frag, id: 'i7', where: mate, x: 1 },
      { ...frag, id: 'i8', where: vessel },
      { ...load, id: 'i9', where: vessel, x: 1, count: STACK_MOST - 2 },
      { ...load, id: 'ia', where: vessel, x: 2 },
      { ...load, id: 'ib', where: vessel, x: 3, locked: true },
      { ...load, id: 'ic', where: vessel, x: 4, locked: true },
    ];
  });
  const before = board();
  const plan = organizeStorage(before.storage, id, 'stack');
  assert.deepEqual(board(), before);
  assert.deepEqual([plan.moved, plan.freed], [3, 2]);
  const after = act('stack');
  assert.deepEqual(after.storage, plan.storage);
  assert.deepEqual(amount(after.storage[id]!), [
    ['i2', 3],
    ['i3', 3],
    ['i4', 2],
    ['i5', 2],
  ]);
  assert.equal(after.storage[id]!.items[2]!.locked, true);
  assert.equal(after.storage[id]!.items[3]!.tier, 2);
  assert.deepEqual(after.storage[mate], before.storage[mate]);
  assert.deepEqual(amount(after.storage[vessel]!), [
    ['i8', 2],
    ['i9', STACK_MOST],
    ['ia', 2],
    ['ib', 8],
  ]);
  assert.equal(after.gearUsed, before.gearUsed! - 1);
  assert.equal(crew().itemSerial, 12);
  assert.throws(() => act('stack', before.revision), /changed/);
  assert.deepEqual(act('stack'), after);
});

test('stow fills compatible piles and grows a full rack. Locked, worn, equipped and other packs stay put', () => {
  const { have, board, id, mate, act, crew } = station();
  have((roster) => {
    roster.goods = Array.from({ length: 119 }, (_none, i) => ({
      ...load,
      id: 'i' + (i + 1).toString(36),
      where: vessel,
      x: i % 10,
      y: Math.floor(i / 10),
      count: i === 0 ? STACK_MOST - 1 : STACK_MOST,
    }));
    roster.itemSerial = 125;
    roster.goods.push(
      { ...load, id: 'i3c', where: id },
      { ...load, id: 'i3d', where: id, x: 1, locked: true },
      { ...load, id: 'i3e', where: mate },
      { ...load, id: 'i3f', where: 'armor-' + id, kind: 'scoutVest', count: 1 },
      { ...frag, id: 'i3g', where: id, x: 2 },
    );
    storeGun(roster, 8, 'Spare');
    roster.guns.at(-1)!.stowed = { where: id, x: 0, y: 1 };
  });
  const before = board();
  const preview = organizeStorage(before.storage, id, 'stow');
  assert.equal(preview.moved, 3);
  assert.deepEqual(before, board());
  const after = act('stow');
  const hold = after.storage[vessel]!;
  assert.equal(hold.height, 24);
  assert.ok(validGrid(hold));
  assert.equal(hold.items[0]!.count, STACK_MOST);
  assert.equal(hold.items.find((item) => item.id === 'i3c')!.count, 3);
  assert.ok(hold.items.some((item) => item.kind === 'weapon'));
  assert.deepEqual(amount(after.storage[id]!), [['i3d', 4]]);
  for (const key of Object.keys(before.storage))
    if (key !== vessel && key !== id) assert.deepEqual(after.storage[key], before.storage[key]);
  assert.equal(crew().itemSerial, 125);
  assert.equal(after.gearUsed, before.gearUsed);
  assert.equal(organizeStorage(after.storage, id, 'stow').moved, 0);
  assert.throws(() => act('stow', before.revision), /changed/);
  assert.deepEqual(act('stow'), after);
});

test('organization only accepts a named station action and an existing member on the current revision', () => {
  const { open, board, id } = station();
  const before = board();
  const order = { id, revision: before.revision, organize: 'stow' as const };
  for (const changes of [{ organize: true }, { organize: 'move' }, { count: 1 }, { gun: 'g1' }, { cargo: {} }])
    assert.equal(orderOf({ desk: 'gear', order: { ...order, ...changes } }), null);
  for (const id of [vessel, 's2-404', '__proto__'])
    assert.throws(() => gearDesk(open, 'Mariner', { ...order, id }), /your own/);
  assert.deepEqual(board(), before);
});

test('a late report still settles only what was deployed after a stack and an unload', () => {
  for (const lost of [false, true]) {
    const { launch, gear, crew, settles } = aboard(1, (roster) => {
      const where = roster.soldiers[0]!.id;
      roster.itemSerial = 4;
      roster.goods = [
        { ...frag, id: 'i1', where },
        { ...frag, id: 'i2', where, x: 1 },
        { ...frag, id: 'i3', where, x: 2 },
        { ...frag, id: 'i4', where: vessel },
      ];
    });
    const { lands, packs } = launch();
    const id = crew().soldiers[0]!.id;
    gear({ id, organize: 'stack' });
    gear({ id, organize: 'stow' });
    const report = lands([lost ? 'left' : packs[0]!]);
    settles(report);
    settles(report);
    assert.deepEqual(
      crew().goods!.map(({ id, count }) => [id, count]),
      [['i4', lost ? 2 : 8]],
    );
  }
});

test('splitting a bulk stack after stowing multiple deployed piles preserves each deployed quantity', () => {
  const { launch, gear, crew, settles } = aboard(1, (roster) => {
    const where = roster.soldiers[0]!.id;
    roster.itemSerial = 4;
    roster.goods = [
      { ...frag, id: 'i1', where },
      { ...frag, id: 'i2', where, x: 1 },
      { ...frag, id: 'i3', where, x: 2 },
      { ...frag, id: 'i4', where: vessel },
    ];
  });
  const { lands } = launch();
  const id = crew().soldiers[0]!.id;
  gear({ id, organize: 'stow' });
  gear({ id, cargo: { action: 'move', from: vessel, to: id, item: 'i4', x: 0, y: 0, turned: false } });
  const report = lands(['left']);
  settles(report);
  settles(report);
  assert.deepEqual(
    crew().goods!.map(({ id, count }) => [id, count]),
    [['i4', 2]],
  );
});

test('piles drawn from common stock can deploy, combine and split without losing track of their original units', () => {
  for (const fate of ['lost', 'used', 'scrap', 'back']) {
    const { launch, gear, crew, settles } = aboard(1, (roster) => {
      const where = roster.soldiers[0]!.id;
      roster.itemSerial = 3;
      roster.goods = [
        { ...frag, id: 'i1', where: vessel, count: 7 },
        { ...frag, id: 'i2', where, count: 1, x: 4 },
        { ...load, id: 'i3', where: vessel, x: 1, count: 5 },
      ];
    });
    const id = crew().soldiers[0]!.id;
    const draw = (item: string, x: number) =>
      gear({ id, cargo: { action: 'move', from: vessel, to: id, item, x, y: 0, turned: false } });
    draw('i1', 0);
    draw('i1', 1);
    const { lands, packs } = launch();
    gear({ id, organize: 'stow' });
    draw('i4', 0);
    const returned = packs[0]!.map((slot) => {
      if (fate === 'scrap') return { ...slot, id: 'field-scrap0-' + slot.id, kind: 'material' as const, tier: 0 };
      return fate === 'used' ? { ...slot, count: 1 } : slot;
    });
    const report = lands([fate === 'lost' ? 'left' : returned]);
    settles(report);
    settles(report);
    const goods = crew().goods!;
    const total = (kind: string) => goods.reduce((sum, item) => sum + (kind === item.kind ? item.count : 0), 0);
    assert.equal(total('frag'), fate === 'back' ? 8 : fate === 'used' ? 3 : 0, fate);
    assert.equal(total('material'), fate === 'scrap' ? 13 : 5, fate);
  }
});

test('stacking fills earlier cells first even when the saved inventory is reversed', () => {
  const items = [3, 2, 1, 0].map((x) => ({ ...frag, id: 'i' + x, x }));
  const input = { vessel: { width: 10, height: 12, items: [] }, who: { width: 5, height: 4, items } };
  const packed = organizeStorage(input, 'who', 'stack').storage['who']!;
  assert.deepEqual(amount(packed), [
    ['i2', 2],
    ['i1', 3],
    ['i0', 3],
  ]);
});

test('every partial group reaches the minimum stack count without consuming extra gear slots or unrelated cells', () => {
  for (let seed = 0; seed < 25; seed++) {
    const items: CargoSlot[] = Array.from({ length: 40 }, (_none, i) => {
      const index = (i * 17 + seed) % 40;
      return {
        ...frag,
        id: 'i' + index,
        tier: (index + seed) % 3,
        locked: (index + seed) % 4 === 0,
        x: index % 7,
        y: Math.floor(index / 7),
        count: 1 + (((i * 7 + seed * 17) % 11) % 3),
      };
    });
    const input: Storage = { vessel: { width: 10, height: 12, items: [] }, who: { width: 7, height: 6, items } };
    const plan = organizeStorage(input, 'who', 'stack');
    const packed = plan.storage['who']!;
    assert.ok(validGrid(packed));
    assert.equal(organizeStorage(plan.storage, 'who', 'stack').moved, 0);
    for (const tier of [0, 1, 2])
      for (const lock of [false, true]) {
        const group = (list: readonly CargoSlot[]) => list.filter((item) => item.tier === tier && item.locked === lock);
        const total = (list: readonly CargoSlot[]) => group(list).reduce((sum, slot) => sum + slot.count, 0);
        assert.equal(total(packed.items), total(items));
        assert.equal(group(packed.items).length, Math.ceil(total(items) / stackLimit(frag)));
      }
  }
});
