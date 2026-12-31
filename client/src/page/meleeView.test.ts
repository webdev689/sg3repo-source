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
import { meleeContents, meleeReadings } from './meleeView.ts';

test('all twenty blades have distinct profiles, the field grade and matching readings at every desk', () => {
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
        assert.doesNotMatch(view, /data-fit|data-issue|mastery|overcharge/i);
      }
    }
  }
  assert.equal(seen.size, 20);
});

function storage() {
  const { crew, have, open, owner } = crewOf(2);
  const board = () => gearDesk(open, owner.alias)!;
  const id = board().crew[0]!.id;
  have((roster) => {
    addCargo(roster, 'shiv', 4, 1);
    addCargo(roster, 'shiv', 4, 1, true);
    addCargo(roster, 'shiv', 1, 1);
    Object.assign(roster.goods!.at(-1)!, { where: id, x: 0, y: 0 });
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
  /** Presses the item of this serial in the pack or the vessel. */
  const pick = (serial: string) => {
    const lockers = data().lockers;
    const grid = lockers.findIndex((bay) => !bay.fixed && bay.grid.items.some((slot) => slot.id === serial));
    press(`[data-grid="${grid}"] [data-n="${lockers[grid]!.grid.items.findIndex((slot) => slot.id === serial)}"]`);
  };
  const said = (selector: string) => page.find(selector).textContent.replace(/\s+/g, ' ').trim();
  return { crew, have, board, id, orders, press, pick, page, refresh: () => desk.update(data()), data, said };
}
const rack = '.mlRack, .mlCopies, [data-preview], [data-copy]';

test('the melee slot reads its own blade, as a gun slot does, with no rack of the other patterns', () => {
  const { page, said, press } = storage();
  assert.ok(page.activeElement.matches('[data-mount=melee]'));
  assert.equal(page.find('[data-mount=melee]').getAttribute('aria-pressed'), 'true');
  assert.equal(page.querySelectorAll(rack).length, 0);
  assert.match(said('.cgInfo'), /Equipped · Melee.*Honorblade.*Standard issue.*Quick cut.*36.*Heavy.*84/);
  assert.doesNotMatch(said('.cgInfo'), /Shank|Cleaver|Estoc/);
  assert.equal(page.querySelectorAll('.cgInfo button').length, 0, 'standard issue cannot be moved, sold or locked');
  assert.equal(said('.cgBar [role=status]'), 'Choose a spare blade, then Equip melee.');
  press('[data-mount=utility]');
  assert.equal(page.find('[data-mount=melee]').getAttribute('aria-pressed'), 'false');
});

test('a spare blade equips as a spare gun does, by its own serial, and the slot goes back to standard issue', () => {
  const { board, id, orders, press, pick, page, data, said } = storage();
  const packed = board().storage[id]!.items[0]!;
  const locked = board().storage.vessel!.items.find((slot) => slot.locked)!;
  assert.deepEqual(fittingOrder(data(), 'melee', packed), { melee: 'shiv', item: packed.id });
  pick(packed.id);
  assert.match(said('.mlVs'), /Common Honorblade/);
  press('[data-fit=melee]');
  assert.equal(board().storage[meleeSlot(id)]!.items[0]!.id, packed.id);
  assert.match(said('.cgInfo'), /Equipped · Melee.*Uncommon · Equipped.*Shank/);
  // A blade chosen in storage goes on with a tap on the slot too.
  pick(locked.id);
  press('[data-mount=melee]');
  assert.equal(board().crew[0]!.meleeTier, 4);
  assert.ok(board().storage[meleeSlot(id)]!.items[0]!.locked);
  press('[data-mount=utility]');
  press('[data-mount=melee]');
  assert.equal(page.querySelectorAll(rack).length, 0);
  assert.match(said('.cgInfo'), /Isotope · Equipped · Locked.*Shank/);
  press('[data-do=lock]');
  assert.ok(!board().storage[meleeSlot(id)]!.items[0]!.locked);
  press('[data-do=lock]');
  press('[data-fit=melee]');
  assert.equal(board().storage[meleeSlot(id)]!.items.length, 0);
  assert.ok(board().storage.vessel!.items.find((slot) => slot.id === locked.id)!.locked);
  assert.deepEqual(orders, [
    { melee: 'shiv', item: packed.id },
    { melee: 'shiv', item: locked.id },
    { melee: 'honorblade' },
  ]);
});

test('a blade equipped while standard issue is read takes its place in the slot and the reading', () => {
  const { have, board, id, page, press, refresh, said } = storage();
  press('[data-mount=melee]');
  const spare = board().storage.vessel!.items.find((slot) => !slot.locked)!;
  have((roster) => {
    const blade = roster.goods!.find((one) => one.id === spare.id)!;
    Object.assign(blade, { where: meleeSlot(id), x: 0, y: 0 });
  });
  refresh();
  assert.match(said('.cgInfo'), /Equipped · Melee.*Isotope.*Shank/);
  assert.ok(page.activeElement.matches('[data-mount=melee]'));
});

test('a blade is upgraded to +10 as armor is: its price, a question first, and its + beside its name everywhere', () => {
  const { have, board, id, orders, press, pick, page, refresh, said, data } = storage();
  const packed = board().storage[id]!.items[0]!;
  pick(packed.id);
  assert.match(
    said('.cgInfo'),
    /Reinforcement.*\+0 \/ \+10.*Next \+1 · Quick \d+ · Heavy \d+.*4 Materials · 0 available.*Need 4 more/,
  );
  assert.ok(page.find('[data-fit=upgrade]').matches(':disabled'));
  have((roster) => addCargo(roster, 'material', 0, 40));
  refresh();
  press('[data-fit=melee]');
  assert.equal(said('[data-fit=upgrade]'), 'Upgrade +1');
  press('[data-fit=upgrade]');
  assert.match(said('.cgActions'), /Spend 4 Materials for \+1\?/);
  press('[data-do=cancel]');
  assert.equal(orders.length, 1, 'nothing spent');
  press('[data-fit=upgrade]');
  press('[data-do=spend]');
  assert.deepEqual(orders.at(-1), { protection: 'upgrade', item: packed.id });
  assert.equal(board().crew[0]!.meleePlus, 1);
  assert.match(said('[data-mount=melee]'), /Shank \+1/);
  assert.match(said('.cgInfo'), /Equipped · Melee.*Shank \+1.*\+1 \/ \+10/);
  const vessel = data().lockers.findIndex((bay) => bay.key === 'vessel');
  press('[data-fit=melee]');
  assert.match(cells(data(), data().lockers[vessel]!, vessel), /<span>\+1<\/span>/, 'and on its cell in storage');
  assert.match(meleeContents('shiv', 'Jovian', 1, 4), /Shank \+4/);
  assert.notEqual(meleeReadings('shiv', 1, 4), meleeReadings('shiv', 1));
});

test('a crew with no spare blade is told where to find one, as for armor', () => {
  const { have, press, refresh, said } = storage();
  have((roster) => {
    roster.goods = [];
  });
  refresh();
  press('[data-mount=melee]');
  assert.equal(said('.cgBar [role=status]'), 'No spare blade. Search containers or visit a faction desk.');
});

test('a found Common Honorblade stays in storage unless its own serial is explicitly chosen', () => {
  const { have, board, id, press, pick, orders, refresh } = storage();
  have((roster) => addCargo(roster, 'honorblade', 0, 1));
  refresh();
  const copy = board().storage.vessel!.items.find((slot) => slot.kind === 'honorblade')!;
  pick(board().storage[id]!.items[0]!.id);
  press('[data-fit=melee]');
  press('[data-fit=melee]');
  assert.deepEqual(orders.at(-1), { melee: 'honorblade' });
  assert.equal(board().storage[meleeSlot(id)]!.items.length, 0);
  pick(copy.id);
  press('[data-fit=melee]');
  assert.deepEqual(orders.at(-1), { melee: 'honorblade', item: copy.id });
  assert.equal(board().storage[meleeSlot(id)]!.items[0]!.id, copy.id);
});

test('locked blades explain extraction and sale without promising a dismantle action', () => {
  const { data, board } = storage();
  const blade = board().storage.vessel!.items.find((slot) => slot.locked)!;
  const panel = data();
  const vessel = panel.lockers.find((bay) => bay.key === 'vessel')!;
  const stored = inspectCargo(panel, vessel, blade);
  assert.match(stored, /Unlock to upgrade or sell/);
  assert.doesNotMatch(stored, /dismantle/i);
  const source = { ...vessel, key: 'source', name: 'Crate' };
  const field = inspectCargo({ lockers: [source] }, source, blade);
  assert.match(field, /Extract to keep/);
  assert.doesNotMatch(field, /dismantle/i);
});
