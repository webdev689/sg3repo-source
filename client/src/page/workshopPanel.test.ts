import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOUNDRY_MODELS, type Foundry } from '../../../shared/armory.ts';
import { addCargo, type ItemKey } from '../../../shared/crew/cargo.ts';
import { boardOf } from '../../../shared/crew/gearDesk.ts';
import { newRoster, pledge } from '../../../shared/crew/recruitRoster.ts';
import { transfer } from '../../../shared/crew/storage.ts';
import { awardGun } from '../../../shared/crew/workshop.ts';
import type { Catalog } from './fieldArmory.ts';
import { workshopPanel, type Bench } from './workshopPanel.ts';
import { gridTarget } from './workshopDesk.ts';

const maker = (name: Foundry) => ({ arms: [...FOUNDRY_MODELS[name]], intrinsic: '', rule: '', tech: '' });
const book: Catalog = {
  founders: {
    Crimson: maker('Crimson'),
    Jovian: maker('Jovian'),
    Saturnian: maker('Saturnian'),
    Dorset: maker('Dorset'),
  },
  types: [],
  icons: {},
};

function fixture(foundry: Foundry = 'Jovian') {
  const now = 1_780_000_000_000;
  const crew = pledge(newRoster('Kestrel'), foundry, Math.floor(now / 86400000), now, {
    seed: 73,
    points: 17,
    kills: 2,
  });
  const starter = crew.guns[0]!;
  const spare = awardGun(crew, 4, 3, 'spare', 'Field recovery.', 'burst');
  const pack = crew.soldiers[0]!.id;
  const show = (state: Partial<Bench> = {}) => workshopPanel(boardOf(crew), book, { gun: starter.id, pack, ...state });
  const pick = (item: ItemKey) => {
    const stack = boardOf(crew).cargo.find((one) => one.item === item);
    assert.ok(stack);
    return { hold: stack.hold, cell: stack.cell };
  };
  return { crew, starter, spare, show, pick };
}

test('a swap previews the parts gained and lost on the same serial without changing the board', () => {
  const { crew, starter, pick } = fixture();
  Object.assign(starter, { attachments: { mag: { item: 'extended', tier: 1 }, under: { item: 'laser', tier: 0 } } });
  addCargo(crew, 'light', 2, 1);
  addCargo(crew, 'grip', 4, 1);
  const board = boardOf(crew);
  const before = structuredClone(board);
  const show = (item: ItemKey) => workshopPanel(board, book, { gun: starter.id, pack: '', picked: pick(item) });
  const mag = show('light');
  assert.match(mag, /Preview · Uncommon Extended Mag → Rare Light Mag/);
  assert.match(mag, /data-wk="fit"[^>]*>Swap</);
  assert.match(mag, /Reload time<\/span><strong>1\.5<b class="wkGain"> → 1\.25 s/);
  assert.match(mag, /Magazine<\/span><strong>46<b class="wkLoss"> → 36</);
  assert.match(mag, /Total ammo<\/span><strong>690<b class="wkLoss"> → 600</);
  const grip = show('grip');
  assert.match(grip, /Recoil<\/span><strong>100<b class="wkGain"> → 70%/);
  assert.match(grip, /Spread<\/span><strong>91<b class="wkLoss"> → 100%/);
  assert.deepEqual(board, before);
});

test('only snipers highlight and preview long range sights', () => {
  const { crew, spare, show, pick } = fixture();
  addCargo(crew, 'scope', 4, 1);
  const picked = pick('scope');
  assert.match(show({ slot: 'sight' }), /class="wkDim"[^>]+aria-label="Long Range/);
  const carbine = show({ picked });
  assert.match(carbine, /data-wk="fit"[^>]* disabled>Snipers only/);
  assert.doesNotMatch(carbine, /Preview ·|wkGain|wkLoss/);
  assert.match(show({ gun: spare, slot: 'sight' }), /class="wkMatch"[^>]+aria-label="Long Range/);
  const sniper = show({ gun: spare, picked });
  assert.match(sniper, /Jovian \/ Sniper · Burst/);
  assert.match(sniper, /data-wk="fit" class="wkGo">Fit</);
  assert.match(sniper, /Range<\/span><strong>60<b class="wkGain"> → 78 m/);
});

test('legacy cadence and an explicit medium roll on the same art key show different Crimson readings', () => {
  const { starter, show } = fixture('Crimson');
  delete starter['archetype'];
  delete starter['attachments'];
  const legacy = show();
  assert.match(legacy, /Crimson \/ Carbine · High fire rate/);
  assert.match(legacy, /Fire rate<\/span><strong>780 RPM/);
  assert.match(legacy, /Heat limit<\/span><strong>36</);
  Object.assign(starter, { archetype: 'medium' });
  const medium = show();
  assert.match(medium, /Crimson \/ Carbine · Medium fire rate/);
  assert.match(medium, /Fire rate<\/span><strong>540 RPM/);
  assert.match(medium, /Vent time<\/span><strong>1\.5 s/);
  assert.match(medium, /Charge<\/span><strong>400</);
});

test('the rack distinguishes equipped and spare serials and supports an empty family', () => {
  const { starter, spare, show } = fixture();
  const rack = (filter: string) => Array.from(show({ filter }).matchAll(/data-serial="([^"]+)"/g), (hit) => hit[1]);
  assert.deepEqual(rack('carried'), [starter.id]);
  assert.deepEqual(rack('spare'), [spare]);
  assert.deepEqual(rack('Sniper'), [spare]);
  assert.deepEqual(rack('Carbine'), [starter.id]);
  assert.match(show({ filter: 'Shotgun' }), /No matching weapons/);
  assert.match(show(), /data-wk="dismantle"[^>]* disabled/);
  assert.match(show({ gun: spare }), /data-wk="dismantle" class="wkRisk">Dismantle/);
});

test('a full XP bar distinguishes the next unlock from active and future traits and still checks stock', () => {
  const { crew, starter, show } = fixture();
  Object.assign(starter, { level: 9, xp: 1000, rarity: 3, perks: ['Momentum', 'Deadeye', 'Entrenched'] });
  const before = show();
  assert.match(before, /Momentum <span class="wkActive">Active/);
  assert.match(before, /Deadeye <span class="">Upgrade to unlock/);
  assert.match(before, /Entrenched <span class="">Level 15/);
  assert.match(before, /Need 20 more/);
  assert.match(before, /data-wk="upgrade"[^>]* disabled/);
  addCargo(crew, 'material', 0, 20);
  assert.match(show(), /data-wk="upgrade" class="wkGo">Upgrade to Level 10/);
});

test('the fifth overcharge attempt is guaranteed and +10 has no further purchase action', () => {
  const { crew, starter, show } = fixture();
  Object.assign(starter, { level: 20, xp: 0, plus: 9, failures: 4 });
  addCargo(crew, 'anomalous', 0, 3);
  const last = show();
  assert.match(last, /Attempt 5 \/ 5 · Guaranteed/);
  assert.match(last, /data-wk="push" class="wkGo">Attempt \+10/);
  assert.match(show({ confirm: 'push' }), /Spend 3 Anomalous Material for a 100% chance at \+10/);
  Object.assign(starter, { plus: 10, failures: 0 });
  const capped = show();
  assert.match(capped, /Overcharge · \+10 \/ 10/);
  assert.match(capped, /All upgrades complete/);
  assert.doesNotMatch(capped, /data-wk="(?:upgrade|push)"|\+11|undefined|NaN/);
});

test('the keyboard can reach every vessel and pack cell without wrapping at the edges', () => {
  for (const [hold, width, size] of [
    ['vessel', 8, 64],
    ['crew', 6, 42],
  ] as const) {
    for (let cell = 0; cell < size; cell++) {
      const a = { hold, cell };
      const start = cell - (cell % width);
      assert.equal(gridTarget(a, 'Home'), start);
      assert.equal(gridTarget(a, 'End'), start + width - 1);
      assert.equal(gridTarget(a, 'Home', true), 0);
      assert.equal(gridTarget(a, 'End', true), size - 1);
      assert.equal(gridTarget(a, 'ArrowLeft'), cell % width === 0 ? cell : cell - 1);
      assert.equal(gridTarget(a, 'ArrowRight'), (cell + 1) % width === 0 ? cell : cell + 1);
      assert.equal(gridTarget(a, 'ArrowUp'), cell < width ? cell : cell - width);
      assert.equal(gridTarget(a, 'ArrowDown'), cell + width >= size ? cell : cell + width);
      assert.equal(gridTarget(a, 'Tab'), undefined);
    }
  }
});

test('empty mounts, an identical fit and a finish already applied never claim a preview', () => {
  const { crew, starter, show, pick } = fixture();
  Object.assign(starter, { attachments: { sight: { item: 'dot', tier: 2 } }, skin: 'solar' });
  addCargo(crew, 'dot', 2, 1);
  addCargo(crew, 'solar', 0, 1);
  assert.doesNotMatch(show({ slot: 'under' }), /Preview ·/);
  const same = show({ picked: pick('dot') });
  assert.match(same, /data-wk="fit"[^>]* disabled>Fitted/);
  assert.doesNotMatch(same, /Preview ·/);
  const solar = show({ picked: pick('solar') });
  assert.match(solar, /data-wk="skin"[^>]* disabled/);
  assert.doesNotMatch(solar, /Finish preview/);
  assert.match(show({ pane: 'weapon', slot: 'sight' }), /wkMobilePick[\s\S]*?data-wk="remove"[\s\S]*?wkIdentity/);
});

test('a packed sight needs storing first, and dismantling names each recovered fitting and its grade', () => {
  const { crew, spare, show, pick } = fixture();
  const stored = crew.guns.find((entry) => entry.id === spare)!;
  Object.assign(stored, { attachments: { sight: { item: 'scope', tier: 4 }, mag: { item: 'light', tier: 2 } } });
  addCargo(crew, 'optic', 0, 1);
  const stack = { hold: crew.soldiers[0]!.id, cell: 0 };
  transfer(crew, pick('optic'), stack.hold);
  const packed = show({ gun: spare, picked: stack });
  assert.match(packed, /Store before fitting/);
  assert.doesNotMatch(packed, /Replaces|Preview ·|data-wk="fit"/);
  assert.doesNotMatch(show({ gun: spare, slot: 'sight' }), /class="wkMatch"/);
  const warning = show({ gun: spare, confirm: 'dismantle' });
  assert.match(warning, /id="wkTerms">[^<]*Isotope Long Range, Rare Light Mag/);
});

test('a mount moves the tab stop to compatible inventory and reports when none fits', () => {
  const { crew, show, spare } = fixture();
  addCargo(crew, 'grip', 0, 1);
  addCargo(crew, 'scope', 1, 1);
  assert.match(show({ slot: 'sight' }), /No matching parts/);
  addCargo(crew, 'dot', 3, 1);
  assert.match(show({ slot: 'sight' }), /class="wkMatch" tabindex="0" data-cell="2"/);
  assert.match(show({ gun: spare, slot: 'sight' }), /class="wkMatch" tabindex="0" data-cell="1"/);
});
test('workshop separates foundry and carrier effects from upgrade damage and model mastery', () => {
  const { crew, starter } = fixture();
  const board = boardOf(crew);
  const catalog = {
    ...book,
    founders: {
      ...book.founders,
      Jovian: { ...maker('Jovian'), intrinsic: 'Hydraulic Pressure', rule: 'Pressure recovers.' },
    },
  };
  const crewMate = board.crew[0]!;
  const fitted = {
    ...board,
    crew: [{ ...crewMate, traits: [{ id: 'H1', name: 'Steady', text: 'Each shot adds 5% less recoil.' }] }],
    guns: board.guns.map((copy) => ({ ...copy, mastery: { level: 3, xp: 0 } })),
  };
  const show = workshopPanel(fitted, catalog, { gun: starter.id, pack: crewMate.id });
  assert.match(show, /Hydraulic Pressure.*Pressure recovers.*Steady.*5% less recoil/);
  assert.match(show, /\+30% weapon XP/);
  assert.match(show, /Damage [\d.]+ → [\d.]+/);
});
