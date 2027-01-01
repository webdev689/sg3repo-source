import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCrew } from '../../shared/crew/commanderCrew.ts';
import { commandRecord } from '../../shared/crew/commandRecord.ts';
import { crewOf, now } from '../../shared/crew/crewForTests.ts';
import { REPORTS_MOST } from '../../shared/crew/debrief.ts';
import { flightCargo } from '../../shared/crew/flightCargo.ts';
import { diagnose } from '../../shared/crew/medical.ts';
import { mustered } from '../../shared/crew/muster.ts';
import { reportedRoster } from '../../shared/crew/recruitSave.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { fieldValue } from '../../shared/fieldCargo.ts';
import { creditsFor, findsAt, pile } from '../../shared/missionPay.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { HOUR } from './limits.ts';
import { settlePilot } from './commandDebrief.ts';
import { pilotSpoils } from './commandSpoils.ts';

const watch = { hour: now / HOUR, region: REGIONS[0]!, order: 'Operation', level: 2, won: true };

test('each mission kind and grade returns valid private manifests with only unique piles shared', () => {
  const [issued] = mustered(crewOf(2).crew(), now)!.crew;
  const squad = [issued!, issued!, issued!, issued!]; // identical local serials on four different vessels
  const before = JSON.stringify(squad);
  let cases = 0;
  let shared = 0;
  for (const order of ['Operation', 'Defense', 'Expedition', 'Conquest']) {
    for (let level = 0; level <= 4; level++) {
      const mission = { ...watch, level, order };
      const payments = pilotSpoils(squad, mission);
      const first = payments[0]!;
      let collected = 0;
      assert.equal(payments.length, squad.length);
      for (const [seat, { sortie, alloy, shards }] of payments.entries()) {
        assert.equal(alloy, first.alloy);
        assert.equal(shards, first.shards);
        assert.ok(alloy <= findsAt(level).alloy * pile.alloy);
        assert.ok(shards === 0 || shards === pile.shards);
        assert.ok(sortieOf(sortie));
        assert.equal(sortie.id, first.sortie.id);
        assert.equal(sortie.objective, order);
        assert.equal(sortie.credits, creditsFor(level, { primary: true, won: true }));
        assert.equal(sortie.team[seat]!.gun, issued!.held);
        assert.equal(sortie.cargo!.length, 1);
        assert.deepEqual(sortie.cargo![0]!.down, issued!.down);
        for (const [pad, member] of sortie.team.entries()) {
          if (seat === pad) continue;
          assert.equal(member.id, 'other-' + pad);
          assert.equal(member.shots, 0);
          assert.equal(member.gun, undefined);
        }
        const found = fieldValue(sortie.cargo![0]!.items);
        if (order === 'Expedition') assert.ok(found.weapon <= 1);
        cases += found.weapon;
        collected += found.alloy;
      }
      if (collected > first.alloy) shared++;
    }
  }
  assert.ok(cases && shared);
  assert.equal(JSON.stringify(squad), before);
});

test('a real player and pilot settle the same rolled case, parts, Shards, XP, service and injury exactly once', () => {
  const { owner, open, crew } = crewOf(2);
  const roster = crew();
  const [first] = mustered(roster, now)!.crew;
  const squad = [first!, first!];
  const mission = { ...watch, hour: watch.hour + 4 };
  const [payment] = pilotSpoils(squad, mission);
  assert.deepEqual(pilotSpoils(squad, mission)[0], payment);
  assert.ok(payment?.shards);
  const { sortie, shards } = payment;
  const emitted = sortie.cargo![0]!.items.find((item) => item.weapon)!;
  assert.ok(emitted.weapon);
  const player = { ...owner, earned: owner.earned + sortie.credits, shards, sorties: [sortie] };
  assert.ok(!syncCrew(open, player, sortie.at).error);
  assert.ok(settlePilot(roster, payment));
  const saved = JSON.stringify(roster);
  assert.deepEqual(reportedRoster(saved), crew());
  assert.ok(roster.mastery && Object.values(roster.mastery).some((points) => points > 0));
  assert.equal(roster.shards, shards);
  assert.equal(roster.soldiers[0]!.missions, first!.person.missions + 1);
  assert.ok(roster.reports[0]?.loot?.length);
  const recovered = roster.guns.find((gun) => gun.stowed?.where === first!.person.id)!;
  assert.equal(recovered.rarity, emitted.tier);
  assert.deepEqual(
    recovered.perks,
    emitted.weapon.perks.map(({ name }) => name),
  );
  assert.ok(!settlePilot(roster, payment));
  assert.equal(JSON.stringify(roster), saved);
});

test('a full pack earns only mission pay and cannot conjure cargo or a shared pile', () => {
  const [issued] = mustered(crewOf(2).crew(), now)!.crew;
  const { width, height } = issued!.pack!;
  const items = Array.from({ length: width * height }, (_unused, index) => ({
    id: 'i' + index,
    kind: 'frag' as const,
    tier: 0,
    locked: true,
    count: 1,
    x: index % width,
    y: Math.floor(index / width),
  }));
  const packed = { ...issued!, pack: { width, height, items } };
  const [payment] = pilotSpoils([packed], watch);
  assert.equal(payment!.alloy + payment!.shards, 0);
  assert.deepEqual(payment!.sortie.cargo![0]!.items, items);
  assert.equal(payment!.sortie.credits, creditsFor(watch.level, { primary: true, won: true }));
});

test('withdrawal and wipe use player pay rules, losing the issued serial only when left behind', () => {
  for (const delay of [0, 8]) {
    const { owner, open, crew } = crewOf(2);
    const roster = crew();
    const [issued] = mustered(roster, now)!.crew;
    const [payment] = pilotSpoils([issued!], { ...watch, won: false, hour: watch.hour + delay });
    const { sortie, alloy, shards } = payment!;
    assert.equal(sortie.team[0]!.status, delay ? 'left' : 'standing');
    assert.equal(sortie.primary, !!delay);
    assert.equal(sortie.credits, creditsFor(watch.level, { primary: !!delay, won: false }));
    assert.equal(alloy + shards + sortie.cargo![0]!.items.length, 0);
    const player = { ...owner, earned: owner.earned + sortie.credits, shards, sorties: [sortie] };
    assert.ok(!syncCrew(open, player, sortie.at).error);
    assert.ok(settlePilot(roster, payment!));
    assert.deepEqual(reportedRoster(JSON.stringify(roster)), crew());
    assert.equal(
      roster.guns.some(({ id }) => id === issued!.held),
      !delay,
    );
    assert.equal(roster.reports[0]!.success, false);
  }
});

test('bad ownership, credits, cargo, and currencies fail without mutating a crew', () => {
  const roster = crewOf(2).crew();
  const [issued] = mustered(roster, now)!.crew;
  const [payment] = pilotSpoils([issued!], watch);
  const { sortie } = payment!;
  const before = JSON.stringify(roster);
  for (const invalid of [
    { ...payment!, sortie: { ...sortie, credits: sortie.credits + 1 } },
    { ...payment!, sortie: { ...sortie, team: [{ ...sortie.team[0]!, id: 'other-0' }] } },
    { ...payment!, sortie: { ...sortie, cargo: [] } },
    { ...payment!, shards: -1 },
    { ...payment!, alloy: 1.5 },
  ])
    assert.ok(!settlePilot(roster, invalid));
  assert.equal(JSON.stringify(roster), before);
});

test('the report window preserves totals, ownership, gun issuance and the ability to deploy after reload', () => {
  let roster = crewOf(2).crew();
  const gun = roster.guns[0]!;
  const origin = gun.history.at(-1);
  gun.history.unshift(...Array<string>(100).fill('Assigned to another soldier.'));
  for (let index = 0; index < REPORTS_MOST * 2; index++) {
    const hour = watch.hour + index;
    const [issued] = mustered(roster, hour * HOUR)!.crew;
    const [payment] = pilotSpoils([issued!], { ...watch, hour });
    assert.ok(settlePilot(roster, payment!));
    const raw = JSON.stringify(roster);
    assert.ok(Buffer.byteLength(raw) < 100_000);
    roster = reportedRoster(raw)!;
  }
  assert.equal(commandRecord(roster, roster.commander)?.missions, REPORTS_MOST * 2);
  assert.equal(roster.reports.length, REPORTS_MOST);
  const saved = roster.guns.find(({ id }) => id === gun.id)!;
  assert.equal(saved.history.length, REPORTS_MOST);
  assert.equal(saved.history.at(-1), origin);
  assert.ok(mustered(roster, now + 100 * HOUR));
});

test('an older casualty stays in the memorial while a visible report depends on their service number', () => {
  const roster = crewOf(2).crew();
  const [first] = mustered(roster, now)!.crew;
  const [wipe] = pilotSpoils([first!], { ...watch, won: false, hour: watch.hour + 8 });
  const sent = wipe!.sortie.team[0]!;
  const fatal = Array.from({ length: 32 }, (_unused, index) => 'fatal-' + index).find(
    (id) => diagnose(sent, [], id, 0).outcome === 'dead',
  );
  assert.ok(fatal);
  assert.ok(settlePilot(roster, { ...wipe!, sortie: { ...wipe!.sortie, id: fatal } }));
  const fallen = roster.memorial[0]!;
  assert.equal(fallen.id, first!.person.id);
  roster.memorial.unshift(...Array.from({ length: 50 }, (_unused, index) => ({ ...fallen, id: 'former-' + index })));
  const hour = watch.hour + 10;
  const [next] = mustered(roster, hour * HOUR)!.crew;
  assert.ok(settlePilot(roster, pilotSpoils([next!], { ...watch, hour })[0]!));
  assert.equal(roster.memorial.length, REPORTS_MOST + 1);
  assert.ok(roster.memorial.includes(fallen));
  assert.equal(commandRecord(roster, roster.commander)?.missions, 2);
  assert.ok(reportedRoster(JSON.stringify(roster)));
});

test('a background search skips furniture rolls and leaves every loose roll identical to the room', () => {
  const [issued] = mustered(crewOf(2).crew(), now)!.crew;
  const who = [{ seat: 0, person: issued!.person, faction: issued!.gun!.foundry }];
  const room = flightCargo(who, 345, 4);
  assert.equal(room.containerGuns.length, 4);
  assert.deepEqual(flightCargo(who, 345, 4, 'loose'), { ...room, containerGuns: [] });
});
