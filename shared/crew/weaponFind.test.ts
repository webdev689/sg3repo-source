import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gunRecord } from './marketWeapon.ts';
import { factions } from './portrait.ts';
import { newRoster } from './recruitRoster.ts';
import { findOdds, GUNS_MOST, storeFind } from './weaponFind.ts';

const crewOf = (faction: (typeof factions)[number], seed = 7) => ({ ...newRoster('Mariner'), faction, seed });
const find = (faction: (typeof factions)[number], mission: string, level: number) => {
  const crew = crewOf(faction);
  const { variant, tier } = storeFind(crew, { id: mission, place: 'Relay' }, level);
  const [gun] = crew.guns;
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
  next!['level'] = 2;
  storeFind(crew, { id: 'late', place: 'Relay' }, 4);
  assert.equal(crew.guns.length, GUNS_MOST);
  assert.deepEqual(
    [carried, bought, next, after].map((gun) => crew.guns.includes(gun!)),
    [true, true, true, false],
  );
  assert.ok(JSON.stringify(crew.guns).length < 90_000, 'a third of what the accounts take a crew’s file for');
});
