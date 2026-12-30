import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo } from './cargo.ts';
import { commandRecord } from './commandRecord.ts';
import { enlist } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { districts } from './districts.ts';
import { factions, starfarerHead } from './portrait.ts';
import { inspectRecruitBoard, recruitDesk, type RecruitAction, type RecruitFaction } from './recruitDesk.ts';
import { issue, keepManned, newRoster, openingRecruit, reservedGear, storeGun, type Roster } from './recruitRoster.ts';
import { throwableOf, utilityOf } from './supplies.ts';
import { GUNS_MOST } from './weaponFind.ts';
import { crewKeys, localCrew, selectedStarfarer, starfarerApplicant, starfarerRecord } from './starfarer.ts';

/** A hall as a commander with no crew finds it. */
const browse = (commander: string, faction: RecruitFaction, now: number) =>
  inspectRecruitBoard(() => ({ getItem: () => null, setItem: () => undefined }), commander, faction, now);
const commander = 'Mercer';
const { primary, legacy } = crewKeys(commander);
const midnight = Date.UTC(2026, 11, 21);
const day = 86400000;

function storage() {
  // A new crew has no Credits: this one has earned some to spend.
  const data = new Map([[legacy, JSON.stringify({ ...newRoster(commander), credits: 400 })]]);
  const open = () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  });
  const saved = () => JSON.parse(data.get(primary)!) as Roster;
  const show = (action?: RecruitAction, time = midnight, faction: RecruitFaction = 'Crimson') =>
    recruitDesk(open, commander, faction, time, action);
  const pledge = () => enlist(open, commander, 'Crimson', midnight);
  return { data, open, saved, show, pledge };
}

test('new calls leave Sol Court names, IDs, statements, portraits and field traits unchanged', () => {
  // Portable Recruits v2, newRoster('Mercer',12345), pledge('Crimson').
  const { data, open, show, saved } = storage();
  data.set(legacy, JSON.stringify({ ...newRoster(commander), seed: 12345 }));
  const draft = show(undefined, 0);
  const list = enlist(open, commander, 'Crimson', 0);
  assert.deepEqual(list.candidates, draft.candidates);
  assert.deepEqual(
    list.candidates.map((person) => [person.id, person.name, person.call, person.seed]),
    [
      ['s1ow9h19-1', 'Yana Lund', 'Clover', 3942507517],
      ['s48jhft-2', 'Abel Gray', 'Peak', 2909234060],
      ['sgeernb-3', 'Dev Hayes', 'Buoy', 310854591],
      ['s1y5h561-4', 'Sora Wynn', 'Clasp', 2595952169],
      ['sht6cjy-5', 'Silo Bell', 'Chalk', 1707392796],
      ['ss7v1zy-6', 'Theo Ash', 'Button', 821409919],
    ],
  );
  const first = list.candidates[0]!;
  assert.equal(first.quote, 'I make the parts. I’d like to see what breaks them.');
  assert.equal(first.job, 'Machinist');
  assert.equal(first.personality, 'Loner');
  assert.deepEqual(
    first.traits.map((trait) => trait.id),
    ['H5', 'F2', 'T3', 'C5'],
  );
  assert.equal(starfarerApplicant(saved().candidates[0], commander)?.call, first.call);
  assert.equal(starfarerRecord(saved().candidates[0], commander), null);
});

test('a Starfarer rolls one to four traits, each count about as often and never two of a kind', () => {
  const counts = [0, 0, 0, 0];
  for (let index = 0; index < 100; index++)
    for (const person of browse('Commander ' + index, 'Dorset', midnight).candidates) {
      counts[person.traits.length - 1]!++;
      assert.equal(new Set(person.traits.map((trait) => trait.id[0])).size, person.traits.length);
    }
  for (const count of counts) assert.ok(count > 110 && count < 190, counts.join(' '));
});

test('a recruit rolls an optional utility and something to throw, and the survivor starts with Medpatches and Frags', () => {
  const people = [...Array(100).keys()]
    .map((index) => browse('Commander ' + index, 'Dorset', midnight).candidates)
    .flat();
  const share = (fits: (person: (typeof people)[number]) => boolean) => people.filter(fits).length / people.length;
  const near = (got: number, odds: number, what: string) => assert.ok(Math.abs(got - odds) < 0.07, `${what}: ${got}`);
  for (const kind of ['repairTool', 'medkit', 'none'] as const) {
    near(
      share((person) => utilityOf(person) === kind),
      1 / 3,
      kind,
    );
  }
  near(
    share((person) => !!person.armor),
    1 / 2,
    'armor',
  );
  for (const kind of ['frag', 'inferno', 'vortex'] as const) {
    near(
      share((person) => throwableOf(person) === kind),
      1 / 3,
      kind,
    );
    for (const person of people.filter((each) => throwableOf(each) === kind))
      assert.equal(person.brought?.kind, kind === 'frag' ? undefined : kind);
  }
  const brought = people.flatMap((person) => person.brought ?? []);
  for (const [tier, odds] of [0.6, 0.3, 0.1].entries())
    near(brought.filter((each) => each.tier === tier).length / brought.length, odds, 'grade ' + tier);
  for (let seed = 1; seed < 20; seed++) {
    const survivor = openingRecruit('Commander ' + seed, { seed, points: 14 });
    assert.deepEqual([utilityOf(survivor), throwableOf(survivor), survivor.brought], ['medkit', 'frag', undefined]);
  }
});

test('visiting every envoy leaves the account alone and presents six distinct records until midnight UTC', () => {
  const { data, show } = storage();
  data.clear();
  const first = new Set<string>();
  for (const faction of factions) {
    const today = show(undefined, midnight + day - 1, faction);
    const tomorrow = browse(commander, faction, midnight + day);
    assert.deepEqual(today, browse(commander, faction, midnight));
    assert.equal(today.pledge, null);
    assert.equal(today.faction, faction);
    assert.equal(today.resetsAt, midnight + day);
    assert.equal(today.candidates.length, 6);
    assert.deepEqual(today.candidates.slice(2), tomorrow.candidates.slice(0, 4));
    assert.ok(tomorrow.candidates.slice(4).every((person) => !today.candidates.some((old) => old.id === person.id)));
    first.add(today.candidates[0]!.id);
    for (const field of ['name', 'call', 'job', 'quote'] as const)
      assert.equal(new Set(today.candidates.map((person) => person[field])).size, 6);
    assert.equal(new Set(today.candidates.map((person) => starfarerHead(person.seed, faction))).size, 6);
    for (const person of today.candidates) {
      assert.ok(person.traits.length >= 1 && person.traits.length <= 4);
      assert.equal(person.faction, faction);
      assert.ok(districts.some((ward) => person.birthplace === ward.name + ', Raum'));
      assert.notEqual(person.birthplace, person.home);
    }
    assert.throws(
      () => show({ kind: 'hire', revision: today.revision, id: today.candidates[0]!.id }, midnight, faction),
      /pledged/,
    );
  }
  assert.equal(first.size, 4);
  assert.equal(data.size, 0);
});

test('a pledge sticks, a single pin survives vacancies and the oldest unpinned pair rotate once per UTC day', () => {
  const { data, open, pledge, show } = storage();
  const list = pledge(),
    pin = list.candidates[0]!,
    next = list.candidates[1]!;
  const marked = show({ kind: 'pin', id: next.id, revision: list.revision });
  const board = show({ kind: 'pin', id: pin.id, revision: marked.revision });
  assert.equal(board.pinned, pin.id);
  const raw = data.get(primary);
  const visiting = show(undefined, midnight, 'Jovian');
  assert.equal(visiting.pledge, 'Crimson');
  assert.equal(visiting.pinned, '');
  assert.throws(() => enlist(open, commander, 'Jovian', midnight), /permanent/);
  assert.throws(
    () => show({ kind: 'pin', id: visiting.candidates[0]!.id, revision: visiting.revision }, midnight, 'Jovian'),
    /pledged/,
  );
  assert.throws(() => show({ kind: 'hire', revision: board.revision, id: next.id }, midnight + day), /changed/);
  assert.equal(data.get(primary), raw);
  const tomorrow = show(undefined, midnight + day);
  assert.deepEqual(tomorrow.candidates.slice(0, 4), [pin, ...board.candidates.slice(3)]);
  assert.deepEqual(show(undefined, midnight + day + 123), tomorrow);
  const later = show(undefined, midnight + 9 * day);
  assert.equal(later.pinned, pin.id);
  assert.deepEqual(later.candidates[0], pin);
  assert.deepEqual(show(undefined, midnight).candidates, later.candidates);
});

test('one free manual refresh per UTC day keeps the pin, fills vacancies and survives reopening', () => {
  const { data, open, pledge, show, saved } = storage();
  const first = pledge();
  const kept = first.candidates[3]!;
  const pinned = show({ kind: 'pin', id: kept.id, revision: first.revision });
  const board = show({ kind: 'hire', id: first.candidates[1]!.id, revision: pinned.revision });
  const crew = saved();
  assert.ok(board.canRefresh);
  const action = { kind: 'refresh', revision: board.revision } as const;
  const order = orderOf({ desk: 'recruit', faction: 'Crimson', action });
  assert.ok(order);
  runOrder(open, { alias: commander }, order, midnight + day - 1);
  const fresh = show();
  assert.equal(fresh.canRefresh, false);
  assert.equal(fresh.pinned, kept.id);
  assert.deepEqual(fresh.candidates[0], kept);
  assert.equal(fresh.candidates.length, 6);
  assert.ok(fresh.candidates.slice(1).every((person) => !board.candidates.some(({ id }) => id === person.id)));
  assert.equal(fresh.credits, board.credits);
  assert.deepEqual(saved().guns, crew.guns);
  assert.deepEqual(saved().soldiers, crew.soldiers);
  assert.equal(saved().recruitRefreshDay, midnight / day);
  const stored = data.get(primary);
  assert.throws(() => show(action), /changed/);
  assert.throws(() => show({ kind: 'refresh', revision: fresh.revision }), /midnight/);
  const earlier = show(undefined, midnight - day);
  assert.equal(earlier.canRefresh, false);
  assert.throws(() => show({ kind: 'refresh', revision: earlier.revision }, midnight - day), /midnight/);
  const tomorrow = inspectRecruitBoard(open, commander, 'Crimson', midnight + day);
  assert.ok(tomorrow.canRefresh);
  assert.equal(data.get(primary), stored);
  const next = show({ kind: 'refresh', revision: tomorrow.revision }, midnight + day);
  assert.equal(next.canRefresh, false);
  assert.deepEqual(next.candidates[0], kept);
  assert.equal(saved().recruitRefreshDay, midnight / day + 1);
});

test('a visit cannot spend a refresh and an invalid refresh date never rolls the board', () => {
  const { data, pledge, show, saved } = storage();
  const visitor = show();
  assert.equal(visitor.canRefresh, false);
  assert.throws(() => show({ kind: 'refresh', revision: visitor.revision }), /pledged/);
  pledge();
  const foreign = show(undefined, midnight, 'Dorset');
  assert.equal(foreign.canRefresh, false);
  assert.throws(() => show({ kind: 'refresh', revision: foreign.revision }, midnight, 'Dorset'), /pledged/);
  const crew = saved();
  for (const recruitRefreshDay of [-1, 1.1, midnight / day + 1, 'yesterday']) {
    const bad = JSON.stringify({ ...crew, recruitRefreshDay });
    data.set(primary, bad);
    assert.throws(() => show(), /unreadable/);
    assert.equal(data.get(primary), bad);
  }
});

test('a clock rollback cannot pin or hire from a future roster even with the current preview', () => {
  const { pledge, show, saved } = storage();
  pledge();
  const tomorrow = show(undefined, midnight + day);
  const before = saved();
  const earlier = show();
  assert.deepEqual(earlier.candidates, tomorrow.candidates);
  for (const kind of ['hire', 'pin'] as const)
    assert.throws(() => show({ kind, id: earlier.candidates[0]!.id, revision: earlier.revision }), /changed/);
  assert.deepEqual(saved(), before);
});

test('a full armory protects hire payments and candidates while allowing temporary relief for an injured crew', () => {
  const { data, pledge, show, saved } = storage();
  const board = pledge();
  show({ kind: 'hire', id: board.candidates[0]!.id, revision: board.revision });
  const crew = saved();
  while (reservedGear(crew) < GUNS_MOST - 1) storeGun(crew, 0, 'Spare.');
  crew.soldiers[0]!.recoveryUntil = midnight + day;
  crew.offers = crew.replacements = 1;
  data.set(primary, JSON.stringify(crew));
  const available = show();
  assert.equal(available.armoryFull, undefined);
  storeGun(crew, 0, 'Last slot.');
  data.set(primary, JSON.stringify(crew));
  const list = show();
  assert.equal(list.armoryFull, true);
  assert.deepEqual(list.candidates, available.candidates);
  assert.notEqual(list.revision, available.revision);
  assert.throws(() => show({ kind: 'hire', id: list.candidates[0]!.id, revision: available.revision }), /changed/);
  for (const mode of ['credits', 'offer', 'replacement'] as const)
    assert.throws(
      () => show({ kind: 'hire', id: list.candidates[0]!.id, revision: list.revision, mode }),
      /room in the armory/,
    );
  assert.deepEqual(saved(), crew);
  assert.ok(keepManned(crew, midnight));
  assert.equal(crew.soldiers.at(-1)!.status, 'loan');
});

test('every recruit brings the exact gear shown, including a mix of basic and fitted guns', () => {
  const rarities = new Set<number>();
  const partTiers = new Set<number>();
  const slots = new Set<number>();
  for (const faction of factions) {
    const { data, open, show, saved } = storage();
    const when = midnight;
    data.set(legacy, JSON.stringify({ ...newRoster(commander), credits: 600 }));
    let board = enlist(open, commander, faction, when);
    const pair = board.candidates.map((person) => Math.floor(person.frame / 2) + '/' + person.throwable);
    assert.equal(new Set(pair).size, 6);
    assert.deepEqual(show(undefined, when, faction).candidates, board.candidates);
    for (const person of board.candidates) {
      const { kit } = person;
      rarities.add(kit.rarity);
      const parts = Object.values(kit.attachments);
      slots.add(parts.length);
      for (const part of parts) {
        if (part.item === 'scope') assert.ok(person.frame === 4 || person.frame === 5);
        partTiers.add(part.tier);
      }
      board = show({ kind: 'hire', id: person.id, revision: board.revision }, when, faction);
      const gun = saved().guns.find((entry) => entry.issuedTo === person.id)!;
      assert.equal(gun.standard, true);
      assert.equal(gun.type, person.frame);
      const crew = saved();
      const member = crew.soldiers.find((one) => one.id === person.id)!;
      assert.deepEqual(
        [member.utility, member.throwable, member.brought],
        [person.utility, person.throwable, person.brought],
      );
      const worn = crew.goods?.filter((item) => item.where === 'armor-' + person.id) ?? [];
      assert.deepEqual(
        worn.map(({ kind, tier }) => ({ kind, tier })),
        person.armor ? [person.armor] : [],
      );
      assert.deepEqual(gun, { ...gun, ...kit });
    }
    assert.equal(board.credits, 0);
  }
  assert.ok(rarities.size > 1 && partTiers.size > 1);
  assert.ok(slots.has(0) && Math.max(...slots) >= 2);
});

test('free issue after losing a fitted gun cannot duplicate the signing equipment', () => {
  const { pledge, show, saved } = storage();
  const first = pledge();
  const fitted = first.candidates.find((person) => Object.keys(person.kit.attachments).length)!;
  show({ kind: 'hire', revision: first.revision, id: fitted.id });
  const crew = saved();
  const person = crew.soldiers[0]!;
  crew.guns[0]!.lost = true;
  issue(crew, person);
  const replacement = crew.guns.find((gun) => gun.id === person.weapon)!;
  assert.equal(replacement.rarity, 0);
  assert.deepEqual(replacement.perks, []);
  assert.deepEqual(replacement.attachments, {});
});

test('hiring issues one owned firearm, fills a squad slot and links command and Starfarer without assigning a reserve', () => {
  const { data, open, pledge, show, saved } = storage();
  let board = pledge();
  const first = board.candidates[0]!;
  board = show({ kind: 'pin', id: first.id, revision: board.revision });
  assert.throws(() => show({ kind: 'hire', mode: 'offer', id: first.id, revision: board.revision }), /No free offers/);
  const action = { kind: 'hire', id: first.id, revision: board.revision } as const;
  board = show(action);
  assert.equal(board.credits, 300);
  assert.equal(board.pinned, '');
  assert.equal(board.candidates.length, 5);
  const crew = saved(),
    gun = crew.guns[0]!;
  assert.equal(crew.soldiers[0]!.weapon, gun.id);
  assert.deepEqual(
    [gun.owner, gun.f, gun.issuedTo, gun.type, gun.rarity, gun.level, gun.xp],
    [commander, 'Crimson', first.id, first.frame, first.kit.rarity, 1, 0],
  );
  assert.equal(starfarerApplicant(crew.soldiers[0], commander), null);
  const record = selectedStarfarer(localCrew(open, '  MERCER '), '  MERCER ');
  assert.equal(record?.id, first.id);
  assert.deepEqual(record?.traits, first.traits);
  assert.equal(record?.birthplace, first.birthplace);
  assert.equal(commandRecord(localCrew(open, commander), commander)?.active, 1);
  assert.equal(commandRecord(localCrew(open, commander), commander)?.credits, board.credits);
  assert.throws(() => show(action), /changed/);
  for (let i = 0; i < 3; i++) board = show({ kind: 'hire', id: board.candidates[0]!.id, revision: board.revision });
  assert.equal(board.credits, 0);
  assert.throws(() => show({ kind: 'hire', id: board.candidates[0]!.id, revision: board.revision }), /enough Credits/);
  const crewAtFour = saved();
  data.set(primary, JSON.stringify({ ...crewAtFour, offers: 1, replacements: 1 }));
  board = show();
  for (const mode of ['offer', 'replacement'] as const)
    board = show({ kind: 'hire', mode, id: board.candidates[0]!.id, revision: board.revision });
  assert.deepEqual(
    [board.credits, board.replacements, board.offers, board.active, board.candidates.length],
    [0, 0, 0, 6, 6],
  );
  assert.deepEqual(saved().squad, crewAtFour.squad);
  assert.equal(new Set(saved().guns.map((item) => item.id)).size, 6);
  assert.deepEqual(show(undefined, midnight + day).active, 6);
  assert.equal(selectedStarfarer(localCrew(open, commander), commander)?.id, first.id);
});

test('older saves keep their application order, unknown birthplaces, squad, account resources and unrelated extensions', () => {
  const { data, pledge, show, saved } = storage();
  const list = pledge();
  show({ kind: 'hire', id: list.candidates[0]!.id, revision: list.revision });
  const crew = saved();
  delete crew.recruitDay;
  for (const person of [...crew.candidates, ...crew.soldiers]) delete person.birthplace;
  const file = JSON.stringify({ ...crew, custom: { inventory: 42 }, mastery: { Claret: 2 } });
  data.clear();
  data.set(legacy, file);
  const opened = show(),
    restored = saved();
  assert.equal(opened.candidates[0]!.birthplace, 'Unrecorded');
  assert.deepEqual(restored.candidates, crew.candidates);
  assert.deepEqual(restored.soldiers, crew.soldiers);
  assert.deepEqual(restored.squad, crew.squad);
  assert.equal(restored.credits, crew.credits);
  assert.deepEqual(restored.mastery, { Claret: 2 });
  assert.deepEqual((restored as Roster & { custom: unknown }).custom, { inventory: 42 });
  assert.equal(data.get(legacy), file);
  assert.equal(data.get(primary + '.backup'), data.get(primary));
  const tomorrow = show(undefined, midnight + day);
  assert.equal(tomorrow.candidates.length, 6);
  assert.ok(tomorrow.candidates.slice(-3).every((person) => person.birthplace !== 'Unrecorded'));
});

test('invalid identities, corrupt saves, stale approvals and failed storage leave the existing desk intact', () => {
  const { open, data, pledge, show, saved } = storage();
  const board = pledge(),
    crew = saved();
  const action = { kind: 'hire', id: board.candidates[1]!.id, revision: board.revision } as const;
  assert.throws(
    () =>
      recruitDesk(
        () => {
          throw Error();
        },
        commander,
        'Crimson',
        midnight,
        action,
      ),
    /storage/,
  );
  assert.throws(
    () =>
      recruitDesk(
        () => ({
          ...open(),
          setItem: () => {
            throw Error();
          },
        }),
        commander,
        'Crimson',
        midnight,
        action,
      ),
    /save/,
  );
  assert.deepEqual(saved(), crew);
  data.set(primary, JSON.stringify({ ...crew, credits: 123 }));
  assert.throws(() => show(action), /changed/);
  assert.equal(saved().credits, 123);
  data.set(primary, JSON.stringify(crew));
  let reads = 0;
  assert.throws(
    () =>
      recruitDesk(
        () => ({ ...open(), getItem: (key) => (++reads === 1 ? open().getItem(key) : 'concurrent edit') }),
        commander,
        'Crimson',
        midnight,
        action,
      ),
    /changed/,
  );
  assert.deepEqual(saved(), crew);
  for (const invalid of [
    '{',
    JSON.stringify({ ...crew, commander: 'Elsewhere' }),
    JSON.stringify({ ...crew, candidates: [crew.candidates[0], crew.candidates[0]] }),
    JSON.stringify({ ...crew, credits: -1 }),
    JSON.stringify({ ...crew, repaid: -500 }),
    JSON.stringify({ ...crew, repaid: 0.5 }),
    JSON.stringify({ ...crew, settledFlight: 42 }),
    JSON.stringify({ ...crew, settledFlight: '' }),
  ]) {
    data.set(primary, invalid);
    assert.throws(() => show(action), /unreadable/);
    assert.equal(data.get(primary), invalid);
  }
  data.delete(primary);
  assert.throws(() => show(), /unreadable/);
  assert.equal(data.has(primary), false);
});

test('a permanent hire returns the temporary loan and its weapon, preserving the previous history', () => {
  const { data, open, pledge, show, saved } = storage();
  const list = pledge(),
    id = list.candidates[0]!.id;
  show({ kind: 'hire', id, revision: list.revision });
  const crew = saved(),
    person = crew.soldiers[0]!,
    copy = crew.guns[0]!;
  // A loan has no permanent armor. Keep the original recruit's vest aboard.
  for (const piece of crew.goods ?? []) {
    if (piece.where !== 'armor-' + id) continue;
    delete piece.where;
    delete piece.x;
    delete piece.y;
  }
  person.status = 'loan';
  person.loan = true;
  person.price = 0;
  copy.loan = true;
  copy.loanTo = id;
  delete copy.issuedTo;
  data.set(primary, JSON.stringify(crew));
  const prior = show(),
    regular = prior.candidates[0]!.id;
  const hired = show({ kind: 'hire', id: regular, revision: prior.revision });
  const after = saved();
  assert.equal(hired.active, 1);
  assert.equal(after.soldiers[0]!.status, 'retired');
  assert.equal(after.soldiers[0]!.weapon, '');
  assert.deepEqual(after.guns[0]!.history.slice(1), copy.history);
  assert.deepEqual(after.squad, [regular]);
  assert.equal(selectedStarfarer(localCrew(open, commander), commander)?.id, regular);
});

test('a full vessel never spends its last offer or assigns a ninth Starfarer', () => {
  const { data, pledge, show, saved } = storage();
  pledge();
  data.set(primary, JSON.stringify({ ...saved(), credits: 800, offers: 1 }));
  let board = show();
  for (let i = 0; i < 8; i++) board = show({ kind: 'hire', revision: board.revision, id: board.candidates[0]!.id });
  assert.equal(board.active, board.berths);
  const before = data.get(primary);
  assert.throws(
    () => show({ kind: 'hire', mode: 'offer', revision: board.revision, id: board.candidates[0]!.id }),
    /berths/,
  );
  assert.equal(data.get(primary), before);
});

test('an offline season with one pinned application advances the same serials as visiting every day', () => {
  const { data, pledge, show, saved } = storage();
  pledge();
  data.set(primary, JSON.stringify({ ...saved(), credits: 500 }));
  let board = show();
  for (let i = 0; i < 5; i++) board = show({ kind: 'hire', revision: board.revision, id: board.candidates[0]!.id });
  show({ kind: 'pin', revision: board.revision, id: board.candidates[0]!.id });
  const before = data.get(primary)!;
  for (let i = 1; i <= 125; i++) show(undefined, midnight + i * day);
  const regular = saved();
  data.set(primary, before);
  show(undefined, midnight + 125 * day);
  assert.deepEqual(saved(), regular);
});

test('a vest can take the last slot before a hire, without spending the offer or stranding an injured crew', () => {
  const { data, pledge, show, saved } = storage();
  const board = pledge();
  show({ kind: 'hire', id: board.candidates[0]!.id, revision: board.revision });
  const crew = saved();
  while (reservedGear(crew) < GUNS_MOST - 1) storeGun(crew, 0, 'Spare.');
  crew.offers = 1;
  crew.soldiers[0]!.recoveryUntil = midnight + day;
  addCargo(crew, 'badge', 0, 10);
  addCargo(crew, 'crateCrimson', 0, 20);
  data.set(primary, JSON.stringify(crew));
  const before = show();
  assert.ok(!before.armoryFull);
  addCargo(crew, 'fieldVest', 0, 1);
  data.set(primary, JSON.stringify(crew));
  const next = show();
  assert.equal(next.armoryFull, true);
  const hire = { kind: 'hire', id: next.candidates[0]!.id, mode: 'offer' } as const;
  assert.throws(() => show({ ...hire, revision: before.revision }), /changed/);
  assert.throws(() => show({ ...hire, revision: next.revision }), /room in the armory/);
  assert.deepEqual(saved(), crew);
  assert.ok(keepManned(crew, midnight));
  assert.equal(crew.soldiers.at(-1)!.status, 'loan');
});

test('the last slot accepts a gun alone and refuses a gun and vest before any payment', () => {
  const { data, pledge, show, saved } = storage();
  pledge();
  const crew = saved();
  while (reservedGear(crew) < GUNS_MOST - 1) storeGun(crew, 0, 'Spare.');
  crew.offers = crew.replacements = 1;
  data.set(primary, JSON.stringify(crew));
  const board = show();
  assert.equal(board.oneGearSlot, true);
  const armored = board.candidates.find((person) => person.armor)!;
  const light = board.candidates.find((person) => !person.armor)!;
  assert.ok(armored && light);
  for (const mode of ['credits', 'offer', 'replacement'] as const) {
    assert.throws(() => show({ kind: 'hire', revision: board.revision, id: armored.id, mode }), /room in the armory/);
    assert.deepEqual(saved(), crew);
  }
  const full = show({ kind: 'hire', revision: board.revision, id: light.id, mode: 'offer' });
  assert.equal(full.armoryFull, true);
  assert.equal(full.offers, 0);
  assert.equal(reservedGear(saved()), GUNS_MOST);
});

test('a signing vest is issued only once and an old applicant keeps their carbine', () => {
  const { data, pledge, show, saved } = storage();
  const board = pledge();
  const armored = board.candidates.find((person) => person.armor)!;
  show({ kind: 'hire', revision: board.revision, id: armored.id });
  const crew = saved();
  const soldier = crew.soldiers[0]!;
  const goods = JSON.stringify(crew.goods);
  crew.guns[0]!.lost = true;
  issue(crew, soldier);
  assert.equal(JSON.stringify(crew.goods), goods);
  delete crew.candidates[0]!.arrivalFrame;
  delete crew.candidates[0]!.signingMark;
  data.set(primary, JSON.stringify(crew));
  const old = show().candidates[0]!;
  assert.ok(old.frame === 0 || old.frame === 1);
  assert.equal(old.armor, undefined);
  crew.candidates[0]!.arrivalFrame = 7;
  data.set(primary, JSON.stringify(crew));
  assert.throws(() => show(), /unreadable/);
});
