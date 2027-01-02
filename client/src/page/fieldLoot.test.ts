import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quickCargo } from '../../../shared/fieldCargo.ts';
import type { CargoView, Choice, Paused } from '../platform/messages.ts';
import { fieldLoot } from '../platform/missionAccess.ts';
import { Menus } from './menu.ts';
import { cargoStyle } from './cargoStyle.ts';
import { fieldLootStyle } from './fieldLootStyle.ts';
import { deployedAt, pausedAt } from './pausedForTests.ts';
import { openPage, settled } from './deskPageForTests.ts';

const item = { id: 'field-1', kind: 'relic', x: 0, y: 0, count: 1, tier: 0 } as const;
const source = { width: 5, height: 4, items: [item] };
const pack = { width: 6, height: 5, items: [] };
const plain: CargoView = {
  label: 'Locker',
  pad: 0,
  opened: 2,
  revision: 4,
  pack,
  frags: 2,
  medkit: [],
};

const cargo: CargoView = { ...plain, source, index: 1 };

function search(change: Partial<Paused> = {}) {
  const page = openPage();
  page.body.innerHTML = '<main><div id="panel"></div><aside id="skip"></aside></main>';
  const sent: Choice[] = [];
  const menus = Object.create(Menus.prototype) as Menus;
  Object.assign(menus, {
    page,
    panel: page.find('#panel'),
    route: '',
    send: (message: { choice: Choice }) => sent.push(message.choice),
  });
  menus.open(deployedAt('operation', { shared: true, cargo, ...change }));
  return { menus, page, sent, card: page.find('#cgCard') };
}

test('only a field search with stock takes over the pause route', () => {
  const run = deployedAt('operation', { cargo });
  assert.ok(fieldLoot(run));
  assert.ok(!fieldLoot(pausedAt('operation', { cargo })));
  const others: Partial<Paused>[] = [
    { context: 'vessel' },
    { context: 'city' },
    { practice: true },
    { drill: true },
    { openSocial: true },
    { inspectBuffs: true },
    { focus: 'utility' },
    { rescue: { order: 'Rescue', action: 'Help', hint: 'Help' } },
    { cargo: plain },
    { cargo: { ...cargo, source: { ...source, items: [] } } },
  ];
  for (const other of others) assert.ok(!fieldLoot({ ...run, ...other }), JSON.stringify(other));
});

test('the field grids open directly without taking stock or mounting the crew and settings screens', async () => {
  const { menus, page, sent, card } = search({ alone: true });
  assert.ok(card.open && card.closest('.view-loot'));
  assert.equal(page.querySelector('#pauseView3,#pauseTab0,#packGrid,#sortPack,#account'), null);
  assert.equal(page.querySelectorAll('.cgGrid').length, 2);
  assert.equal(page.activeElement, page.find('.cgSlot'));
  assert.equal(page.find('.pPaused').textContent, 'Paused');
  assert.match(page.find('[role=status]').textContent, /Shift/);
  assert.deepEqual(sent, []);
  page.find('[data-cargo-tool=take]').click();
  assert.deepEqual(sent, [{ kind: 'cargo', command: quickCargo(cargo) }]);
  menus.heard({
    kind: 'cargoView',
    cargo: {
      ...cargo,
      revision: 5,
      source: { ...source, items: [] },
      pack: { ...pack, items: [item] },
    },
  });
  assert.ok(card.open);
  assert.ok(page.find('[data-cargo-tool=take]').disabled);
  assert.equal(page.find('[data-grid="1"] .cgSlot').getAttribute('aria-pressed'), 'true');
  assert.match(page.find('[data-do=transfer]').textContent, /Put back/);
  page.press('Escape');
  await settled();
  assert.equal(card.open, false);
  assert.deepEqual(sent.slice(1), [{ kind: 'resume' }]);
});

test('a live search keeps the boundary clock, selection and input hints without rebuilding the grid', () => {
  const { menus, page } = search({ touch: true });
  const item = page.activeElement;
  assert.match(page.find('[role=status]').textContent, /Hold and drag/);
  assert.equal(page.find('[data-live]').textContent, 'Mission live');
  menus.heard({ kind: 'returnClock', reading: '2.4 s' });
  assert.match(page.find('[data-return]').textContent, /Return to mission area · 2.4 s/);
  menus.heard({ kind: 'cargoView', cargo: { ...cargo, frags: 1 } });
  assert.equal(page.activeElement, item);
  menus.heard({ kind: 'returnClock', reading: null });
  assert.equal(page.find('[data-live]').textContent, 'Mission live');
});

test('the dialog retires once when the search loses reach, changes soldiers or reopens elsewhere', async () => {
  for (const next of [plain, { ...cargo, pad: 1 }, { ...cargo, opened: 3 }]) {
    const { menus, page, sent, card } = search({ pad: true });
    assert.match(page.find('[role=status]').textContent, /LB/);
    menus.heard({ kind: 'cargoView', cargo: next });
    menus.heard({ kind: 'cargoView', cargo });
    await settled();
    assert.ok(!card.open);
    assert.deepEqual(sent, [{ kind: 'resume' }]);
  }
});

test('storage and pause share their scale, and the field overlay sizes both grids on the same dialog', () => {
  assert.ok(cargoStyle.endsWith(fieldLootStyle));
  assert.equal(cargoStyle.slice(0, -fieldLootStyle.length).match(/--cell:/g)?.length, 1);
  const scales = Array.from(fieldLootStyle.matchAll(/([^{}]+)\{[^{}]*--cell:/g), (match) => match[1]!.trim());
  assert.ok(scales.length && scales.every((host) => host === '.view-loot #cgCard'));
  assert.match(fieldLootStyle, /var\(--source-cols\) \+ var\(--pack-cols\)/);
  assert.match(fieldLootStyle, /::backdrop\{[^}]*backdrop-filter:none/);
  assert.match(cargoStyle, /:is\(#cgCard,#pause \.cgMini,#pause \.pGrid\),#envoy #wk \.wkGrid\{--cell:/);
  assert.doesNotMatch(cargoStyle, /:has\(b\) \.cgArt/);
  assert.ok(cargoStyle.includes('repeat(var(--cols),var(--cell))'));
  assert.ok(cargoStyle.includes('repeat(var(--rows),var(--cell))'));
  assert.doesNotMatch(cargoStyle, /width:min\(100%,calc\(var\(--cols\)/);
});
