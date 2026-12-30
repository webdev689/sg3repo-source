import { fieldSkins } from '../armory.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CargoSlot } from '../cargo.ts';
import { addCargo, countCargo, isPart, isSkin, parts, salvage } from './cargo.ts';
import { syncCrew } from './commanderCrew.ts';
import { crewOf, now, sent, sortie } from './crewForTests.ts';
import { contents } from './fieldCargo.ts';
import { boardOf } from './gearDesk.ts';
import { newRoster, type Roster } from './recruitRoster.ts';
import { sortieOf } from './sortie.ts';
import { storageOf } from './storage.ts';
import { workshopDesk } from './workshop.ts';

/** Everyone home with the gun in hand, the first of them with `items` packed. */
const packed = (people: Roster['soldiers'], items: readonly CargoSlot[], shots: readonly number[] = []) => ({
  team: people.map((one, pad) => sent(one, { gun: one.weapon, shots: shots[pad] ?? 0 })),
  cargo: people.map(({ id, weapon }, pad) => ({
    ...{ id, equipped: weapon, deployed: [], items: pad ? [] : items },
  })),
});

test('field lots are repeatable, each weapon case has a fitting, and all grades, goods and finishes can drop', () => {
  assert.deepEqual(salvage, ['wire', 'coil', 'lens', 'regulator', 'archive', 'prism', 'relic', 'core']);
  const items = new Set<string>(),
    tiers = new Set<number>();
  const crew = newRoster('Mariner');
  let finishes = 0;
  const rolls = 2048;
  for (let seed = 0; seed < rolls; seed++) {
    for (const kind of ['weapon', 'alloy', 'shards'] as const) {
      const cache = { kind, seed };
      const parcels = contents(cache);
      assert.deepEqual(contents(cache), parcels);
      if (kind === 'weapon') assert.equal(parcels.filter(({ item }) => isPart(item)).length, 1);
      for (const { item, tier, count } of parcels) {
        addCargo(crew, item, tier, count);
        items.add(item);
        if (isPart(item)) tiers.add(tier);
        if (isSkin(item)) finishes++;
      }
    }
  }
  assert.deepEqual(items, new Set([...parts, ...fieldSkins, ...salvage, 'material', 'highGrade', 'anomalous']));
  assert.deepEqual(tiers, new Set([0, 1, 2, 3, 4]));
  assert.ok(finishes > 0 && finishes < rolls * 3 * 0.03);
  assert.ok(storageOf(crew)['vessel']!.items.length >= items.size);
});

test('a new receipt cannot fall back to legacy leveling via missing or malformed shot counts', () => {
  const { soldiers } = crewOf(2).crew();
  const first = sent(soldiers[0]!, { shots: 0 });
  const second = sent(soldiers[1]!, { gun: soldiers[1]!.weapon, shots: 3 });
  const good = sortie('flight', [first, second], { weapon: 1 });
  assert.deepEqual(sortieOf(good), good);
  assert.deepEqual(sortieOf({ ...good, untrusted: 'extra' }), good);
  assert.equal(sortieOf({ ...good, team: [{ ...first, gun: second.gun }, second] }), null);
  assert.equal(sortieOf({ ...good, team: [first, { ...second, gun: undefined }] }), null);
  for (const shots of [undefined, null, -1, 0.3, 2 ** 32]) {
    assert.equal(sortieOf({ ...good, team: [first, { ...second, shots }] }), null);
  }
});

test('syncing the same field receipt twice preserves cargo and all the XP past a full bar until a material upgrade', () => {
  const { crew, owner, open, have } = crewOf(2);
  const [lead, buddy] = crew().soldiers;
  have(({ guns }) => {
    guns[0]!.xp = 985;
  });
  const items = [
    { id: 'field-l0', kind: 'material', tier: 0, count: 9, x: 0, y: 0 },
    { id: 'field-l1', kind: 'laser', tier: 1, count: 1, x: 1, y: 0 },
  ] as const;
  const { team, cargo } = packed([lead!, buddy!], items, [22, 0]);
  const receipt = sortie('trip', team, { credits: 200, cargo });
  const settle = () => syncCrew(open, { ...owner, earned: owner.earned + 200, sorties: [receipt] }, now);
  assert.deepEqual(settle(), { faction: owner.faction });
  const after = crew();
  assert.deepEqual(
    after.guns.slice(0, 2).map(({ level, xp }) => [level, xp]),
    [
      [1, 1207],
      [1, 0],
    ],
  );
  assert.deepEqual(
    after.reports[0]!.loot,
    items.map(({ kind: item, tier, count }) => ({ item, tier, count })),
  );
  assert.deepEqual(
    after.reports[0]!.results.map(({ shots }) => shots),
    [22, 0],
  );
  assert.deepEqual(after.mastery, { 'Jovian/0': 200 });
  const stock = countCargo(after, 'material');
  assert.equal(stock, 9);
  assert.deepEqual(settle(), { faction: owner.faction });
  assert.deepEqual(crew(), after);
  workshopDesk(open, owner.alias, { kind: 'upgrade', revision: boardOf(after).revision, gun: lead!.weapon });
  const upgraded = crew();
  assert.equal(countCargo(upgraded, 'material'), stock - 8);
  assert.deepEqual([upgraded.guns[0]!.level, upgraded.guns[0]!.xp], [2, 207]);
  settle();
  assert.deepEqual(crew(), upgraded);
});

test('in-flight swaps credit the deployed copy, cap the shot bonus and skip stale or absent guns', () => {
  const { crew, have, fly } = crewOf(2);
  const [lead, buddy] = crew().soldiers;
  have(({ soldiers }) => {
    soldiers[0]!.weapon = buddy!.weapon;
    soldiers[1]!.weapon = lead!.weapon;
  });
  const one = sortie('one', [
    sent(lead!, { gun: lead!.weapon, shots: 800 }),
    sent(buddy!, { gun: buddy!.weapon, shots: 0 }),
  ]);
  fly([one]);
  assert.deepEqual(
    crew().guns.map((gun) => gun.xp),
    [200, 0],
  );
  fly([sortie('lost', [sent(lead!, { gun: 'missing', shots: 7 })])]);
  assert.deepEqual(
    crew().guns.map((gun) => gun.xp),
    [200, 0],
  );
  fly([sortie('foreign', [sent({ ...lead!, id: 'other-1' }, { gun: lead!.weapon, shots: 90 })])]);
  assert.deepEqual(
    crew().guns.map((gun) => gun.xp),
    [200, 0],
  );
  // Older saves can keep a tombstone instead of removing the lost serial.
  have(({ guns }) => guns.push({ ...guns[0]!, id: 'gz', lost: true, xp: 0 }));
  const before = crew();
  fly([sortie('legacy lost', [sent(lead!, { gun: 'gz', shots: 90 })])]);
  assert.deepEqual(crew().mastery, before.mastery);
  assert.deepEqual(crew().guns, before.guns);
});

test('a tracked starter left in the field cannot destroy the serial assigned aboard in the meantime', () => {
  const { crew, fly } = crewOf(1);
  const lead = crew().soldiers[0]!;
  fly([sortie('starter', [sent(lead, { shots: 0, status: 'left' })], { credits: 0 })]);
  assert.equal(
    crew().guns.some((gun) => gun.id === lead.weapon),
    true,
  );
});

test('the debrief lists exactly the stacks that reach storage, preserving different grades', () => {
  const { crew, fly } = crewOf(1);
  const raw = Array.from({ length: 14 }, (_value, seed) =>
    contents({ seed, kind: seed < 4 ? ('alloy' as const) : ('weapon' as const) }),
  ).flat();
  const items = raw.map(({ item: kind, tier, count }, i) => ({
    ...{ id: 'field-l' + i, kind, tier, count },
    ...{ x: i % 7, y: Math.floor(i / 7) },
  }));
  const { team, cargo } = packed(crew().soldiers, items);
  assert.equal(fly([sortie('trip', team, { cargo })]).error, undefined);
  const { loot } = crew().reports[0]!;
  assert.ok(loot!.length < raw.length);
  assert.ok(loot!.some((a) => loot!.some((b) => a.item === b.item && a.tier !== b.tier)));
  assert.equal(new Set(loot!.map((a) => a.item + '/' + a.tier)).size, loot!.length);
  for (const { item, tier, count } of loot!) {
    assert.equal(countCargo(crew(), item, tier), count);
    assert.equal(
      count,
      raw.reduce((sum, parcel) => sum + (parcel.item === item && parcel.tier === tier ? parcel.count : 0), 0),
    );
  }
});
