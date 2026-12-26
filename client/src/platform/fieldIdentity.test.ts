import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldIdentity, memberIdentity } from './fieldIdentity.ts';
import { factions, starfarerLook } from '../../../shared/crew/portrait.ts';
import { attireFrom, defaults, options, style } from '../../../shared/crew/look.ts';
import { enlist } from '../../../shared/crew/crewForTests.ts';
import { recruitDesk } from '../../../shared/crew/recruitDesk.ts';
import { newRoster } from '../../../shared/crew/recruitRoster.ts';
import { recruitFile } from '../../../shared/crew/recruitSave.ts';
import { localCrew, selectedStarfarer } from '../../../shared/crew/starfarer.ts';

const alias = 'Sentry';
const pilot = { alias, look: defaults, intro: { seed: 0 } };
const service = { seed: 0, points: 6, kills: 29 };
const today = Date.UTC(2026, 11, 21);

test('the opening seed fixes one real recruit across checkpoint reloads, commander edits and hull changes', () => {
  const original = fieldIdentity(pilot);
  assert.ok(original.soldier);
  const { id, traits, seed, faction } = original.soldier;
  assert.deepEqual([id, original.name, original.call], ['skj1e7f-1', 'Finn Grimm', 'Moss']);
  assert.ok(traits.length >= 1 && traits.length <= 4);
  assert.deepEqual(original.look, style(starfarerLook(seed, faction)));
  // Evict the render cache, as on a fresh boot, before restoring the seed.
  assert.notEqual(fieldIdentity({ ...pilot, intro: { seed: 1 } }).soldier?.id, id);
  const confirmed = { ...pilot.intro, commander: true, vessel: 'Lark', livery: 3 };
  const newLook = { ...defaults, hair: 3, skin: 1, outfit: 1 };
  assert.deepEqual(fieldIdentity({ ...pilot, intro: confirmed, look: newLook }), original);
  assert.equal(fieldIdentity({ ...pilot, soldierServicePoints: 30 }).soldier?.rank, 'Corporal');
  for (const other of [
    { alias, look: defaults },
    { ...pilot, practice: true },
    { ...pilot, drill: true },
  ]) {
    assert.deepEqual(fieldIdentity(other), { call: alias, name: alias, look: defaults, soldier: null });
  }
});

test('the opening recruit rolls one to four traits like any other Starfarer, and keeps them', () => {
  const counts = [0, 0, 0, 0];
  for (let seed = 0; seed < 600; seed++) {
    const { soldier } = fieldIdentity({ ...pilot, intro: { seed } });
    assert.ok(soldier);
    counts[soldier.traits.length - 1]!++;
    assert.equal(new Set(soldier.traits.map((trait) => trait.id[0])).size, soldier.traits.length);
    const later = fieldIdentity({ ...pilot, intro: { seed }, soldierServicePoints: 6 });
    assert.deepEqual(later.soldier?.traits, soldier.traits);
  }
  for (const count of counts) assert.ok(count > 110 && count < 190, counts.join(' '));
});

test('the recruits who hold Second Wind are the ones the rules let regain health', () => {
  // The rules roll it themselves: `second_wind_tests.rs` holds the same list.
  const held = [...Array(200).keys()].filter((seed) =>
    fieldIdentity({ ...pilot, intro: { seed } }).soldier?.traits.some((trait) => trait.name === 'Second Wind'),
  );
  assert.deepEqual(held, [9, 18, 40, 43, 50, 60, 75, 78, 95, 116, 127, 135, 139, 165, 177, 195]);
});

test('the rules draw the same traits for an opening recruit as the page shows', () => {
  // `soldier_tests.rs` holds the same list.
  const drawn: [number, string][] = [
    [1, 'C3'],
    [2, 'T6 C4'],
    [3, 'F4 T2 C1'],
    [4, 'F4 C5'],
    [5, 'H4 F3 T2 C1'],
    [6, 'F5 C5'],
    [7, 'F6 T1 C4'],
    [42, 'F5'],
    [77777, 'H1 T5'],
    [4294967285, 'H4 F5 T5 C6'],
  ];
  for (const [seed, ids] of drawn) {
    const { soldier } = fieldIdentity({ ...pilot, intro: { seed } });
    assert.equal(soldier?.traits.map((trait) => trait.id).join(' '), ids);
  }
});

test('only personal eliminations travel with the field ID across pauses and retries', () => {
  const initial = fieldIdentity(pilot);
  const seen = (kills: number) => fieldIdentity({ ...pilot, intro: { seed: pilot.intro.seed, kills } });
  assert.ok(initial.soldier);
  const later = seen(5);
  assert.deepEqual(later.soldier, { ...initial.soldier, kills: 5 });
  assert.equal(later, seen(5));
  assert.deepEqual(seen(2).soldier, { ...initial.soldier, kills: 2 });
  assert.deepEqual(fieldIdentity(pilot), initial);
  assert.equal(initial.soldier.kills, 0);
});

test('the field recruit never impersonates the officer or a casualty, even after changing faction', () => {
  const heads = new Set<string>();
  for (let seed = 0; seed < 512; seed++) {
    const { soldier, look } = fieldIdentity({ ...pilot, intro: { seed } });
    assert.ok(soldier);
    assert.notEqual(soldier.seed % 5, 0);
    assert.notEqual(look.headset, 1);
    assert.equal(look.outfit, defaults.outfit);
    assert.doesNotMatch(soldier.name, / (Hale|Iles|Okafor|Reyes|Venn)$/);
    assert.notEqual(soldier.call, 'Venn');
    heads.add(JSON.stringify(look));
    for (const faction of factions) assert.deepEqual(style(starfarerLook(soldier.seed, faction)), look);
  }
  assert.equal(heads.size, 21);
  assert.notEqual(fieldIdentity({ ...pilot, alias: 'Moss' }).call, 'Moss');
});

test('every commander sees every soldier of a mission in the attire of their own faction', () => {
  const recruit = fieldIdentity(pilot).soldier!;
  const worn = factions.map((faction) => {
    const soldier = { ...recruit, faction };
    // The player's own soldier is drawn by the same record as the others are.
    const own = fieldIdentity({ alias, look: { ...defaults, outfit: 1 }, pilot: soldier });
    assert.equal(own, memberIdentity(soldier));
    const { outfit, ...head } = own.look;
    const { outfit: fatigues, ...drawn } = style(starfarerLook(soldier.seed, faction));
    assert.deepEqual(head, drawn, 'their head and skin are their own');
    assert.notEqual(outfit, fatigues);
    // What draws them takes a look as it comes, so it has to survive being read again.
    assert.equal(style(own.look).outfit, outfit);
    return outfit;
  });
  assert.deepEqual(
    worn,
    [0, 1, 2, 3].map((faction) => attireFrom + faction),
  );
  assert.equal(options.outfit[worn[0]!], undefined, 'nobody buys or picks one');
});

test('a first local pledge carries the survivor and purchases across, preserving six applicants and all credits', () => {
  const expected = fieldIdentity({ ...pilot, intro: service, soldierServicePoints: service.points }).soldier!;
  for (const faction of factions) {
    const data = new Map<string, string>();
    const open = () => ({
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
    const empty = newRoster(alias);
    empty.market = { version: 1, patches: 1, glyphs: [], outfits: [], weapons: [], lastPurchase: today };
    recruitFile(open, alias).write(empty);
    const before = new Map(data);
    const visit = () => recruitDesk(open, alias, faction, today, undefined, service);
    const draft = visit();
    assert.equal(draft.survivor, expected.call);
    assert.equal(draft.active, 1);
    assert.equal(draft.candidates.length, 6);
    assert.ok(draft.candidates.every((person) => person.call !== expected.call && person.id !== expected.id));
    const choice = { kind: 'hire' as const, revision: draft.revision, id: draft.candidates[0]!.id };
    assert.throws(() => recruitDesk(open, alias, faction, today, choice, { seed: 1, points: 6 }), /changed/);
    assert.throws(() => recruitDesk(open, alias, faction, today, choice, { ...service, kills: 28 }), /changed/);
    assert.deepEqual(data, before);
    const hired = enlist(open, alias, faction, today, service);
    assert.deepEqual(hired.candidates, draft.candidates);
    assert.equal(hired.credits, empty.credits);
    assert.equal(hired.active, 1);
    assert.equal(hired.survivor, undefined);
    assert.deepEqual(selectedStarfarer(localCrew(open, alias), alias), { ...expected, faction, missions: 1 });
    const crew = recruitFile(open, alias).crew!;
    assert.deepEqual(crew.squad, [expected.id]);
    assert.equal(crew.guns.length, 1);
    assert.equal(crew.guns[0]!.issuedTo, expected.id);
    assert.equal(crew.guns[0]!.f, faction);
    assert.equal(crew.soldiers[0]!.weapon, crew.guns[0]!.id);
    assert.equal(crew.soldiers[0]!.kills, service.kills);
    assert.equal(crew.soldiers[0]!.rescues, 0);
    const recover = recruitDesk(open, alias, faction, today, undefined, { ...service, kills: 0, points: 0 });
    assert.deepEqual(recover.returning, selectedStarfarer(localCrew(open, alias), alias));
    assert.deepEqual(crew.market, empty.market);
    assert.throws(() => recruitDesk(open, alias, faction, today, choice, service), /changed/);
    assert.equal(visit().active, 1);
    assert.equal(recruitDesk(open, alias, faction, today, undefined, { ...service, seed: 9 }).active, 1);
    assert.deepEqual(recruitFile(open, alias).crew, crew);
  }
});
