import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gearLimit } from '../../shared/cargo.ts';
import { addCargo, countCargo, spareCargo, vessel } from '../../shared/crew/cargo.ts';
import { crewOf, now } from '../../shared/crew/crewForTests.ts';
import { badgeXP, requests } from '../../shared/crew/factionDesk.ts';
import { boardOf, gearDesk } from '../../shared/crew/gearDesk.ts';
import { marketKey } from '../../shared/crew/market.ts';
import { marketDesk } from '../../shared/crew/marketDesk.ts';
import { marketDay } from '../../shared/crew/marketLimits.ts';
import { gunRecord } from '../../shared/crew/marketWeapon.ts';
import { masteryOf } from '../../shared/crew/mastery.ts';
import { reservedGear } from '../../shared/crew/recruitRoster.ts';
import { reportedRoster } from '../../shared/crew/recruitSave.ts';
import { utilities } from '../../shared/crew/supplies.ts';
import { awardGun } from '../../shared/crew/workshop.ts';
import { equipCrew, provision } from './commandMarket.ts';

test('each role spends the same credits and issues the same paid grade as a player at the counter', () => {
  for (const [role, utility] of [
    ['Gunner', 'ammoCrate'],
    ['Medic', 'medDrone'],
    ['Engineer', 'supportDrone'],
    ['Scout', 'supportDrone'],
  ] as const) {
    const manual = crewOf(1);
    manual.have((crew) => {
      crew.credits = 300;
    });
    const { open } = manual;
    const crew = manual.crew();
    const board = marketDesk(open, crew.commander, 'Jovian', now);
    const offer = board.items.find(
      ({ item, price }) => item.kind === 'utility' && item.id === utility && price === crew.credits,
    )!;
    marketDesk(open, crew.commander, 'Jovian', now, { revision: board.revision, key: marketKey(offer.item) });
    gearDesk(open, crew.commander, { revision: boardOf(manual.crew()).revision, id: crew.soldiers[0]!.id, utility });
    provision(crew, role, now);
    assert.equal(crew.credits, 0);
    assert.equal(crew.soldiers[0]!.utility, utilities[utility]);
    assert.deepEqual(crew, manual.crew());
  }
});

test('crew uses owned serials for both slots, fitted parts, finish, armor and blade and respects locks', () => {
  const crew = crewOf(1).crew();
  const person = crew.soldiers[0]!;
  const original = person.weapon;
  person.handling = 'H7';
  addCargo(crew, 'scope', 3, 1);
  equipCrew(crew, 'Scout');
  assert.equal(spareCargo(crew, 'scope', 3), 1, 'a scope does not fit a carbine');
  const rifle = awardGun(crew, 4, 3, 'field', 'Recovered.');
  const locked = awardGun(crew, 4, 4, 'favorite', 'Set aside.');
  crew.guns.at(-1)!.locked = true;
  for (const item of ['fieldVest', 'fieldHelm', 'shiv', 'laser', 'extended'] as const) addCargo(crew, item, 3, 1);
  addCargo(crew, 'glacier', 0, 1);
  addCargo(crew, 'scoutVest', 4, 1, true);
  equipCrew(crew, 'Scout');
  const saved = reportedRoster(JSON.stringify(crew))!;
  const board = boardOf(saved);
  assert.equal(person.weapon, rifle);
  assert.equal(person.secondary, original);
  assert.equal(board.guns.find((copy) => copy.id === locked)!.carrier, null);
  const gun = board.guns.find((copy) => copy.id === rifle)!.weapon!;
  assert.deepEqual(gun.attachments, {
    sight: { item: 'scope', tier: 3 },
    under: { item: 'laser', tier: 3 },
    mag: { item: 'extended', tier: 3 },
  });
  assert.equal(gun.skin, 'glacier');
  for (const [slot, item] of [
    ['armor', 'fieldVest'],
    ['headgear', 'fieldHelm'],
    ['melee', 'shiv'],
  ] as const)
    assert.equal(board.storage[slot + '-' + person.id]!.items[0]!.kind, item);
  assert.equal(countCargo(saved, 'scoutVest', 4), 1);
  assert.equal(countCargo(saved, 'scope', 3), 0);
  assert.equal(countCargo(saved, 'glacier'), 0);
  assert.equal(saved.credits, 0);
});

test('a daily request takes real unlocked salvage, opens its crate and awards service once', () => {
  const crew = crewOf(1).crew();
  const task = requests(crew, 'Jovian', now)[1]!;
  addCargo(crew, task.item, task.tier, task.count, true);
  provision(crew, 'Medic', now);
  assert.equal(crew.market?.factions?.Jovian, undefined);
  addCargo(crew, task.item, task.tier, task.count);
  provision(crew, 'Medic', now);
  assert.deepEqual(crew.market?.factions?.Jovian, { points: task.points, opened: 1 });
  assert.equal(countCargo(crew, task.item), task.count);
  assert.equal(spareCargo(crew, task.item), 0);
  assert.equal(crew.soldiers[0]!.points, badgeXP);
  assert.equal(countCargo(crew, 'badge'), 0);
  addCargo(crew, task.item, task.tier, task.count);
  provision(crew, 'Medic', now);
  assert.equal(spareCargo(crew, task.item), task.count);
  assert.equal(crew.soldiers[0]!.points, badgeXP);
});

test('cash reserves protect recruitment, and only earned mastery and unlocked material pay for upgrades', () => {
  const crew = crewOf(1).crew();
  const gun = crew.guns[0]!;
  const variant = gunRecord(gun)!.variant!;
  gun.xp = 1000;
  crew.mastery['Jovian/' + variant] = 1000;
  crew.credits = 200;
  addCargo(crew, 'material', 0, 9, true);
  provision(crew, 'Medic', now, undefined, 200);
  assert.deepEqual(masteryOf(crew, variant), { level: 0, xp: 1000 });
  assert.equal(gun.level, 1);
  addCargo(crew, 'material', 0, 9);
  provision(crew, 'Medic', now, undefined, 100);
  assert.deepEqual(masteryOf(crew, variant), { level: 1, xp: 0 });
  assert.equal(crew.credits, 100);
  assert.equal(gun.level, 2);
  assert.equal(gun.xp, 0);
  assert.equal(spareCargo(crew, 'material'), 1);
  assert.equal(countCargo(crew, 'material'), 10);
});

test('one daily visit can complete both posted requests without duplicating an opening', () => {
  const crew = crewOf(1).crew();
  const tasks = requests(crew, 'Jovian', now);
  for (const task of tasks) addCargo(crew, task.item, task.tier, task.count * 2);
  provision(crew, 'Medic', now);
  assert.deepEqual(crew.market?.factions?.Jovian, { points: 25, opened: 2 });
  assert.ok(requests(crew, 'Jovian', now).every((task) => task.done));
  provision(crew, 'Medic', now);
  assert.deepEqual(crew.market?.factions?.Jovian, { points: 25, opened: 2 });
  assert.ok(reportedRoster(JSON.stringify(crew)));
});

test('a commander buys a real serial once per paid lot and cannot wind the vendor clock back', () => {
  const crew = crewOf(2).crew();
  crew.credits = 5000;
  provision(crew, 'Scout', now);
  const bought = crew.guns.filter((gun) => gun.purchased);
  assert.equal(bought.length, 1);
  assert.ok(crew.soldiers.some((person) => person.weapon === bought[0]!.id));
  assert.equal(crew.market?.trade?.counts['firstGun'], 1);
  assert.equal(crew.market?.trade?.counts['secondGun'], undefined);
  provision(crew, 'Scout', now);
  assert.equal(crew.guns.filter((gun) => gun.purchased).length, 1);
  const after = structuredClone(crew);
  provision(crew, 'Scout', now - marketDay);
  assert.deepEqual(crew, after);
  assert.ok(reportedRoster(JSON.stringify(crew)));
});

test('a zero-credit exchange can fund a pending upgrade without spending the reserve or buying the same input twice', () => {
  for (const credits of [0, 320]) {
    const crew = crewOf(1).crew();
    crew.credits = credits;
    const gun = crew.guns[0]!;
    Object.assign(gun, { level: 10, xp: 1000 });
    crew.market = {
      version: 1,
      patches: 0,
      outfits: [],
      glyphs: [],
      weapons: [],
      lastPurchase: now,
      factions: { Jovian: { points: 15, opened: 0 } },
    };
    addCargo(crew, 'material', 0, 6);
    provision(crew, 'Medic', now, undefined, 250);
    assert.equal(crew.market.trade?.counts['refine'], 1);
    assert.equal(crew.market.trade?.counts['highGrade'], undefined);
    assert.equal(spareCargo(crew, 'highGrade'), 1);
    assert.ok(crew.credits >= Math.min(credits, 250));
    provision(crew, 'Medic', now, undefined, 250);
    assert.equal(gun.level, 11);
    assert.equal(spareCargo(crew, 'highGrade'), 0);
    assert.ok(reportedRoster(JSON.stringify(crew)));
  }
});

test('surplus armor does not put the only backup firearm up for sale', () => {
  const crew = crewOf(1).crew();
  crew.guns[0]!.locked = true;
  const backup = awardGun(crew, 8, 0, 'spare', 'Recovered.');
  for (let i = 0; i < 6; i++) addCargo(crew, 'fieldVest', 1, 1);
  provision(crew, 'Medic', now, undefined, 500);
  assert.ok(crew.guns.some((gun) => gun.id === backup));
  assert.equal(crew.goods!.filter((piece) => piece.kind === 'fieldVest').length, 5);
  assert.equal(crew.credits, 45);
  assert.ok(reportedRoster(JSON.stringify(crew)));
});

test('the Atelier leaves Shards untouched when the only firearm is locked', () => {
  const crew = crewOf(1).crew();
  crew.shards = 40;
  crew.guns[0]!.locked = true;
  provision(crew, 'Medic', now);
  assert.equal(crew.shards, 40);
  assert.equal(crew.guns[0]!.skin, undefined);
  assert.equal(crew.market?.trade?.counts['finish'], undefined);
});

test('a full hold releases real spare serials at quoted bids without touching locked or equipped gear', () => {
  const crew = crewOf(1).crew();
  for (let i = 1; i < gearLimit; i++) addCargo(crew, 'fieldHelm', 0, 1, i === 1);
  const locked = crew.goods![0]!.id;
  assert.equal(reservedGear(crew), gearLimit);
  provision(crew, 'Medic', now, undefined, 500);
  assert.equal(reservedGear(crew), gearLimit - 3);
  assert.equal(crew.credits, 75);
  const board = boardOf(crew);
  assert.ok(board.storage[vessel]!.items.some((item) => item.id === locked && item.locked));
  assert.equal(board.storage['headgear-' + crew.soldiers[0]!.id]!.items.length, 1);
});

test('field supplies split at pack limits and keep their transfer history across reload', () => {
  const crew = crewOf(1).crew();
  crew.itemSerial = 2;
  crew.goods = [
    { id: 'i1', kind: 'medkit', count: 5, tier: 1 },
    { id: 'i2', kind: 'frag', count: 3, tier: 0, locked: true },
  ];
  const leader = crew.soldiers[0]!.id;
  equipCrew(crew, 'Medic');
  const saved = reportedRoster(JSON.stringify(crew))!;
  const packed = saved.goods!.find((item) => item.where === leader)!;
  assert.equal(packed.kind, 'medkit');
  assert.equal(packed.count, 3);
  assert.deepEqual(packed.joined, [{ from: 'i1', count: 3 }]);
  assert.equal(saved.goods!.find((item) => item.id === 'i1')!.count, 2);
  assert.equal(saved.goods!.find((item) => item.id === 'i2')!.where, vessel);
});

test('a shard finish is taken from the live Atelier and consumed on the equipped serial', () => {
  const crew = crewOf(1).crew();
  crew.shards = 40;
  const board = marketDesk(crewOf(1).open, crew.commander, 'atelier', now);
  const finish = board.items.find((offer) => offer.item.kind === 'skin')!;
  provision(crew, 'Medic', now);
  assert.equal(crew.shards, 40 - finish.price);
  assert.equal(crew.credits, 0);
  assert.equal(crew.guns[0]!.skin, finish.item.id);
  assert.equal(crew.market?.trade?.counts['finish'], 1);
});

test('a shared shipment follows the UTC rotation in either direction and personal quotas stay with each crew', () => {
  for (const when of [now, now, now + marketDay, now]) {
    const manual = crewOf(1);
    const crew = manual.crew();
    crew.credits = 1500;
    const board = marketDesk(manual.open, crew.commander, 'Jovian', when);
    const first = board.items.find(({ item }) => item.kind === 'weapon' && item.roll?.lot === 'firstGun')!;
    provision(crew, 'Gunner', when);
    const bought = gunRecord(crew.guns.find((gun) => gun.purchased)!)!;
    assert.equal(bought.variant, first.weapon!.variant);
    assert.equal(bought.archetype, first.weapon!.archetype);
    assert.equal(bought.tier, first.weapon!.tier);
    assert.deepEqual(bought.perks, first.weapon!.perks);
    assert.equal(crew.market?.trade?.counts['firstGun'], 1);
  }
});
