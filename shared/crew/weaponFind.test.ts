import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archetypesFor, variantFor } from '../armory.ts';
import { countCargo, yieldFor } from './cargo.ts';
import { gunRecord } from './marketWeapon.ts';
import { factions } from './portrait.ts';
import { roll } from './recruitIdentity.ts';
import { armory, newRoster, type PersonalMarket, storeGun, storePurchases } from './recruitRoster.ts';
import { findOdds, FRAMES, GUNS_MOST, rollFind, storeFind } from './weaponFind.ts';

const crewOf = (faction: (typeof factions)[number], seed = 7) => ({ ...newRoster('Mariner'), faction, seed });
const find = (faction: (typeof factions)[number], mission: string, level: number) => {
  const crew = crewOf(faction);
  const { variant, tier, archetype } = storeFind(crew, { id: mission, place: 'Relay' }, level);
  const [gun] = crew.guns;
  assert.equal(archetype, gun!['archetype']);
  assert.deepEqual([crew.guns.length, gun!['type'], gun!['rarity']], [1, variant, tier]);
  return { gun: gun!, record: gunRecord(gun!)! };
};

test('a find is a real gun of the crew’s foundry, the same each time, and no worse for a harder mission', () => {
  const perks = new Set<string>();
  for (const faction of factions)
    for (let mission = 0; mission < 300; mission++) {
      let least = 0;
      for (const level of findOdds.keys()) {
        const { gun, record } = find(faction, `m${mission}`, level);
        assert.ok(record, JSON.stringify(gun));
        assert.deepEqual([gun['f'], gun['standard'], record.level], [faction, false, 1]);
        assert.ok(record.tier >= least);
        least = record.tier;
        for (const { name } of record.perks) perks.add(name);
        assert.deepEqual(find(faction, `m${mission}`, level).gun, gun);
      }
    }
  assert.equal(perks.size, 11, 'every perk can be found');
});

test('a debrief that waited rolls its find as it always has: one frame of ten, then one of that frame’s cadences', () => {
  const crew = crewOf('Dorset');
  for (const level of findOdds.keys())
    for (let mission = 0; mission < 300; mission++) {
      const id = `m${mission}`;
      const chance = (what: string, many: number) =>
        Math.floor(roll(crew.seed, crew.commander, id, 'weapon', what) * many);
      const frame = chance('frame', FRAMES),
        cadence = archetypesFor(frame)[chance('cadence', 3)]!;
      const { variant, archetype } = rollFind(crew, id, level);
      assert.deepEqual([variant, archetype], [variantFor(frame, cadence), cadence]);
    }
});

test('each rarity is found as often as its odds say', () => {
  const many = 4000;
  for (const [level, odds] of findOdds.entries()) {
    const seen = [0, 0, 0, 0, 0];
    for (let mission = 0; mission < many; mission++) seen[find('Dorset', `m${mission}`, level).record.tier]!++;
    for (const [tier, ceiling] of odds.entries()) {
      const share = ceiling - (odds[tier - 1] ?? 0);
      assert.ok(Math.abs((seen[tier]! / many) * 100 - share) < 3, `${level} ${tier}: ${seen.join(' ')}`);
    }
  }
});

test('a full armory lets its plainest spare find go, and nothing carried, bought or better', () => {
  const crew = crewOf('Dorset');
  for (let mission = 0; crew.guns.length < GUNS_MOST; mission++)
    storeFind(crew, { id: `m${mission}`, place: 'Relay' }, 1);
  const plain = crew.guns.filter((gun) => gun['rarity'] === 0);
  const [carried, bought, next, after] = plain;
  crew.soldiers = [{ weapon: carried!.id }] as unknown as typeof crew.soldiers;
  bought!['standard'] = true;
  crew.market = { weapons: [{ foundry: 'Dorset', variant: 0, gun: bought!.id }] } as unknown as PersonalMarket;
  next!['level'] = 2;
  storeFind(crew, { id: 'late', place: 'Relay' }, 4);
  assert.equal(crew.guns.length, GUNS_MOST);
  assert.deepEqual(
    [carried, bought, next, after].map((gun) => crew.guns.includes(gun!)),
    [true, true, true, false],
  );
  assert.ok(JSON.stringify(crew.guns).length < 90_000, 'a tenth of what the accounts take a crew’s file for');
});

test('the free guns nobody carries make room for a find before any other find does, however many are over', () => {
  const crew = crewOf('Dorset');
  const issued = () => {
    storeGun(crew, 0, 'Assigned to Ada Lake “Rook”.');
    return crew.guns.at(-1)!;
  };
  const [carried, lent, levelled] = [issued(), issued(), issued()] as const;
  crew.soldiers = [{ weapon: carried.id }] as unknown as typeof crew.soldiers;
  lent['loan'] = true;
  levelled['level'] = 9;
  // The free ones come in after the finds, so it is not their place in the armory that lets them go first.
  for (let mission = 0; mission < 201; mission++)
    storeGun(crew, 1, 'Recovered on Relay.', { found: { rarity: mission % 2, perks: [] } });
  while (armory(crew).length <= GUNS_MOST) issued();
  const finds = crew.guns.filter((gun) => gun['standard'] === false);
  storeFind(crew, { id: 'late', place: 'Relay' }, 1);
  assert.equal(armory(crew).length, GUNS_MOST);
  assert.equal(finds.length, 201);
  assert.ok([...finds, carried, lent, levelled].every((gun) => crew.guns.includes(gun)));
  assert.equal(armory(crew).filter((gun) => gun['standard'] === true).length, 98, 'two more than there was room for');
});

test('full armory protects purchased and trained serials and recycles an excess drop for its full yield', () => {
  const crew = crewOf('Jovian');
  for (let i = 0; i < GUNS_MOST; i++) {
    storeGun(crew, 0, 'Spare.');
    crew.guns.at(-1)![i % 2 ? 'purchased' : 'xp'] = i % 2 ? true : 30;
  }
  const original = crew.guns.map((gun) => gun.id);
  const drop = storeFind(crew, { id: 'full', place: 'Relay' }, 4);
  assert.deepEqual(
    crew.guns.map((gun) => gun.id),
    original,
  );
  assert.equal(drop.converted, true);
  assert.deepEqual(drop.recycled, [drop.tier]);
  for (const [item, count] of yieldFor(drop.tier)) assert.equal(countCargo(crew, item), count);
});

test('an emergency loan and a lost serial never cost a permanent slot or yield salvage', () => {
  const crew = crewOf('Jovian');
  storeGun(crew, 0, 'Left behind.');
  const lost = crew.guns[0]!;
  lost['lost'] = true;
  storeGun(crew, 0, 'Temporary duty.', { loanTo: 'relief' });
  const loan = crew.guns[1]!;
  while (armory(crew).length < GUNS_MOST - 1) storeGun(crew, 0, 'Free issue.');
  const first = storeFind(crew, { id: 'first', place: 'Relay' }, 1);
  assert.equal(first.recycled, undefined);
  assert.equal(armory(crew).length, GUNS_MOST);
  const next = storeFind(crew, { id: 'second', place: 'Relay' }, 4);
  assert.deepEqual(next.recycled, [0]);
  assert.equal(countCargo(crew, 'material'), 1);
  assert.ok(crew.guns.includes(lost) && crew.guns.includes(loan));
  assert.equal(armory(crew).length, GUNS_MOST);
});

test('a find before the first save reserves paid serials and leaves unreadable legacy rolls intact', () => {
  const crew: ReturnType<typeof newRoster> = crewOf('Dorset');
  crew.market = {
    version: 1,
    patches: 0,
    outfits: [],
    glyphs: [],
    lastPurchase: 0,
    weapons: [{ foundry: 'Dorset', variant: 9 }],
  };
  storeGun(crew, 0, 'Imported.');
  const imported = crew.guns[0]!;
  delete imported['rarity'];
  while (crew.guns.length < GUNS_MOST - 1) storeGun(crew, 0, 'Free issue.');
  const find = storeFind(crew, { id: 'first', place: 'Relay' }, 1);
  storePurchases(crew);
  assert.ok(crew.guns.includes(imported));
  assert.deepEqual(find.recycled, [0]);
  assert.equal(armory(crew).length, GUNS_MOST);
  assert.equal(crew.market.weapons[0]!.gun, crew.guns.at(-1)!.id);
});
