import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo } from '../../../shared/crew/cargo.ts';
import { crewOf } from '../../../shared/crew/crewForTests.ts';
import { gearDesk } from '../../../shared/crew/gearDesk.ts';
import { meleeIds, meleeOf, meleeSlot } from '../../../shared/crew/melee.ts';
import { gradeInk, lootTier } from '../platform/loot.ts';
import { meleeArt } from '../platform/meleeArt.ts';
import { cargoDesk } from './cargoDesk.ts';
import { cells, inspectCargo } from './cargoPanel.ts';
import { fittingOrder, type EquipRequest } from './cargoLoadout.ts';
import { stores } from './cargoScreens.ts';
import { openPage } from './deskPageForTests.ts';
import type { Catalog } from './fieldArmory.ts';
import { art, values } from './marketPanel.ts';
import { meleeContents, meleeOrder, meleePick, meleeReadings } from './meleeView.ts';

test('all twenty blades have distinct profiles, the field grade and matching fixed readings at every desk', () => {
  const seen = new Set<string>();
  for (const kind of meleeIds) {
    for (const [tier, ink] of gradeInk.entries()) {
      const slot = { kind, tier, count: 1, id: 'i1', x: 0, y: 0 };
      const source = { key: 'source', name: 'Crate', grid: { width: 6, height: 4, items: [slot] } };
      const panel = { lockers: [source], foundry: 'Jovian' as const };
      const grid = cells(panel, source, 0);
      const blade = meleeOf(kind, tier);
      const item = { kind: 'melee' as const, id: kind, name: blade.name, tier };
      const profile = meleeArt(kind, panel.foundry, tier);
      const readings = meleeReadings(kind, tier);
      assert.ok(!seen.has(profile));
      seen.add(profile);
      assert.ok(grid.includes(profile) && grid.includes(ink));
      assert.ok(grid.includes(lootTier(tier) + ' ' + blade.name + ', 2 by 1'));
      assert.ok(art(item, undefined, undefined, panel.foundry).includes(profile));
      assert.equal(values({ item, price: 100, owned: 0 }), readings);
      for (const view of [inspectCargo(panel, source, slot), meleeContents(kind, panel.foundry, tier)]) {
        assert.ok(view.includes(readings) && view.includes(profile) && view.includes(lootTier(tier)));
        assert.doesNotMatch(view, /data-fit|data-issue|upgrade|\+10|mastery|overcharge/i);
      }
    }
  }
  assert.equal(seen.size, 20);
});

function rack() {
  const { crew, have, open, owner } = crewOf(2);
  const board = () => gearDesk(open, owner.alias)!;
  const id = board().crew[0]!.id;
  have((roster) => {
    addCargo(roster, 'shiv', 4, 1);
    addCargo(roster, 'shiv', 4, 1, true);
    addCargo(roster, 'shiv', 1, 1);
    Object.assign(roster.goods!.at(-1)!, { where: id, x: 0, y: 0 });
    addCargo(roster, 'cleaver', 2, 1);
    Object.assign(roster.goods!.at(-1)!, { where: roster.soldiers[1]!.id, x: 0, y: 0 });
  });
  const data = () => stores(board(), id, { icons: {} } as Catalog);
  const page = openPage();
  page.body.innerHTML = '<button id="opener"></button>';
  const orders: EquipRequest[] = [];
  const desk = cargoDesk(
    page.body as unknown as HTMLElement,
    data(),
    (cargo) => {
      gearDesk(open, owner.alias, { cargo, id, revision: board().revision });
      desk.update(data());
    },
    undefined,
    (order) => {
      orders.push(order);
      gearDesk(open, owner.alias, { ...order, id, revision: board().revision });
      desk.update(data());
    },
  );
  desk.open(page.find('#opener') as unknown as HTMLButtonElement, undefined, 'melee');
  const press = (selector: string) => {
    const button = page.find(selector);
    button.focus();
    button.click();
  };
  const refresh = () => desk.update(data());
  return { crew, have, board, id, orders, press, page, refresh, data };
}

test('owned grades in this pack or vessel equip by serial, including locked duplicates and a return to standard issue', () => {
  const { board, id, orders, press, page, data } = rack();
  const packed = board().storage[id]!.items[0]!;
  const locked = board().storage.vessel!.items.find((slot) => slot.locked)!;
  assert.deepEqual(fittingOrder(data(), 'melee', packed), { melee: 'shiv', item: packed.id });
  press('[data-preview=cleaver]');
  assert.ok(page.find('[data-issue=cleaver]').disabled);
  assert.match(page.find('.cgMelee').textContent, /Sol Court/);
  press('[data-preview=shiv]');
  assert.equal(page.querySelectorAll('[data-copy]').length, 3);
  press('[data-copy=' + packed.id + ']');
  assert.match(page.find('.mlCopies [aria-pressed=true]').textContent, /Uncommon.*Pack/);
  assert.match(page.find('.mlVs').textContent, /Common Honorblade/);
  press('[data-issue=shiv]');
  assert.equal(board().storage[meleeSlot(id)]!.items[0]!.id, packed.id);
  press('[data-copy=' + locked.id + ']');
  press('[data-issue=shiv]');
  assert.equal(board().crew[0]!.meleeTier, 4);
  assert.ok(board().storage[meleeSlot(id)]!.items[0]!.locked);
  press('[data-manage]');
  assert.equal(page.find('[data-do=lock]').textContent, 'Unlock');
  press('[data-do=lock]');
  assert.ok(!board().storage[meleeSlot(id)]!.items[0]!.locked);
  press('[data-do=lock]');
  press('[data-mount=melee]');
  press('[data-preview=honorblade]');
  press('[data-issue=honorblade]');
  assert.equal(board().storage[meleeSlot(id)]!.items.length, 0);
  assert.ok(board().storage.vessel!.items.find((slot) => slot.id === locked.id)!.locked);
  assert.deepEqual(orders, [
    { melee: 'shiv', item: packed.id },
    { melee: 'shiv', item: locked.id },
    { melee: 'honorblade' },
  ]);
});

test('a removed blade cannot quietly retarget its identical spare on refresh', () => {
  const { have, board, page, press, orders, refresh } = rack();
  const chosen = board().storage.vessel!.items.find((slot) => !slot.locked)!;
  press('[data-preview=shiv]');
  press('[data-copy=' + chosen.id + ']');
  const stale = page.find('[data-issue=shiv]');
  have((roster) => {
    roster.goods = roster.goods!.filter((one) => one.id !== chosen.id);
  });
  refresh();
  stale.click();
  assert.ok(page.find('[data-issue=shiv]').disabled);
  assert.match(page.find('.mlMissing').textContent, /copy moved/);
  assert.equal(orders.length, 0);
});

test('a found Common Honorblade stays in storage unless its own serial is explicitly chosen', () => {
  const { have, board, id, page, press, orders, refresh, data } = rack();
  have((roster) => addCargo(roster, 'honorblade', 0, 1));
  refresh();
  const copy = board().storage.vessel!.items.find((slot) => slot.kind === 'honorblade')!;
  press('[data-preview=shiv]');
  press('[data-issue=shiv]');
  press('[data-preview=honorblade]');
  assert.match(page.find('.mlCopies [aria-pressed=true]').textContent, /Standard issue/);
  assert.match(page.find('.cgMelee').textContent, /always available/);
  press('[data-issue=honorblade]');
  assert.deepEqual(orders.at(-1), { melee: 'honorblade' });
  assert.equal(board().storage[meleeSlot(id)]!.items.length, 0);
  press('[data-copy=' + copy.id + ']');
  assert.match(page.find('.cgMelee').textContent, /Extract to keep this blade/);
  refresh();
  assert.equal(page.activeElement.getAttribute('data-copy'), copy.id);
  press('[data-issue=honorblade]');
  assert.deepEqual(orders.at(-1), { melee: 'honorblade', item: copy.id });
  assert.equal(board().storage[meleeSlot(id)]!.items[0]!.id, copy.id);
  const stale = meleePick(data(), 'honorblade', 'ilost');
  assert.equal(meleeOrder(data(), stale), undefined);
});

test('locked blades explain extraction and sale without promising a dismantle action', () => {
  const { data, board } = rack();
  const blade = board().storage.vessel!.items.find((slot) => slot.locked)!;
  const panel = data();
  const vessel = panel.lockers.find((bay) => bay.key === 'vessel')!;
  const stored = inspectCargo(panel, vessel, blade);
  assert.match(stored, /sell it.*Extract to keep/);
  assert.doesNotMatch(stored, /dismantle/i);
  const source = { ...vessel, key: 'source', name: 'Crate' };
  const field = inspectCargo({ lockers: [source] }, source, blade);
  assert.match(field, /Extract to keep/);
  assert.doesNotMatch(field, /dismantle/i);
});
