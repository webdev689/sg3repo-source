import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CargoSlot } from '../../../shared/cargo.ts';
import { answered, gesture } from './cargoDesk.ts';
import type { CargoPanel } from './cargoPanel.ts';

const patch = { id: 'med', kind: 'medkit', tier: 0, count: 1, x: 0, y: 0 } as const;
const gun = { id: 'g7', kind: 'weapon', variant: 6, tier: 1, count: 1, x: 1, y: 2 } as const;
const left = { id: 'field-scrap0-g7', kind: 'material', tier: 0, count: 4, x: 1, y: 2 } as const;
/** A storage with a Medpatch first in each hold, and `item` besides in the one of that key. */
function holding(keys: readonly [string, string], where: string, item: CargoSlot, materials?: number): CargoPanel {
  const bay = (key: string, name: string) => ({
    key,
    name,
    grid: { width: 5, height: 4, items: [{ ...patch, id: 'med-' + key }, ...(key === where ? [item] : [])] },
  });
  return {
    lockers: [bay(keys[0], 'Locker'), bay(keys[1], 'Kestrel')],
    foundry: 'Dorset',
    ...(materials !== undefined && { materials }),
  };
}
const field = (where: string, item: CargoSlot) => holding(['source', 'pack'], where, item);
const aboard = (where: string, item: CargoSlot) => holding(['vessel', 's1'], where, item, 6);
const chosen = (data: CargoPanel, id: string) =>
  data.lockers.flatMap((bay) => bay.grid.items.flatMap((slot) => (slot.id === id ? [{ bay, slot }] : [])))[0]!;

test('a breakdown in the field shows the materials where the item lay and where to take them', () => {
  const lines = {
    source: [
      'Materials left at the source. Move them to your pack.',
      'Material left at the source. Move it to your pack.',
    ],
    pack: ['Materials packed. Extract to keep them.', 'Material packed. Extract to keep it.'],
  };
  // The rules name what is left after an item from aboard, and after a find by the seat and the search.
  const whose = { own: ['g7', 'field-scrap0-g7'], found: ['field-w0-1', 'field-p0-3-material'] } as const;
  for (const [owner, [id, scrap]] of Object.entries(whose))
    for (const where of ['source', 'pack'] as const)
      for (const [n, count] of [4, 1].entries()) {
        const before = field(where, { ...gun, id });
        const after = field(where, { ...left, id: scrap, count });
        const { choice, line } = answered(after, chosen(before, id));
        assert.deepEqual([choice?.slot.id, choice?.bay.key], [scrap, where], `${owner}, ${where}`);
        assert.equal(line, lines[where][n], `${owner}, ${where}`);
      }
});

test('the same item stays chosen wherever an order puts it, and the line says what became of it', () => {
  const was = chosen(field('source', gun), 'g7');
  const moved = answered(field('pack', { ...gun, x: 0, y: 1 }), was);
  assert.deepEqual([moved.choice?.slot.id, moved.choice?.bay.key], ['g7', 'pack']);
  assert.equal(moved.line, 'Breacher moved to Kestrel.');
  const locked = field('source', { ...gun, locked: true });
  assert.equal(answered(locked, was).line, 'Locked. Extraction is still required.');
  assert.equal(answered(field('source', gun), chosen(locked, 'g7')).line, 'Unlocked.');
  // Aboard, nothing has to be extracted.
  for (const where of ['vessel', 's1']) {
    const stowed = aboard(where, { ...gun, locked: true });
    assert.equal(answered(stowed, chosen(aboard(where, gun), 'g7')).line, 'Locked.');
  }
  const turned = answered(field('source', { ...gun, x: 3, turned: true }), was);
  assert.deepEqual([turned.choice?.slot.x, turned.line], [3, undefined]);
});

test('with the item gone the first one is chosen, and an opened storage starts from the item it was opened on', () => {
  const was = chosen(field('pack', gun), 'g7');
  const gone = answered(field('pack', patch), was);
  assert.deepEqual([gone.choice?.slot.id, gone.line], ['med-source', undefined]);
  // Aboard, what a gun breaks down to joins the stock wherever that lies.
  const stock = answered(aboard('vessel', { ...left, id: 'i5' }), chosen(aboard('vessel', gun), 'g7'));
  assert.deepEqual([stock.choice?.slot.id, stock.line], ['med-vessel', undefined]);
  const opened = answered(field('pack', gun), undefined, 'g7');
  assert.deepEqual([opened.choice?.slot.id, opened.line], ['g7', undefined]);
  const bare = { lockers: [{ key: 'pack', name: 'Kestrel', grid: { width: 5, height: 4, items: [] } }] };
  assert.deepEqual(answered(bare, was), { choice: undefined, line: undefined });
});

test('a mouse drags at once, while a finger scrolls unless it first holds the item', () => {
  for (const held of [0, 40, 900])
    assert.deepEqual(
      [4.9, 5, 60].map((far) => gesture(false, held, far)),
      ['rest', 'drag', 'drag'],
    );
  // A swipe, slow or fast, and the trembling of a finger that is still down for a tap or a hold.
  for (const held of [0, 40, 249])
    assert.deepEqual(
      [6, 9, 10, 60].map((far) => gesture(true, held, far)),
      ['rest', 'rest', 'scroll', 'scroll'],
    );
  for (const held of [250, 900])
    assert.deepEqual(
      [4, 5, 60].map((far) => gesture(true, held, far)),
      ['rest', 'drag', 'drag'],
    );
});
