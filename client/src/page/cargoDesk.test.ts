import { combineMove } from './cargoTools.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CargoOrder, CargoSlot } from '../../../shared/cargo.ts';
import { cargoDesk } from './cargoDesk.ts';
import { answered, gesture, sameBreakdown } from './cargoSelection.ts';
import { openPage, type Piece } from './deskPageForTests.ts';
import { cardPad } from './inspect.ts';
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

test('the next spare remains selected after dismantling one aboard', () => {
  const grip = { ...patch, kind: 'grip', id: 'i3', x: 1, tier: 2, count: 3 } as const;
  const before = chosen(aboard('vessel', grip), grip.id);
  const next = answered(aboard('vessel', { ...grip, count: 2 }), before);
  assert.equal(next.choice?.slot.id, grip.id);
  assert.equal(next.line, 'Grip · 2 remaining here.');
  assert.equal(sameBreakdown(before, next.choice), false);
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

test('a dismantle prompt survives an unchanged refresh but never follows a changed stack to another hold', () => {
  const stock = { id: 'field-pay', kind: 'credits', count: 4_000_000_000, tier: 0, x: 2, y: 0 } as const;
  const was = chosen(field('source', stock), stock.id);
  assert.ok(sameBreakdown(was, structuredClone(was)));
  assert.ok(!sameBreakdown(was, chosen(field('pack', stock), stock.id)));
  for (const changed of [{ count: stock.count + 1 }, { kind: 'shards' as const }, { tier: 1 }, { locked: true }])
    assert.ok(!sameBreakdown(was, chosen(field('source', { ...stock, ...changed }), stock.id)));
  assert.ok(!sameBreakdown(was, undefined));
});

// The room stores item order independently of physical positions. A tall stack must remain
// navigable even after the room appends a repositioned item at the end of its list.
function desk() {
  const page = openPage();
  page.body.innerHTML = '<button id="opener"></button>';
  const frag = { kind: 'frag', count: 1, tier: 0 } as const;
  const items = [
    { ...patch, id: 'field-a', turned: true },
    { ...frag, id: 'field-b', x: 0, y: 3 },
    { ...frag, id: 'field-c', x: 3, y: 1 },
    { ...frag, id: 'field-d', x: 3, y: 3 },
  ];
  const pack = [
    { ...patch, id: 'i1', x: 0, y: 0, count: 2 },
    { ...patch, id: 'i2', x: 0, y: 1, count: 1 },
    { ...patch, id: 'i3', x: 0, y: 2, locked: true },
  ];
  const panel = (stock: readonly CargoSlot[] = items): CargoPanel => ({
    lockers: [
      { key: 'source', name: 'Crate', grid: { width: 5, height: 4, items: stock } },
      { key: 'pack', name: 'Pack', grid: { width: 5, height: 4, items: pack } },
    ],
  });
  const orders: CargoOrder[] = [];
  const modal = cargoDesk(page.body as unknown as HTMLElement, panel(), (order) => orders.push(order));
  modal.open(page.find('#opener') as unknown as HTMLButtonElement);
  return {
    page,
    orders,
    items,
    refresh: (stock: readonly CargoSlot[] = items) => modal.update(panel(stock)),
    slot: (index: number, grid = 0) => page.find('[data-grid="' + grid + '"] [data-n="' + index + '"]'),
    tap: (key: number) => cardPad(page.find('#cgCard') as unknown as HTMLDialogElement, (pressed) => key === pressed),
  };
}

test('D-pad and arrow keys follow footprints and gaps, while Tab still reaches every slot', () => {
  const { page, slot, tap, orders, refresh, items } = desk();
  slot(0).focus();
  tap(15);
  assert.equal(page.activeElement, slot(2));
  page.press('ArrowDown');
  assert.equal(page.activeElement, slot(3));
  tap(14);
  assert.equal(page.activeElement, slot(1));
  page.press('ArrowUp');
  assert.equal(page.activeElement, slot(0));
  page.press('Tab');
  assert.equal(page.activeElement, slot(1));
  assert.equal(orders.length, 0);
  refresh(items.toReversed());
  assert.equal(page.activeElement, slot(2), 'a late update preserves the focused serial');
  assert.equal(slot(3).getAttribute('aria-pressed'), 'true', 'the player has yet to choose it');
  tap(0);
  assert.equal(slot(2).getAttribute('aria-pressed'), 'true');
});

test('the receiving stacks match a quick transfer without including locked or unused cells', () => {
  const { page, slot, orders, items, refresh } = desk();
  assert.ok(slot(0).closest('.cgBay')!.hasAttribute('data-active'));
  assert.deepEqual(page.querySelectorAll('[data-receives]'), [slot(0, 1)]);
  refresh([{ ...items[0]!, count: 3 }, ...items.slice(1)]);
  assert.deepEqual(page.querySelectorAll('[data-receives]'), [slot(0, 1), slot(1, 1)]);
  assert.equal(slot(0, 1).getAttribute('data-receives'), '+1');
  assert.equal(slot(1, 1).getAttribute('data-receives'), '+2');
  slot(2).focus();
  const key = (repeat: boolean) =>
    Object.assign(new Event('keydown', { bubbles: true, cancelable: true }), { key: 'Enter', shiftKey: true, repeat });
  assert.equal(page.activeElement.dispatchEvent(key(false)), false);
  assert.equal(page.activeElement.dispatchEvent(key(true)), false);
  assert.deepEqual(orders, [
    { action: 'move', from: 'source', to: 'pack', item: 'field-c', x: 2, y: 0, turned: false },
  ]);
  assert.equal(page.querySelectorAll('[data-receives]').length, 0);
  slot(0, 1).click();
  assert.ok(slot(0, 1).closest('.cgBay')!.hasAttribute('data-active'));
  assert.equal(page.querySelectorAll('.cgBay[data-active]').length, 1);
});

test('a second click cannot quick transfer a replacement or confirm a freshly opened dismantle prompt', () => {
  const { page, slot, orders, refresh, items } = desk();
  const click = (button: Piece, detail: number) =>
    button.dispatchEvent(Object.assign(new Event('click', { bubbles: true }), { detail }));
  click(slot(0), 1);
  refresh(items.toReversed());
  click(slot(0), 2);
  assert.equal(orders.length, 0);
  click(page.find('[data-do=dismantle]'), 1);
  click(page.find('[data-do=confirm]'), 2);
  assert.equal(orders.length, 0);
  click(page.find('[data-do=cancel]'), 1);
  click(slot(1), 1);
  click(slot(1), 2);
  assert.equal(orders.length, 1);
  assert.equal(orders[0]?.item, 'field-c');
});

test('a refresh preserves reading position only while the inspected serial survives', () => {
  const { page, refresh, items } = desk();
  page.find('.cgReading').scrollTop = 48;
  refresh();
  assert.equal(page.find('.cgReading').scrollTop, 48);
  page.find('[data-do=dismantle]').click();
  assert.match(page.find('.cgBar span').textContent, /before dismantling/);
  refresh([{ ...items[0]!, count: 2 }, ...items.slice(1)]);
  assert.doesNotMatch(page.find('.cgBar span').textContent, /before dismantling/);
  assert.ok(!page.querySelector('[data-do=confirm]'));
  refresh(items.slice(1));
  assert.equal(page.find('.cgReading').scrollTop, 0);
});

test('an empty pack redraw has no phantom selection, receiver or action', () => {
  const page = openPage();
  page.body.innerHTML = '<button id="opener"></button>';
  const pack = { key: 'pack', name: 'Pack', grid: { width: 5, height: 4, items: [] } };
  const panel = { lockers: [pack] };
  const modal = cargoDesk(page.body as unknown as HTMLElement, panel, () => assert.fail('no order'));
  modal.open(page.find('#opener') as unknown as HTMLButtonElement);
  modal.update(panel);
  assert.ok(page.find('#cgCard').open);
  assert.equal(page.querySelectorAll('[data-active], [data-receives], [data-do]').length, 0);
  assert.ok(page.activeElement.matches('#cgClose'));
});

test('rotate targets only the focused non-square slot and a locked pack stack cannot be dropped by shortcut', () => {
  const { page, slot, orders } = desk();
  slot(1).focus();
  page.press('r');
  assert.equal(orders.length, 0);
  slot(0).focus();
  page.press('r');
  assert.deepEqual(orders, [
    { action: 'move', from: 'source', to: 'source', item: 'field-a', x: 0, y: 0, turned: false },
  ]);
  slot(2, 1).focus();
  const press = Object.assign(new Event('keydown', { bubbles: true, cancelable: true }), {
    key: 'Enter',
    shiftKey: true,
  });
  page.activeElement.dispatchEvent(press);
  assert.equal(orders.length, 1);
  assert.match(page.find('[role=status]').textContent, /Unlock/);
});

test('a new stack shows its footprint without intercepting a click or leaving a stale marker', () => {
  const { page, slot } = desk();
  assert.equal(page.querySelectorAll('.cgArrival').length, 0);
  slot(2).click();
  const ghost = page.find('[data-grid="1"] .cgArrival');
  assert.equal(ghost.getAttribute('aria-hidden'), 'true');
  assert.equal(ghost.textContent, '+1');
  assert.equal(ghost.getAttribute('style'), 'grid-area:1/3/span 1/span 1');
  slot(0).click();
  assert.equal(page.querySelectorAll('.cgArrival').length, 0);
});

test('wide cargo panes retain both scroll positions when another item changes', () => {
  const { page, refresh } = desk();
  const read = () => page.querySelectorAll('.cgScroll');
  read()[0]!.scrollLeft = 47;
  read()[1]!.scrollTop = 24;
  refresh();
  assert.equal(read()[0]!.scrollLeft, 47);
  assert.equal(read()[1]!.scrollTop, 24);
});

test('a fresh stack combines with a deployed stack in either direction without losing its deployed serial', () => {
  const fresh = { ...patch, id: 'field-b', x: 2 };
  const forward = combineMove('pack', fresh, 'pack', patch)!;
  assert.equal(forward.item, fresh.id);
  assert.deepEqual(combineMove('pack', patch, 'pack', fresh), forward);
  assert.equal(combineMove('pack', patch, 'pack', { ...fresh, id: 'i4' }), undefined);
  assert.equal(combineMove('pack', patch, 'source', fresh), undefined);
  assert.equal(combineMove('pack', patch, 'pack', { ...fresh, locked: true }), undefined);
  assert.equal(combineMove('pack', patch, 'pack', { ...fresh, tier: 1 }), undefined);
});

test('the manual field desk offers one take action, stops at capacity and never forwards it as an item action', () => {
  const page = openPage();
  page.body.innerHTML = '<button id="opener"></button>';
  const panel = { ...field('source', gun), canTake: true };
  const actions: string[] = [];
  const modal = cargoDesk(
    page.body as unknown as HTMLElement,
    panel,
    () => assert.fail('unexpected item action'),
    undefined,
    undefined,
    (key) => actions.push(key),
  );
  modal.open(page.find('#opener') as unknown as HTMLButtonElement);
  page.find('[data-cargo-tool=take]').click();
  assert.deepEqual(actions, ['take']);
  modal.update({ ...panel, canTake: false });
  const blocked = page.find('[data-cargo-tool=take]');
  assert.ok(blocked.disabled);
  blocked.click();
  assert.equal(actions.length, 1);
  modal.update({ lockers: panel.lockers.slice(1) });
  assert.equal(page.querySelector('[data-cargo-tool=take]'), null);
});

test('touch and controller selection explain a rejected merge, without moving or unlocking a pile', () => {
  const { page, slot, orders } = desk();
  slot(0).click();
  slot(2, 1).click();
  assert.match(page.find('.cgBar span').textContent, /Locked and unlocked/);
  assert.equal(slot(2, 1).getAttribute('aria-pressed'), 'true');
  assert.equal(orders.length, 0);
});
