import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { addCargo, countCargo, STACK_MOST } from '../../../shared/crew/cargo.ts';
import { now } from '../../../shared/crew/crewForTests.ts';
import { badgeXP, requests } from '../../../shared/crew/factionDesk.ts';
import { marketDesk } from '../../../shared/crew/marketDesk.ts';
import { openDesk } from './deskPageForTests.ts';

beforeEach(() => {
  globalThis.fetch = () => Promise.reject(Error('no art'));
});
const visit = { index: 0, market: { id: 'Crimson' } } as const;

test('an envoy switches between recruits and a live exchange. A confirmed delivery unlocks a crate and a promotion path', async () => {
  const { page, press, orders, crew } = await openDesk({ index: 0 }, (roster) => {
    addCargo(roster, requests(roster, 'Crimson', now)[1]!.item, 0, 1);
  });
  const read = () => marketDesk(crew.open, crew.owner.alias, 'Crimson', now);
  await press('#evTrade');
  assert.ok(page.find('.fxHold [data-needed]'));
  assert.ok(page.find('.fxTile[data-state="LV 2"]'));
  await press('[data-tab=requests]');
  await press('[data-job="1"]');
  await press('#evCancel');
  assert.equal(orders.length, 0);
  await press('[data-job="1"]');
  await press('[data-pay]');
  assert.equal(read().standing!.level, 2);
  assert.equal(page.find('[data-job="1"]').disabled, true);
  await press('[data-tab=rewards]');
  await press('[data-unseal]');
  await press('[data-pay]');
  assert.equal(read().badges, 1);
  await press('[data-recipient="0"]');
  await press('[data-pay]');
  assert.equal(read().badges, 0);
  assert.equal(crew.crew().soldiers[0]!.points, badgeXP);
  await press('[data-tab=trade]');
  assert.equal(page.querySelector('.fxTile[data-state="LV 2"]'), null);
  assert.equal(page.querySelector('.fxHold [data-needed]'), null);
  await press('[data-tab=recruits]');
  assert.ok(page.find('#evTrade'));
});

test('a partial vessel sale uses the quantity shown. Closing its confirmation spends nothing', async () => {
  const { press, orders, crew } = await openDesk(visit, (roster) => addCargo(roster, 'material', 0, 7));
  const before = countCargo(crew.crew(), 'material');
  await press('.cgSlot[data-kind=material]');
  await press('[data-key="0"]');
  await press('[data-key="2"]');
  await press('#mkBuy');
  await press('#evCancel');
  assert.equal(orders.length, 0);
  await press('#mkBuy');
  await press('[data-pay]');
  assert.equal(countCargo(crew.crew(), 'material'), before - 2);
  const trade = orders[0];
  assert.ok(trade?.desk === 'market');
  assert.equal(trade.order.quantity, 2);
});

test('the pad can choose a lot, recover focus from inspection, then hand in a marked find exactly once', async () => {
  const { tap, page, orders } = await openDesk(visit, (roster) => {
    addCargo(roster, requests(roster, 'Crimson', now)[0]!.item, 0, 1);
  });
  assert.equal(page.activeElement.getAttribute('data-item'), '0');
  await tap(15);
  assert.equal(page.activeElement.getAttribute('data-item'), '1');
  await tap(2);
  assert.ok(page.find('dialog[open]'));
  await tap(1);
  assert.equal(page.activeElement.id, 'sfOpen');
  for (let i = 0; i < 20 && page.activeElement.getAttribute('data-tab') !== 'requests'; i++) await tap(12);
  assert.equal(page.activeElement.getAttribute('data-tab'), 'requests');
  await tap(0);
  for (let i = 0; i < 6 && !page.activeElement.hasAttribute('data-job'); i++) await tap(13);
  assert.ok(page.activeElement.hasAttribute('data-job'));
  await tap(0);
  assert.equal(page.activeElement.id, 'evCancel');
  await tap(15);
  assert.ok(page.activeElement.hasAttribute('data-pay'));
  await tap(0);
  assert.equal(orders.length, 1);
  assert.equal(page.find('[data-job="0"]').disabled, true);
});

test('locked gear and service items replace the previous bid and retain a working inspection', async () => {
  const { page, press, orders, tap } = await openDesk(visit, (roster) => {
    addCargo(roster, 'material', 0, 8);
    addCargo(roster, 'siegeVest', 4, 1, true);
    addCargo(roster, 'badge', 0, 1);
  });
  await press('.cgSlot[data-kind=material]');
  const stale = page.find('#mkBuy');
  await press('.cgSlot[data-kind=siegeVest]');
  assert.equal(page.querySelector('#mkBuy'), null);
  assert.match(page.find('.fxFocus').textContent, /Locked/);
  assert.match(page.find('.mkLine').textContent, /Isotope.*Siege vest/is);
  assert.equal(page.find('.cgSlot[data-kind=siegeVest]').getAttribute('aria-pressed'), 'true');
  stale.click();
  assert.equal(page.querySelector('.evConfirm'), null);
  await tap(2);
  assert.match(page.find('dialog[open]').textContent, /Unlock this item/);
  await tap(1);
  await press('.cgSlot[data-kind=badge]');
  await press('[data-visit=rewards]');
  assert.match(page.find('.fxRewards').textContent, /Badge of Honor/);
  assert.equal(orders.length, 0);
});

test('locking the viewed stack elsewhere dismisses a pending sale without exposing a different bid', async () => {
  const { page, press, orders, elsewhere } = await openDesk(visit, (roster) => {
    addCargo(roster, 'material', 0, 16);
    addCargo(roster, 'wire', 0, 8);
  });
  await press('.cgSlot[data-kind=material]');
  await press('[data-key="0"]');
  await press('#mkBuy');
  assert.ok(page.find('.evConfirm').open);
  await elsewhere((roster) => {
    roster.goods!.find((entry) => entry.kind === 'material')!.locked = true;
  });
  assert.equal(page.querySelector('.evConfirm'), null);
  assert.equal(page.querySelector('#mkBuy'), null);
  assert.match(page.find('.mkLine').textContent, /Materials/);
  assert.equal(page.find('.cgSlot[data-kind=material]').getAttribute('aria-pressed'), 'true');
  assert.equal(orders.length, 0);
});

test('a smaller sale never silently reverts to selling all after the crew balance changes', async () => {
  const { page, press, elsewhere, crew } = await openDesk(visit, (roster) => addCargo(roster, 'wire', 0, 20));
  await press('.cgSlot[data-kind=wire]');
  await press('[data-key="0"]');
  await press('[data-key="2"]');
  await elsewhere((roster) => roster.credits++);
  assert.equal(page.find('.fxQuantity output').textContent, '×2');
  await press('#mkBuy');
  assert.match(page.find('#evQuestion').textContent, /Sell 2 × Wiring spool/);
  await press('[data-pay]');
  assert.equal(countCargo(crew.crew(), 'wire'), 18);
  assert.equal(page.find('.fxQuantity output').textContent, '×2');
});

test('a standing milestone opens the exact locked sample and cannot spend credits', async () => {
  const { page, press, orders } = await openDesk(visit);
  await press('[data-tab=requests]');
  const steps = page.querySelectorAll('[data-lot]');
  assert.equal(steps.length, 5);
  const second = steps[1]!.getAttribute('data-lot');
  await press('[data-next]');
  assert.equal(page.activeElement.getAttribute('data-item'), second);
  assert.match(page.find('.fxFocus').textContent, /15 more standing/);
  assert.equal(page.querySelector('#mkBuy'), null);
  assert.equal(orders.length, 0);
});

test('the next badge names its promotion, and locked service awards show the correct reason', async () => {
  const { page, press, crew } = await openDesk(visit, (roster) => {
    addCargo(roster, 'badge', 0, 2);
    addCargo(roster, 'badge', 0, 3, true);
    addCargo(roster, 'crateCrimson', 0, 4, true);
  });
  await press('[data-tab=rewards]');
  assert.match(page.find('.fxRewards').textContent, /3 locked/);
  assert.match(page.find('.fxRewards').textContent, /4 locked/);
  assert.equal(page.find('[data-unseal]').disabled, true);
  await press('[data-recipient="0"]');
  await press('[data-pay]');
  assert.match(page.find('[data-recipient="0"]').textContent, /5 XP to Trooper.*Promotion/);
  await press('[data-recipient="0"]');
  assert.match(page.find('.fxTerms').textContent, /5 → 10.*Promotion to Trooper/);
  await press('[data-pay]');
  assert.match(page.find('#evNotice').textContent, /Promoted to Trooper/);
  assert.equal(page.find('[data-recipient="0"]').disabled, true);
  assert.equal(countCargo(crew.crew(), 'badge'), 3);
});

test('a pad can move directly between the selected vessel slot and its sale controls', async () => {
  const { page, press, tap } = await openDesk(visit, (roster) => addCargo(roster, 'wire', 0, 15));
  await press('.cgSlot[data-kind=wire]');
  await tap(14);
  assert.equal(page.activeElement.getAttribute('data-key'), '0');
  await tap(0);
  assert.equal(page.find('.fxQuantity output').textContent, '×1');
  page.find('#mkBuy').focus();
  await tap(15);
  assert.equal(page.activeElement.getAttribute('data-kind'), 'wire');
  page.find('[data-item]').focus();
  await tap(15);
  assert.equal(page.activeElement.getAttribute('data-item'), '1');
});

test('a full stack blocks a delivery or crate before confirmation and removes the ready marker', async () => {
  const { page, press, orders } = await openDesk(visit, (roster) => {
    addCargo(roster, requests(roster, 'Crimson', now)[0]!.item, 0, 1);
    addCargo(roster, 'crateCrimson', 0, STACK_MOST);
    addCargo(roster, 'badge', 0, STACK_MOST);
  });
  await press('[data-tab=requests]');
  assert.equal(page.find('[data-job="0"]').disabled, true);
  assert.match(page.find('[data-job="0"]').textContent, /Crate limit reached/);
  assert.equal(page.querySelector('[data-tab=requests] b'), null);
  assert.equal(page.querySelector('[data-ready]'), null);
  await press('[data-tab=rewards]');
  assert.match(page.find('.fxRewards').textContent, /Storage limit reached for Badge of Honor/);
  assert.equal(page.find('[data-unseal]').disabled, true);
  assert.equal(orders.length, 0);
});

test('selling upgraded armor shows the exact grade, upgrade and serial before it leaves the vessel', async () => {
  let serial = '';
  const { page, press, crew } = await openDesk(visit, (roster) => {
    addCargo(roster, 'siegeVest', 4, 1);
    // A recruit can wear another Siege vest. Only the new, stowed serial is for sale.
    const vest = roster.goods!.at(-1)!;
    vest.plus = 10;
    serial = vest.id;
  });
  await press('.cgSlot[data-kind=siegeVest]');
  await press('#mkBuy');
  assert.match(page.find('#evQuestion').textContent, /Isotope Siege vest \+10/i);
  assert.ok(page.find('.evConfirm').textContent.includes('Serial ' + serial));
  await press('#evCancel');
  assert.equal(countCargo(crew.crew(), 'siegeVest', 4), 1);
  assert.ok(crew.crew().goods!.some((piece) => piece.id === serial && piece.plus === 10));
});

test('a Sol Court faction sells a graded blade and quotes only the purchased serial', async () => {
  const id = 'Saturnian';
  const { page, press, crew, orders } = await openDesk({ index: 2, market: { id } }, (roster) => {
    roster.credits = 1000;
  });
  const read = () => marketDesk(crew.open, crew.owner.alias, id, now);
  const index = (tier: number) => read().items.findIndex(({ item }) => item.kind === 'melee' && item.tier === tier);
  await press('[data-group="5"]');
  await press(`[data-item="${index(4)}"]`);
  assert.match(page.find('.fxFocus').textContent, /Isotope.*Unlock at faction level 5/s);
  assert.equal(page.querySelector('#mkBuy'), null);
  await press(`[data-item="${index(0)}"]`);
  assert.match(
    page.find('.fxFocus').textContent,
    /Common.*Estoc.*Quick cut.*32.*Heavy.*74.*Upgrade with materials to \+10/s,
  );
  await press('#sfOpen');
  assert.match(page.find('dialog[open]').textContent, /3\.8 m.*520 ms.*4\.2 m.*980 ms/s);
  assert.doesNotMatch(page.find('dialog[open]').textContent, /weapon XP|mastery/i);
  await press('#sfClose');
  await press('#mkBuy');
  assert.match(page.find('.evConfirm').textContent, /Buy Common Estoc.*900 Credits/s);
  await press('#evCancel');
  assert.equal(orders.length, 0);
  await press('#mkBuy');
  await press('[data-pay]');
  assert.equal(read().credits, 900);
  assert.match(page.find('.fxFocus').textContent, /Sold out today/);
  const piece = read().vessel!.items.find(({ kind }) => kind === 'estoc')!;
  assert.equal(piece.tier, 0);
  await press('.fxHold .cgSlot[data-kind=estoc]');
  assert.ok(page.find('.fxFocus').textContent.includes('Serial ' + piece.id));
  await press('#mkBuy');
  assert.match(page.find('.evConfirm').textContent, /Common Estoc.*25 Credits/s);
  await press('[data-pay]');
  assert.equal(read().credits, 925);
  assert.equal(page.querySelector('.fxHold .cgSlot[data-kind=estoc]'), null);
});
