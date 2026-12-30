import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOUNDRY_MODELS, type Foundry } from '../../../shared/armory.ts';
import { addCargo, type ItemKey, parts } from '../../../shared/crew/cargo.ts';
import { materialLimit } from '../../../shared/cargo.ts';
import { boardOf } from '../../../shared/crew/gearDesk.ts';
import { newRoster, pledge } from '../../../shared/crew/recruitRoster.ts';
import { type Supply, transfer } from '../../../shared/crew/storage.ts';
import { awardGun } from '../../../shared/crew/workshop.ts';
import type { Catalog } from './fieldArmory.ts';
import { packable, roomFor, workshopPanel, type Bench } from './workshopPanel.ts';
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
  /** Fills the pack, cell by cell: with `first`, then with grenades but for the last `free`. */
  const fill = (free: number, ...first: Omit<Supply, 'id'>[]) => {
    const { width, height } = boardOf(crew).storage[pack]!;
    const cells = width * height;
    crew.goods = (crew.goods ?? []).filter(({ where }) => where !== pack);
    for (let cell = 0; cell < cells - free; cell++) {
      crew.itemSerial = (crew.itemSerial ?? 0) + 1;
      const item = first[cell] ?? { kind: 'frag', tier: 0, count: 1 };
      const place = { where: pack, x: cell % width, y: Math.floor(cell / width) };
      crew.goods.push({ id: 'i' + crew.itemSerial.toString(36), ...place, ...item });
    }
    return cells;
  };
  return { crew, starter, spare, show, pick, fill };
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
  assert.match(show({ confirm: 'push' }), /Spend 3 Anomalous Materials for a 100% chance at \+10/);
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

test('a locked spare is not broken down, and the line beside the button says what to do first', () => {
  const { crew, spare, show } = fixture();
  crew.guns.find(({ id }) => id === spare)!.locked = true;
  const [, line, button] = /wkBreak"><span>([^<]*)<\/span>(<button[^>]*data-wk="dismantle"[^>]*>)/.exec(
    show({ gun: spare }),
  )!;
  assert.equal(line, 'Unlock this weapon in storage first.');
  assert.match(button!, / disabled>$/);
});

test('the hold and the pack say the room they have, as the storage does', () => {
  const { show, fill } = fixture();
  const cells = fill(2);
  assert.match(show(), new RegExp(`<h3>Starfarer pack</h3><small>${cells - 2} / ${cells} cells</small>`));
  assert.match(show(), /<h3>Vessel storage<\/h3><small>10 \/ 120 cells<\/small>/, 'the spare sniper alone');
});

test('a stack is sent to a pack only where it fits or joins its like, and the reason stands beside the button', () => {
  const { crew, show, pick, fill } = fixture();
  addCargo(crew, 'material', 0, 3);
  const pack = (units?: number) => {
    const picked = show({ picked: pick('material'), ...(units && { units }) });
    const [, disabled] = /data-wk="pack"[^>]*?( disabled)?>Pack</.exec(picked)!;
    assert.equal(/No room in this pack|Pack space ·/.test(picked), !!disabled);
    const sent = () => transfer(structuredClone(crew), pick('material'), crew.soldiers[0]!.id, units);
    if (disabled) assert.throws(sent, /Make room there first/);
    else sent();
    return !disabled;
  };
  const materials = { kind: 'material', tier: 0, count: 1 } as const;
  fill(1);
  assert.equal(pack(), true, 'one cell is free');
  fill(0);
  assert.equal(pack(), false, 'none is');
  fill(0, materials);
  assert.equal(pack(), true, 'they join the materials there');
  fill(0, { ...materials, count: materialLimit(materials)! - 1 });
  assert.deepEqual([pack(), pack(1)], [false, true], 'one more is all a cell can take');
  fill(0, { ...materials, locked: true });
  assert.equal(pack(), false, 'what is locked stays apart');
});

test('what is locked in the hold is no stock to spend, and says to unlock it first', () => {
  const { crew, starter } = fixture();
  Object.assign(starter, { level: 9, xp: 1000 });
  addCargo(crew, 'material', 0, 24);
  addCargo(crew, 'grip', 2, 1);
  addCargo(crew, 'wire', 0, 2);
  for (const stack of crew.goods!) stack.locked = true;
  const board = boardOf(crew);
  const cargo = board.cargo.map((stack) => ({ ...stack, locked: true }));
  const show = (state: Partial<Bench> = {}) =>
    workshopPanel({ ...board, cargo }, book, { gun: starter.id, pack: '', ...state });
  const picked = (item: ItemKey) => {
    const { hold, cell } = cargo.find((stack) => stack.item === item)!;
    return show({ picked: { hold, cell } });
  };
  assert.match(show(), /<span>Materials <b>0<\/b>/);
  assert.match(show(), /20 × Materials · Unlock your Materials in storage first\./);
  assert.match(show(), /data-wk="upgrade"[^>]* disabled/);
  assert.match(show({ slot: 'under' }), /No matching parts in vessel storage/);
  assert.match(picked('grip'), /title="Grip · Rare ×1 · Locked"/);
  assert.match(picked('grip'), /Unlock in storage before fitting\./);
  assert.doesNotMatch(picked('grip'), /data-wk="fit"|Preview ·/);
  assert.match(picked('material'), /Unlock in storage before upgrading\./);
  assert.match(picked('wire'), /Unlock in storage before selling\./);
});

test('storage separates Vendor quotes and scrap returns, and packs only what fits', () => {
  const { crew, show, pick, fill } = fixture();
  addCargo(crew, 'surveyCamera', 0, 5);
  addCargo(crew, 'seizedMotor', 0, 3);
  addCargo(crew, 'grip', 0, 5);
  addCargo(crew, 'bentPlate', 0, 1, true);
  fill(2);
  const pack = crew.soldiers[0]!.id;
  const board = boardOf(crew);
  const capacity = (key: ItemKey) =>
    packable(
      board,
      pack,
      board.cargo.find((stack) => stack.item === key)!,
    );
  assert.equal(capacity('surveyCamera'), 3);
  assert.equal(capacity('seizedMotor'), 3);
  assert.equal(capacity('grip'), 2);
  assert.match(show({ picked: pick('surveyCamera') }), /Vendor · 60 Credits for ×5/);
  assert.match(show({ picked: pick('bentPlate') }), /Unlock in storage before dismantling/);
  const motor = show({ picked: pick('seizedMotor') });
  assert.match(motor, /Dismantle in storage for 6 Materials/);
  assert.doesNotMatch(motor, /Vendor · |Store before upgrading/);
  transfer(crew, pick('grip'), pack, 2);
  const packed = boardOf(crew).storage[pack]!.items.filter((slot) => slot.kind === 'grip');
  assert.deepEqual(
    packed.map((slot) => slot.count),
    [1, 1],
  );
});

test('a packed serial cannot collide with a transfer preview for one or several new stacks', () => {
  const { crew, show, pick } = fixture();
  const pack = crew.soldiers[0]!.id;
  crew.itemSerial = 2;
  crew.goods = [
    { id: 'i1', kind: 'frag', tier: 0, count: 1, where: pack, x: 0, y: 0 },
    { id: 'i2', kind: 'material', tier: 0, count: 9, where: pack, x: 1, y: 0 },
  ];
  addCargo(crew, 'material', 0, 12);
  const board = boardOf(crew);
  const before = structuredClone(board);
  const stock = board.cargo.find((slot) => slot.hold === 'vessel')!;
  const picked = pick('material');
  assert.match(show({ picked }), /data-wk="pack" class="">Pack</);
  for (const units of [1, 2, 11, 12]) {
    assert.ok(roomFor(board, pack, stock, units));
    transfer(structuredClone(crew), picked, pack, units);
  }
  for (const units of [0, -1, 1.5, 13, NaN]) assert.equal(roomFor(board, pack, stock, units), false);
  assert.deepEqual(board, before);
});

test('every locked fitting remains visible and reachable beyond the eighth vessel row', () => {
  const { crew, show } = fixture();
  for (const item of parts)
    for (let tier = 0; tier < 5; tier++) for (const locked of [false, true]) addCargo(crew, item, tier, 1, locked);
  const board = boardOf(crew);
  assert.equal(board.cargo.length, 70);
  const last = { hold: 'vessel', cell: 69 };
  const markup = show({ picked: last });
  assert.match(markup, /tabindex="0" data-cell="69"[^>]*Locked/);
  assert.equal(gridTarget({ hold: 'vessel', cell: 61 }, 'ArrowDown', false, 70), 69);
  assert.equal(gridTarget(last, 'ArrowDown', false, 70), 69);
  assert.equal(gridTarget(last, 'End', true, 70), 71);
  assert.equal(gridTarget(last, 'Home', false, 70), 64);
});

test('a large stack offers the exact amount that fits after topping up unlocked piles', () => {
  const { crew, show, pick, fill } = fixture();
  addCargo(crew, 'material', 0, 65535);
  const material = { kind: 'material', tier: 0, count: 7 } as const;
  fill(2, material, { ...material, locked: true });
  const board = boardOf(crew);
  const stack = board.cargo.find((slot) => slot.hold === 'vessel' && slot.item === 'material')!;
  const pack = crew.soldiers[0]!.id;
  const picked = pick('material');
  assert.equal(packable(board, pack, stack), 23);
  assert.match(show({ picked }), /Pack space · 23 of 65,535/);
  const order = show({ picked, units: 23 });
  assert.match(order, /data-quantity="23" aria-pressed="true">Max · 23/);
  assert.match(order, /data-wk="pack" class="">Pack/);
  assert.match(order, /class="wkCount">× 65,535/);
  assert.throws(() => transfer(structuredClone(crew), picked, pack, 24), /Make room/);
  transfer(crew, picked, pack, 23);
  assert.equal(boardOf(crew).cargo.find((slot) => slot.hold === 'vessel' && slot.item === 'material')?.count, 65512);
});
