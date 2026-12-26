import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enlist } from './crewForTests.ts';
import { marketKey } from './market.ts';
import { marketDesk, type MarketOrder } from './marketDesk.ts';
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
  // A new crew has no Credits: this one has earned some to spend.
  const records = new Map([[legacy, JSON.stringify({ ...newRoster(owner), credits: 1200 })]]);
  const open = () => ({
    getItem: (name: string) => records.get(name) ?? null,
    setItem: (name: string, value: string) => {
      records.set(name, value);
    },
  });
  enlist(open, owner, maker, 0);
  const view = (order?: MarketOrder, time = 0) => marketDesk(open, owner, 'armory', time, order);
  const read = () => JSON.parse(records.get(key)!) as Roster;
  const save = (crew: Roster) => records.set(key, JSON.stringify(crew));
  const order = () => {
    const desk = view();
    return { key: marketKey(desk.items[0]!.item), revision: desk.revision };
  };
  return { view, read, save, order, open, owner };
}

test('stock previews match the actual standard copy without minting an ID, a handgun among them', () => {
  const { view, read, order } = counter();
  const before = read();
  const sample = view().items[0]!.weapon!;
  assert.equal(sample.source, 'issue');
  assert.equal(sample.id, '');
  assert.deepEqual([sample.rarity, sample.level, sample.xp, sample.perks], ['Common', 1, 0, []]);
  assert.deepEqual(read(), before);
  const paid = view(order()).items[0]!.weapon!;
  assert.deepEqual(paid, { ...sample, id: read().guns[0]!.id, source: 'owned' });
  const time = 2 * 86400000;
  const desk = view(undefined, time);
  const frame = desk.items.find(({ item }) => item.kind === 'weapon' && item.variant === 8)!;
  assert.deepEqual([frame.weapon!.id, frame.weapon!.level, frame.weapon!.xp], ['', 1, 0]);
  const purchased = view({ key: marketKey(frame.item), revision: desk.revision }, time).items[0]!;
  assert.equal(purchased.owned, 1);
  assert.deepEqual([purchased.weapon!.source, read().guns.at(-1)!.type], ['owned', 8]);
});

test('a weapon sharing a model and art key cannot claim a different firing profile at the Armory', () => {
  // The base high-rate carbine and the new medium carbine use the same art and sound.
  const { view, read, save, order } = counter();
  const crew = read();
  storeGun(crew, 0, 'Recovered.');
  Object.assign(crew.guns[0]!, { archetype: 'medium', level: 12, xp: 80 });
  save(crew);
  const first = view().items[0]!;
  assert.deepEqual([first.owned, first.weapon?.source, first.weapon?.level], [0, 'issue', 1]);
  const paid = view(order()).items[0]!;
  assert.equal(paid.owned, 1);
  assert.equal(paid.weapon!.id, read().guns[1]!.id);
  assert.deepEqual(read().guns[0], crew.guns[0]);
  assert.throws(() => view(order()), /Already owned/);
});

test('an imported serial is never reissued after the last copy is dismantled and bought back', () => {
  const { open, owner, view, read, save, order } = counter();
  view(order());
  const crew = read();
  delete crew.gunSerial;
  save(crew);
  const gun = crew.guns[0]!.id;
  const board = boardOf(recruitFile(open, owner).crew!);
  workshopDesk(open, owner, { kind: 'dismantle', gun, revision: board.revision });
  assert.equal(read().guns.length, 0);
  view(order());
  const fresh = read();
  assert.notEqual(fresh.guns[0]!.id, gun);
  assert.equal(fresh.market!.weapons[0]!.gun, fresh.guns[0]!.id);
});

test('a handgun bought before the armory took them is given to the crew at its next purchase', () => {
  const { view, read, save, order } = counter();
  view(order());
  const crew = read();
  crew.market!.weapons.push({ foundry: crew.faction!, variant: 9 });
  save(crew);
  const { revision, items } = view();
  assert.equal(read().guns.length, 1, 'reading it changes nothing');
  view({ key: marketKey(items.find(({ owned }) => !owned)!.item), revision });
  const after = read();
  assert.ok(after.guns.some(({ type }) => type === 9));
  assert.ok(after.market!.weapons.every(({ gun }) => gun));
});

test('only the linked serial supplies upgrades, level XP and permanent perk order, including when another copy exists', () => {
  const { view, read, save, order } = counter();
  view(order());
  const crew = read();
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
  const current = view();
  const offer = current.items[0]!;
  const copy = offer.weapon!;
  assert.equal(offer.owned, 2);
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
  assert.notEqual(view().revision, current.revision);
  assert.throws(() => view({ revision: current.revision, key: marketKey(current.items[1]!.item) }), /changed/);
  gun.lost = true;
  save(crew);
  assert.equal(view().items[0]!.weapon, undefined);
});

test('an issued serial can be identified without a receipt, but multiple unlinked copies never share progress', () => {
  const { view, read, save, order } = counter();
  view(order());
  const crew = read();
  delete crew.market;
  const gun = crew.guns[0]!;
  Object.assign(gun, { level: 20, rarity: 4, perks: ['Withdrawal', 'Entrenched', 'Momentum', 'Field Medic'] });
  save(crew);
  const roll = view().items[0]!.weapon!;
  assert.equal(roll.rarity, 'Isotope');
  assert.deepEqual(
    roll.perks.map((perk) => perk.level),
    [5, 10, 15, 20],
  );
  assert.ok(roll.perks.every((perk) => perk.active && !perk.remaining));
  crew.guns.push({ ...gun, id: 'gz' });
  save(crew);
  assert.equal(view().items[0]!.weapon, undefined);
});

test('invalid roll, XP or allocation never borrows preview values or exposes raw save strings', () => {
  const { view, read, save, order } = counter();
  view(order());
  const crew = read();
  for (const change of [
    { level: 21 },
    { xp: 1001 },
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
    const offer = view().items[0]!;
    assert.equal(offer.owned, 1);
    assert.equal(offer.weapon, undefined);
  }
});
