import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf, now } from '../../shared/crew/crewForTests.ts';
import { stow } from '../../shared/crew/storage.ts';
import { gearDesk } from '../../shared/crew/gearDesk.ts';
import { marketDesk } from '../../shared/crew/marketDesk.ts';
import { storeGun } from '../../shared/crew/recruitRoster.ts';
import { issuedUtility } from '../../shared/crew/supplies.ts';
import { SILENT, toldOf } from '../../shared/rooms/rally.ts';
import { equipmentOf } from './missionSeats.ts';
import { arrivedOf, flownFile, goneOf, goersOf, manifestOf } from './missionWords.ts';

test('a Company brings the purchased Boost pack call and leaves a legacy relay pack behind', () => {
  const brought = ['gatling', 'supply', 'artillery', 'boost'];
  const ordnance = { boost: 4 };
  const down = flownFile({ alias: 'Kestrel', starter: 'Crimson', boostPack: true, intro: { brought, ordnance } });
  assert.ok(!('boostPack' in down));
  assert.deepEqual(down['intro'], {
    seed: 0,
    vessel: 'Iron Vow',
    livery: 0,
    commander: true,
    rack: 0,
    ordnance,
    brought,
  });
});

test('the room musters both fitted guns for the selected soldier and keeps their serials private', () => {
  const { open, owner, crew, have } = crewOf(2);
  const { alias } = owner;
  const member = crew().soldiers[1]!;
  have((aboard) => {
    aboard.soldiers[1]!.handling = 'H7';
    storeGun(aboard, 5, 'Recovered', { found: { rarity: 1, perks: ['Deadeye'] } });
    Object.assign(aboard.guns.at(-1)!, { level: 5, attachments: { sight: { item: 'scope', tier: 2 } } });
  });
  const secondary = crew().guns.at(-1)!.id;
  const { revision } = gearDesk(open, alias)!;
  gearDesk(open, alias, { revision, id: member.id, gun: secondary, slot: 'secondary' });
  const saved = { slot: 0, file: JSON.stringify({ alias, starter: 'Jovian' }), crew: JSON.stringify(crew()) };
  const arrived = { ...arrivedOf(JSON.stringify(saved), now), options: 0 };
  const goers = goersOf(arrived, [member.id, crew().squad[0]!]).map((person) => ({ ...person, seat: 0 }));
  assert.equal(goers.length, 2);
  assert.equal(goers[0]!.soldier.field!.handling, 'H7');
  const second = goers[0]!.soldier.field!.secondary;
  assert.ok(second);
  assert.equal(second.sight, 3);
  assert.deepEqual(second.perks, ['Deadeye']);
  assert.equal(goers[1]!.soldier.field!.secondary, undefined);
  const shared = manifestOf([arrived], goers, 7, 1, []);
  const manifest = JSON.parse(shared) as { soldiers: { secondary?: unknown }[] };
  assert.deepEqual(
    manifest.soldiers.map((one) => one.secondary),
    [second, undefined],
  );
  assert.ok(!shared.includes(JSON.stringify(secondary)));
  const [departed, other] = goneOf([arrived], goers);
  assert.deepEqual(
    [departed!.held, departed!.secondaryHeld, other!.secondaryHeld],
    [member.weapon, secondary, undefined],
  );
  const vest = crew().goods!.find((item) => item.where === 'armor-' + member.id)!;
  assert.deepEqual(
    departed!.down!.map((item) => item.id),
    [member.weapon, secondary, vest.id],
  );
  assert.equal(departed!.down![2]!.worn, true);
  assert.ok(!shared.includes(JSON.stringify(vest.id)));
  assert.deepEqual(departed!.down![1]!.parts, [{ item: 'scope', tier: 2 }]);
});

test("a soldier goes down in their Union's service dress, which the rules are not told of", () => {
  const { owner, crew, have } = crewOf(2);
  const sigil = { mark: 2, tint: 3, base: 0 };
  have((aboard) => {
    const plain = { [String(aboard.soldiers[1]!.serial)]: { outfit: false, headgear: 0 } };
    aboard.unionKit = { equipped: ['starfarer'], dress: plain, sigil };
  });
  const saved = { slot: 0, file: JSON.stringify({ alias: owner.alias }), crew: JSON.stringify(crew()) };
  const arrived = { ...arrivedOf(JSON.stringify(saved), now), options: 0 };
  const goers = goersOf(
    arrived,
    crew().soldiers.map(({ id }) => id),
  ).map((person) => ({ ...person, seat: 0 }));
  const dress = [
    { outfit: true, headgear: 0, sigil },
    { outfit: false, headgear: 0 },
  ];
  assert.deepEqual(
    goers.map(({ soldier }) => toldOf(soldier).uniform),
    dress,
  );
  assert.ok(!manifestOf([arrived], goers, 7, 1, []).includes('sigil'));
});

test('the last equipment check catches an identical secondary swap or a newly packed item on a selected pad', async () => {
  const { crew, owner, have } = crewOf(2);
  const { alias } = owner;
  have((roster) => {
    const lead = roster.soldiers[0]!;
    lead.handling = 'H7';
    lead.secondary = storeGun(roster, 8, 'First');
  });
  const read = () => JSON.stringify({ slot: 0, file: JSON.stringify({ alias }), crew: JSON.stringify(crew()) });
  const arrived = arrivedOf(read(), now);
  const say = { ...SILENT, squad: [crew().soldiers[0]!.id] };
  const seat = { ...arrived, account: 'ada', options: 0, say, goers: goersOf(arrived, say.squad) };
  const changed = async () =>
    (
      await equipmentOf(
        [seat],
        () => Promise.resolve(read()),
        () => now,
      )
    )();
  const first = seat.goers[0]!.soldier;
  have((roster) => {
    roster.soldiers[1]!.utility = 'Repair Tool';
    storeGun(roster, 8, 'Spare');
  });
  assert.equal(await changed(), false, 'the reserve and the hold are not on the pads');
  const spare = crew().guns.at(-1)!.id;
  have((roster) => (roster.soldiers[0]!.secondary = spare));
  assert.equal(await changed(), true);
  assert.deepEqual(seat.goers[0]!.soldier, first);
  assert.equal(goneOf([seat], [{ ...seat.goers[0]!, seat: 0 }])[0]!.secondaryHeld, spare);
  assert.equal(await changed(), false);
  have((roster) => {
    roster.itemSerial = 1;
    roster.goods = [{ id: 'i1', kind: 'frag', count: 1, tier: 0, where: roster.soldiers[0]!.id, x: 0, y: 0 }];
  });
  assert.equal(await changed(), true);
  assert.equal(await changed(), false);
});

test('only the room sees worn serials, and swapping identical protection invalidates the countdown', async () => {
  const { crew, owner, have, open } = crewOf(2);
  const { alias } = owner;
  const id = crew().soldiers[0]!.id;
  have((roster) => {
    roster.itemSerial = 4;
    const vest = { kind: 'siegeVest', count: 1, tier: 3, plus: 1 } as const;
    roster.goods = [
      { ...vest, id: 'i1', where: 'armor-' + id, x: 0, y: 0 },
      { ...vest, id: 'i2' },
      { kind: 'siegeHelm', count: 1, tier: 1, plus: 1, id: 'i3', where: 'headgear-' + id, x: 0, y: 0 },
      { kind: 'scoutHelm', count: 1, tier: 4, plus: 7, id: 'i4', where: id, x: 0, y: 0 },
    ];
  });
  const read = () => JSON.stringify({ slot: 0, file: JSON.stringify({ alias }), crew: JSON.stringify(crew()) });
  const arrived = arrivedOf(read(), now);
  const say = { ...SILENT, squad: [id] };
  const seat = { ...arrived, account: 'ada', options: 0, say, goers: goersOf(arrived, say.squad) };
  const changed = async () =>
    (
      await equipmentOf(
        [seat],
        () => Promise.resolve(read()),
        () => now,
      )
    )();
  const kit = () => seat.goers[0]!.soldier;
  const original = kit();
  assert.deepEqual(original.field!.protection, { hp: 27, stamina: -12 });
  const manifest = () => manifestOf([seat], [{ ...seat.goers[0]!, seat: 0 }], 7, 1, []);
  const before = manifest();
  assert.match(before, /"protection":\{"hp":27,"stamina":-12\}/);
  assert.doesNotMatch(before, /"i[123]"/);
  assert.match(before, /"i4"/);
  assert.equal(await changed(), false);
  gearDesk(open, alias, { id, item: 'i2', protection: 'equip', revision: gearDesk(open, alias)!.revision });
  assert.equal(await changed(), true);
  assert.deepEqual(kit(), original);
  assert.equal(manifest(), before);
  const sent = goneOf([seat], [{ ...seat.goers[0]!, seat: 0 }])[0]!.down!;
  assert.deepEqual(
    sent.filter((item) => item.worn).map((item) => item.id),
    ['i2', 'i3'],
  );
  assert.equal(await changed(), false);
});

test('a different blade on a selected pad requires review and travels with its owner', async () => {
  const { open, owner, crew, have } = crewOf(2);
  have((roster) => {
    for (const tier of [2, 4]) stow(roster, { item: 'estoc', tier, count: 1 });
    roster.goods!.find((one) => one.kind === 'estoc' && one.tier === 4)!.plus = 3;
  });
  const { alias } = owner;
  const [lead, reserve] = crew().soldiers;
  const read = () => JSON.stringify({ slot: 0, file: JSON.stringify({ alias }), crew: JSON.stringify(crew()) });
  const arrived = arrivedOf(read(), now);
  const say = { ...SILENT, squad: [reserve!.id] };
  const seat = { ...arrived, account: 'ada', options: 0, say, goers: goersOf(arrived, say.squad) };
  const changed = async () =>
    (
      await equipmentOf(
        [seat],
        () => Promise.resolve(read()),
        () => now,
      )
    )();
  const issue = (id: string) =>
    gearDesk(open, alias, {
      revision: gearDesk(open, alias)!.revision,
      id,
      melee: 'estoc',
      item: gearDesk(open, alias)!.storage.vessel!.items.find((one) => one.kind === 'estoc')!.id,
    });
  issue(lead!.id);
  assert.equal(await changed(), false);
  issue(reserve!.id);
  assert.equal(await changed(), true);
  assert.equal(await changed(), false);
  const selected = seat.goers[0]!;
  assert.equal(toldOf(selected.soldier).melee, 'estoc');
  const team = [{ ...selected, seat: 0 }];
  const sent = JSON.parse(manifestOf([seat], team, 7, 1, [])) as { soldiers: { melee: unknown }[] };
  assert.equal(sent.soldiers[0]!.melee, 'estoc');
  assert.equal(toldOf(selected.soldier).meleeTier, 4);
  assert.equal(toldOf(selected.soldier).meleePlus, 3);
  const worn = goneOf([seat], team)[0]!.down!.filter((one) => one.worn);
  const goods = crew().goods!;
  const vest = goods.find((item) => item.where === 'armor-' + reserve!.id)!;
  const blade = goods.find((item) => item.where === 'melee-' + reserve!.id)!;
  assert.deepEqual(worn.map((item) => item.id).sort(), [vest.id, blade.id].sort());
  assert.equal(worn.find((item) => item.id === blade.id)!.kind, 'estoc');
  for (const item of worn) assert.ok(!JSON.stringify(sent).includes(JSON.stringify(item.id)));
});

test('a Company issues each commander’s own grades on their pads and tells the Company the same grades', () => {
  const arrive = (alias: string, tier: 0 | 2) => {
    const { open, crew, have } = crewOf(2, alias);
    have((roster) => {
      roster.credits = 900;
      roster.market = {
        version: 1,
        lastPurchase: 0,
        outfits: [],
        glyphs: [],
        weapons: [],
        patches: 0,
        factions: { Jovian: { points: 50, opened: 0 } },
      };
    });
    const { revision } = marketDesk(open, alias, 'Jovian', now);
    marketDesk(open, alias, 'Jovian', now, { revision, key: 'utility/supportDrone/' + tier });
    for (const [index, utility] of (['supportDrone', 'ammoCrate'] as const).entries()) {
      const id = crew().soldiers[index]!.id;
      gearDesk(open, alias, { revision: gearDesk(open, alias)!.revision, id, utility });
    }
    const saved = { slot: 0, file: JSON.stringify({ alias, starter: 'Jovian' }), crew: JSON.stringify(crew()) };
    return { ...arrivedOf(JSON.stringify(saved), now), options: 0 };
  };
  const all = [arrive('Reef', 0), arrive('Mariner', 2)];
  const squads = all.map((one, seat) =>
    goersOf(
      one,
      one.crew!.crew.map(({ person }) => person.id),
    ).map((goer) => ({ ...goer, seat })),
  );
  // Commanders first, followed by each one's squadmate.
  const team = [0, 1].flatMap((pad) => squads.map((squad) => squad[pad]!));
  const expected = [
    ['supportDrone', 0],
    ['supportDrone', 2],
    ['ammoCrate', 0],
    ['ammoCrate', 0],
  ];
  const shared = manifestOf(all, team, 7, 1, []);
  const manifest = JSON.parse(shared) as { soldiers: { utility: string; utilityTier: number }[] };
  assert.deepEqual(
    manifest.soldiers.map(({ utility, utilityTier }) => [utility, utilityTier]),
    expected,
  );
  assert.deepEqual(
    team.map(({ soldier }) => {
      const { kind, tier } = issuedUtility(toldOf(soldier));
      return [kind, tier];
    }),
    expected,
  );
});

test('a drone upgrade while on the pads needs one review and the new grade reaches the room', async () => {
  const { open, owner, crew, have } = crewOf(1);
  const { alias } = owner;
  const id = crew().soldiers[0]!.id;
  have((roster) => {
    roster.credits = 1200;
  });
  const buy = (grade: 0 | 2) => {
    const { revision } = marketDesk(open, alias, 'Jovian', now);
    marketDesk(open, alias, 'Jovian', now, { revision, key: 'utility/medDrone/' + grade });
  };
  buy(0);
  have((roster) => (roster.market!.factions = { Jovian: { points: 50, opened: 0 } }));
  gearDesk(open, alias, { revision: gearDesk(open, alias)!.revision, id, utility: 'medDrone' });
  const read = () => JSON.stringify({ slot: 0, file: JSON.stringify({ alias }), crew: JSON.stringify(crew()) });
  const arrived = arrivedOf(read(), now);
  const say = { ...SILENT, squad: [id] };
  const seat = { ...arrived, account: 'ada', options: 0, say, goers: goersOf(arrived, say.squad) };
  const changed = async () =>
    (
      await equipmentOf(
        [seat],
        () => Promise.resolve(read()),
        () => now,
      )
    )();
  assert.equal(await changed(), false);
  assert.deepEqual(issuedUtility(toldOf(seat.goers[0]!.soldier)), { kind: 'medDrone', tier: 0 });
  buy(2);
  assert.equal(await changed(), true);
  assert.equal(await changed(), false);
  const team = [{ ...seat.goers[0]!, seat: 0 }];
  assert.deepEqual(issuedUtility(toldOf(team[0]!.soldier)), { kind: 'medDrone', tier: 2 });
  const sent = JSON.parse(manifestOf([seat], team, 7, 1, [])) as { soldiers: { utilityTier: number }[] };
  assert.equal(sent.soldiers[0]!.utilityTier, 2);
});
