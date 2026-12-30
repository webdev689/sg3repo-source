import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enlist } from './crewForTests.ts';
import { marketKey } from './market.ts';
import { marketDesk, type MarketOrder } from './marketDesk.ts';
import { cap } from './marketLimits.ts';
import { marketStats } from './marketWeapon.ts';
import { newRoster, storeGun, type Roster } from './recruitRoster.ts';
import { recruitFile } from './recruitSave.ts';
import { boardOf } from './gearDesk.ts';
import { workshopDesk } from './workshop.ts';
import { crewKeys } from './starfarer.ts';

function counter() {
  const owner = 'Heron',
    maker = 'Crimson';
  const { primary: key, legacy } = crewKeys(owner);
  // A new crew has no Credits and no standing: this one has earned both.
  const market = { version: 1, patches: 0, outfits: [], glyphs: [], weapons: [], lastPurchase: 0 };
  const factions = { [maker]: { points: cap, opened: 0 } };
  const records = new Map([
    [legacy, JSON.stringify({ ...newRoster(owner), credits: 2000, market: { ...market, factions } })],
  ]);
  const open = () => ({
    getItem: (name: string) => records.get(name) ?? null,
    setItem: (name: string, value: string) => {
      records.set(name, value);
    },
  });
  enlist(open, owner, maker, 0);
  const view = (order?: MarketOrder, time = 0) => marketDesk(open, owner, maker, time, order);
  const read = () => JSON.parse(records.get(key)!) as Roster;
  const save = (crew: Roster) => records.set(key, JSON.stringify(crew));
  const order = (time = 0, slot = 0) => {
    const desk = view(undefined, time);
    return { key: marketKey(desk.items[slot]!.item), revision: desk.revision };
  };
  const inventory = () => boardOf(recruitFile(open, owner).crew!);
  function legacyPurchase() {
    const crew = read();
    const gun = storeGun(crew, 0, 'Purchased at Sol Court.');
    crew.market = {
      version: 1,
      patches: 0,
      outfits: [],
      glyphs: [],
      lastPurchase: 0,
      factions,
      weapons: [{ foundry: maker, variant: 0, gun }],
    };
    save(crew);
    return crew;
  }
  return { view, read, save, order, open, owner, inventory, legacyPurchase };
}

test('an envoy’s previews match issued serials without allocating IDs while browsing, including handguns', () => {
  for (const [time, slot] of [
    [0, 0],
    [86400000, 1],
  ] as const) {
    const { view, read, order, inventory } = counter();
    const before = read();
    const sample = view(undefined, time).items[slot]!.weapon!;
    assert.ok(sample.nickname);
    assert.deepEqual([sample.source, sample.id, sample.level, sample.xp], ['issue', '', 1, 0]);
    if (time) assert.ok(sample.variant === 8 || sample.variant === 9);
    assert.deepEqual(read(), before);
    const paid = view(order(time, slot), time).items[slot]!;
    assert.equal(paid.remaining, 0);
    assert.deepEqual(inventory().guns[0]!.weapon, { ...sample, id: read().guns[0]!.id, source: 'owned' });
  }
});

test('an existing serial sharing a vendor’s art key never changes the lot or its firing cadence', () => {
  const { view, read, save, order, legacyPurchase, inventory } = counter();
  const time = 2 * 86400000;
  const before = view(undefined, time).items[1]!;
  assert.equal(before.weapon?.variant, 0);
  assert.equal(before.weapon?.archetype, 'medium');
  const crew = legacyPurchase();
  Object.assign(crew.guns[0]!, { level: 12, xp: 80 });
  save(crew);
  assert.deepEqual(view(undefined, time).items[1], before);
  view(order(time, 1), time);
  // An order pins what lies loose in the vessel. Nothing else of the serial changes.
  assert.deepEqual({ ...read().guns[0], stowed: undefined }, { ...crew.guns[0], stowed: undefined });
  assert.deepEqual(read().market!.weapons, crew.market!.weapons);
  assert.equal(inventory().guns.find(({ id }) => id === read().guns[1]!.id)?.weapon?.archetype, 'medium');
});

test('an imported serial is never reissued after the last copy is dismantled', () => {
  const { open, owner, view, read, save, order, legacyPurchase, inventory } = counter();
  const crew = legacyPurchase();
  delete crew.gunSerial;
  save(crew);
  const gun = crew.guns[0]!.id;
  workshopDesk(open, owner, { kind: 'dismantle', gun, revision: inventory().revision });
  assert.deepEqual(read().guns, []);
  assert.deepEqual(read().market!.weapons, []);
  view(order());
  const fresh = read();
  assert.notEqual(fresh.guns[0]!.id, gun);
  assert.equal(fresh.guns[0]!.purchased, true);
  assert.deepEqual(fresh.market!.weapons, []);
});

test('already paid legacy handguns are honored once without adding vendor stock', () => {
  const { view, read, save, order, legacyPurchase } = counter();
  const crew = legacyPurchase();
  const stock = view().items;
  crew.market!.weapons.push({ foundry: crew.faction!, variant: 9 });
  save(crew);
  assert.deepEqual(view().items, stock);
  assert.equal(read().guns.length, 1);
  view(order());
  const after = read();
  assert.equal(after.guns.length, 3);
  assert.equal(after.guns.filter(({ type }) => type === 9).length, 1);
  assert.equal(after.market!.weapons[1]!.gun, after.guns[2]!.id);
  view(order(0, 1));
  assert.equal(read().guns.length, 4);
  assert.deepEqual(read().market!.weapons, after.market!.weapons);
});

test('a legacy serial keeps its own upgrades, XP and perk order when another copy exists', () => {
  const { read, save, inventory, legacyPurchase, open, owner } = counter();
  const crew = legacyPurchase();
  const gun = crew.guns[0]!;
  crew.guns.unshift({ ...gun, id: 'gz', level: 18 });
  Object.assign(gun, {
    level: 6,
    xp: 650,
    rarity: 2,
    perks: ['Executioner', 'Last Reserve'],
    upgrades: { mag: 2, reload: 1, capacity: 1, rpm: 1, range: 1, damage: 4 },
  });
  save(crew);
  const current = inventory();
  assert.equal(current.guns.length, 2);
  const copy = current.guns.find(({ id }) => id === gun.id)!.weapon!;
  assert.equal(copy.id, gun.id);
  assert.deepEqual([copy.level, copy.xp, copy.perLevel, copy.cap, copy.rarity], [6, 650, 1000, 20, 'Rare']);
  assert.deepEqual(
    copy.perks.map(({ name, level, active, remaining }) => [name, level, active, remaining]),
    [
      ['Executioner', 5, true, 0],
      ['Last Reserve', 10, false, 3350],
    ],
  );
  assert.match(copy.perks[1]!.text, /below 20%/);
  const base = Object.freeze({ name: 'Auto', damage: 10, rpm: 780, range: 18, reload: 1.5, mag: 36, capacity: 600 });
  assert.deepEqual(marketStats(base, copy), {
    name: 'Auto',
    damage: 12.1,
    rpm: 811.2,
    range: 18.72,
    reload: 1.5 / 1.04,
    mag: 40,
    capacity: 630,
  });
  assert.deepEqual(read(), crew);
  gun.xp = 660;
  save(crew);
  assert.notEqual(inventory().revision, current.revision);
  assert.throws(
    () => workshopDesk(open, owner, { kind: 'dismantle', gun: gun.id, revision: current.revision }),
    /changed/,
  );
  gun.lost = true;
  save(crew);
  assert.deepEqual(
    inventory().guns.map(({ id }) => id),
    ['gz'],
  );
});

test('unlinked serials of the same model keep independent perks and progress', () => {
  const { save, inventory, legacyPurchase } = counter();
  const crew = legacyPurchase();
  delete crew.market;
  const gun = crew.guns[0]!;
  Object.assign(gun, { level: 20, rarity: 4, perks: ['Withdrawal', 'Entrenched', 'Momentum', 'Field Medic'] });
  save(crew);
  const roll = inventory().guns[0]!.weapon!;
  assert.equal(roll.rarity, 'Isotope');
  assert.deepEqual(
    roll.perks.map((perk) => perk.level),
    [5, 10, 15, 20],
  );
  assert.ok(roll.perks.every((perk) => perk.active && !perk.remaining));
  crew.guns.push({ ...gun, id: 'gz', level: 1 });
  save(crew);
  assert.deepEqual(
    inventory().guns.map(({ weapon }) => weapon!.perks.filter((one) => one.active).length),
    [4, 0],
  );
});

test('invalid roll, XP or allocation never borrows preview values or exposes raw save strings', () => {
  const { save, inventory, legacyPurchase } = counter();
  const crew = legacyPurchase();
  for (const change of [
    { level: 21 },
    { xp: 20_001 },
    { rarity: 2, perks: ['Field Medic'] },
    { rarity: 1, perks: ['Red Planet'] },
    { rarity: 2, perks: ['Red Planet', 'Withdrawal'] },
    { rarity: 1, perks: ['constructor'] },
    { rarity: 2, perks: ['Deadeye', 'Deadeye'] },
    { upgrades: { mag: 6 } },
    { upgrades: { rpm: 3, damage: 5, mag: 4 } },
    { upgrades: { aim: 1 } },
  ]) {
    const altered = structuredClone(crew);
    Object.assign(altered.guns[0]!, change);
    save(altered);
    const held = inventory().guns[0]!;
    assert.equal(held.id, crew.guns[0]!.id);
    assert.equal(held.weapon, undefined);
  }
});

test('a lost legacy gun stays in history without becoming a new purchase or a restored item', () => {
  const { view, save, read, order, owner, open, inventory, legacyPurchase } = counter();
  const crew = legacyPurchase();
  const lost = crew.guns[0]!;
  Object.assign(lost, { lost: true, level: 15, xp: 332 });
  save(crew);
  assert.deepEqual(inventory().guns, []);
  const before = view();
  assert.equal(before.items.filter(({ item }) => item.kind === 'weapon').length, 2);
  assert.deepEqual(read(), crew);
  view(order());
  assert.equal(inventory().guns.length, 1);
  assert.deepEqual(read().guns[0], lost);
  assert.deepEqual(read().market!.weapons, crew.market!.weapons);
  assert.throws(
    () => workshopDesk(open, owner, { kind: 'dismantle', gun: lost.id, revision: inventory().revision }),
    /unavailable/,
  );
});
