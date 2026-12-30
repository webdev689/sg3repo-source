import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commandRecord } from './commandRecord.ts';
import { crewOf, minute, now, sent, sortie } from './crewForTests.ts';
import { REPORTS_MOST } from './debrief.ts';
import { gearDesk } from './gearDesk.ts';
import { marketKey } from './market.ts';
import { marketDesk } from './marketDesk.ts';
import { type Checkup, diagnose } from './medical.ts';
import { type Applicant, GUNS_MOST, storeGun } from './recruitRoster.ts';
import { countCargo, yieldFor } from './cargo.ts';
import { type Sent, sortieOf } from './sortie.ts';
import { rollFind } from './weaponFind.ts';
import { starfarerRecord } from './starfarer.ts';

/** A mission's name for which `person`, back as `how` says, is found to be `outcome`. */
function missionFor(person: Applicant, how: Partial<Sent>, outcome: Checkup['outcome'], from = 0): string {
  for (let tries = from; tries < from + 5000; tries++)
    if (diagnose(sent(person, how), person.bionics, `m${tries}`, 0).outcome === outcome) return `m${tries}`;
  return assert.fail(`never ${outcome}`);
}

test('a mission is settled once: its points, its pay and its record, and nothing for anyone who stayed', () => {
  const { crew, fly, have, kept } = crewOf(2);
  have((all) => (all.soldiers[0]!.points = 8));
  const [lead, other] = crew().soldiers as [Applicant, Applicant];
  const { credits } = crew();
  const flown = sortie('m1', [sent(lead, { kills: 7 })]);
  assert.deepEqual(fly([flown]), { faction: 'Jovian' });
  const after = crew();
  const [person, home] = after.soldiers as [Applicant, Applicant];
  assert.deepEqual([person.missions, person.kills, person.points, person.rank], [2, 10, 10, 'Trooper']);
  assert.equal(after.credits, credits + 100);
  assert.match(
    person.record.join('|'),
    /Promoted to Trooper · Relay\|#2 · Relay · Clear the route · Extracted standing/,
  );
  assert.deepEqual(home, other);
  const record = commandRecord(after, 'Mariner')!;
  assert.deepEqual([record.missions, record.wins, record.kills], [1, 1, 7]);
  const before = [...kept];
  fly([{ ...flown, credits: 0 }], now + 5 * minute);
  assert.deepEqual([...kept], before, 'read again, it writes nothing');
});

test('service points: one for the objective, one more for getting out, none for a mission failed', () => {
  const { crew, fly, have } = crewOf(1);
  const points = () => crew().soldiers[0]!.points;
  const [lead] = crew().soldiers as [Applicant];
  fly([sortie('lost', [sent(lead, { kills: 90 })], { primary: false })]);
  assert.equal(points(), 0);
  const how = { status: 'left' } as const;
  const left = missionFor(lead, how, 'injured');
  fly([sortie(left, [sent(lead, how)])]);
  assert.equal(points(), 1);
  assert.equal(crew().reports[0]!.success, false, 'no one got out standing');
  have((all) => (all.soldiers[0]!.points = 99) && (all.soldiers[0]!.rank = 'Sergeant'));
  fly([sortie('win', [sent(lead)])]);
  assert.deepEqual([points(), crew().soldiers[0]!.rank], [101, 'Veteran']);
});

test('getting out of a harder mission is worth more service, and being left behind on one is not', () => {
  const flown = (level: number, status: 'standing' | 'left') => {
    const { crew, fly } = crewOf(1);
    const lead = crew().soldiers[0]!;
    fly([
      sortie(missionFor(lead, { status }, status === 'left' ? 'injured' : 'fit'), [sent(lead, { status })], { level }),
    ]);
    return crew().soldiers[0]!.points;
  };
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((level) => flown(level, 'standing')),
    [2, 2, 3, 3, 4],
  );
  assert.equal(flown(4, 'left'), 1);
});

test('a squadmate of another crew is lost in both debriefs or in neither', () => {
  let mourned = 0;
  for (let mission = 0; mission < 200; mission++) {
    const [hers, theirs] = [crewOf(1, 'Harrow'), crewOf(1, 'Quill')];
    const [one, other] = [hers, theirs].map(({ crew }) => crew().soldiers[0]!) as [Applicant, Applicant];
    const how = { status: 'left' } as const;
    // Each is told of the other's soldier by an id of the room's own, as `payOf` has it.
    hers.fly([sortie(`m${mission}`, [sent(one), sent({ ...other, id: 'other-1' }, how)])]);
    theirs.fly([sortie(`m${mission}`, [sent({ ...one, id: 'other-0' }), sent(other, how)])]);
    // Whoever came back whole feels only the loss of a squadmate here.
    if (!hers.crew().reports[0]!.results[0]!.effect) continue;
    mourned++;
    assert.equal(theirs.crew().reports[0]!.results[0]!.outcome, 'dead', `m${mission}`);
  }
  assert.ok(mourned > 5, `${mourned}`);
});

test('a Veteran who goes along gives a junior five points more, once, and only if both get out', () => {
  const { crew, fly, have } = crewOf(2);
  have(({ soldiers: [vet, junior] }) => {
    Object.assign(vet!, { points: 100, rank: 'Veteran' });
    junior!.mentor = vet!.id;
  });
  const team = () => crew().soldiers.map((person) => sent(person));
  const junior = () => crew().soldiers[1]!;
  fly([sortie('m1', team(), { primary: false })]);
  assert.deepEqual([junior().points, junior().mentor], [0, crew().soldiers[0]!.id]);
  fly([sortie('m2', team())]);
  assert.deepEqual([junior().points, junior().mentored, junior().mentor], [7, true, undefined]);
  assert.match(junior().record.join('|'), /Trained with .+ · 5 extra points/);
  fly([sortie('m3', team())]);
  assert.equal(junior().points, 9);
});

test('an injury keeps someone off duty an hour, less a quarter for each mission another flies', () => {
  const { crew, fly } = crewOf(2);
  const [hurt, other] = crew().soldiers as [Applicant, Applicant];
  const how = { status: 'carried', cause: 'claw' } as const;
  fly([sortie(missionFor(hurt, how, 'injured'), [sent(hurt, how)])]);
  const person = () => crew().soldiers.find(({ id }) => id === hurt.id)!;
  assert.deepEqual([person().recoveryUntil, person().injury], [now + 60 * minute, 'Deep cut']);
  assert.deepEqual(person().injuries, { 'Deep cut': 1 });
  assert.deepEqual(crew().squad, [other.id, hurt.id], 'whoever is fit goes first');
  fly([sortie('second', [sent(other)], { at: now + 10 * minute })], now + 10 * minute);
  assert.equal(person().recoveryUntil, now + 45 * minute);
  assert.deepEqual(crew().reports[0]!.saved, [{ call: hurt.call, sooner: 15 * minute }]);
  fly([sortie('third', [sent(other)], { at: now + 40 * minute })], now + 41 * minute);
  assert.equal(person().recoveryUntil, now + 40 * minute, 'never before the mission that hastened it');
});

test('the hour runs from the mission’s end, however late the crew hears of it', () => {
  const { crew, fly } = crewOf(2);
  const [hurt] = crew().soldiers as [Applicant];
  const how = { status: 'carried' } as const;
  const id = missionFor(hurt, how, 'injured');
  fly([sortie(id, [sent(hurt, how)], { at: now + 5 * minute })], now + 50 * minute);
  assert.equal(crew().soldiers.find((each) => each.id === hurt.id)!.recoveryUntil, now + 65 * minute);
});

test('a lost limb is replaced for nothing, and a bionic one lost again is mended', () => {
  const { crew, fly, have } = crewOf(1);
  const how = { status: 'carried', limb: 'left arm' } as const;
  const person = () => crew().soldiers.find(({ status }) => status === 'active')!;
  const first = missionFor(person(), how, 'bionic');
  fly([sortie(first, [sent(person(), how)], { credits: 0 })]);
  assert.deepEqual([person().bionics, person().injury], [['left arm'], 'Bionic fitting, left arm']);
  assert.equal(crew().credits, 0);
  assert.deepEqual(starfarerRecord(person(), 'Mariner')!.bionics, ['left arm']);
  have(({ soldiers }) => (soldiers[0]!.recoveryUntil = 0));
  const again = missionFor(person(), how, 'repair', 5000);
  fly([sortie(again, [sent(person(), how)])]);
  assert.deepEqual([person().bionics, person().injury], [['left arm'], 'Bionic repair, left arm']);
});

test('a lost gun from an envoy is replaced with standard issue and its daily lot stays sold', () => {
  const { open, crew, fly, have } = crewOf(1);
  have((all) => (all.credits = 2000));
  const shop = () => marketDesk(open, 'Mariner', 'Jovian', now);
  const wanted = shop().items.find(({ item }) => item.kind === 'weapon')!;
  const key = marketKey(wanted.item);
  const buy = () => marketDesk(open, 'Mariner', 'Jovian', now, { revision: shop().revision, key });
  buy();
  const board = gearDesk(open, 'Mariner')!;
  const lead = crew().soldiers[0]!;
  const bought = board.guns.find(({ carrier }) => !carrier)!;
  gearDesk(open, 'Mariner', { revision: board.revision, id: lead.id, gun: bought.id });
  const how = { status: 'left' } as const;
  fly([sortie(missionFor(lead, how, 'injured'), [sent(lead, how)], { credits: 0 })]);
  const after = crew();
  assert.ok(!after.guns.some(({ id }) => id === bought.id));
  const issued = after.guns.find(({ id }) => id === after.soldiers[0]!.weapon)!;
  assert.deepEqual([issued['type'], issued['level'], issued['standard']], [0, 1, true]);
  assert.equal(shop().items.find(({ item }) => marketKey(item) === key)!.remaining, 0);
  assert.throws(buy, /Sold out/);
  assert.deepEqual(crew(), after);
});

/** A crew of `size` with a weapon found on its first mission, handed to its first Starfarer, and how to hand more. */
function armedCrew(size: number) {
  const { open, crew, fly, have } = crewOf(size);
  const hand = (id: string, gun: string) =>
    gearDesk(open, 'Mariner', { revision: gearDesk(open, 'Mariner')!.revision, id, gun });
  const people = crew().soldiers;
  fly([sortie('armed', [sent({ id: 'other-0', call: 'Rook', name: 'Ada Lake' }), sent(people[0]!)], { weapon: 4 })]);
  const plain = people.map(({ weapon }) => weapon);
  const found = crew().guns.find((gun) => gun['standard'] === false)!.id;
  hand(people[0]!.id, found);
  const held = () => Object.fromEntries(crew().soldiers.map(({ id, weapon }) => [id, weapon]));
  const guns = () => crew().guns.map(({ id }) => id);
  return { crew, fly, have, hand, held, guns, people, plain, found };
}

test('left behind, someone loses the weapon they went with, whatever they were handed while they were away', () => {
  const how = { status: 'left' } as const;
  const { crew, fly, hand, held, guns, people, plain, found } = armedCrew(1);
  const [lead] = people as [Applicant];
  const mission = missionFor(lead, how, 'injured');
  hand(lead.id, plain[0]!);
  fly([sortie(mission, [sent(lead, { ...how, gun: found })])]);
  assert.deepEqual([guns(), held()], [plain, { [lead.id]: plain[0] }], 'the one in their hands is still theirs');
  assert.equal(crew().reports.length, 2);
  const old = armedCrew(1);
  old.hand(lead.id, plain[0]!);
  old.fly([sortie(mission, [sent(lead, how)])]);
  assert.deepEqual(old.guns()[0], found, 'a mission that does not say costs the one they hold');
  assert.deepEqual([old.guns().length, old.held()[lead.id]], [2, old.guns()[1]]);
});

test('a weapon left behind is gone from whoever holds it by then, who is issued a standard one', () => {
  const how = { status: 'left' } as const;
  for (const both of [false, true]) {
    const { crew, fly, hand, held, guns, people, plain, found } = armedCrew(2);
    const [lead, mate] = people as [Applicant, Applicant];
    const team = [sent(lead, { ...how, gun: found }), sent(mate, { ...(both && how), gun: plain[1]! })];
    const lives = (mission: string) => team.every((one, pad) => diagnose(one, [], mission, pad).outcome !== 'dead');
    const mission = Array.from({ length: 500 }, (_none, each) => `m${each}`).find(lives)!;
    // They swap weapons while both are away.
    hand(lead.id, plain[1]!);
    fly([sortie(mission, team)]);
    const { [lead.id]: hers, [mate.id]: theirs } = held();
    assert.ok(!guns().includes(found) && guns().includes(plain[0]!));
    assert.equal(guns().length, 3);
    assert.equal(new Set([hers, theirs, plain[0]]).size, 3, 'one each, and the spare');
    assert.equal(hers === plain[1], !both);
    const issued = crew().guns.find(({ id }) => id === theirs)!;
    assert.deepEqual([issued['standard'], issued['issuedTo']], [true, mate.id]);
  }
});

test('a weapon that is no longer aboard is neither lost again nor taught, and the crew still settles', () => {
  const { crew, fly, hand, held, guns, have, people, plain, found } = armedCrew(1);
  const [lead] = people as [Applicant];
  hand(lead.id, plain[0]!);
  have((all) => (all.guns = all.guns.filter(({ id }) => id !== found)));
  const how = { status: 'left', gun: found } as const;
  assert.deepEqual(fly([sortie(missionFor(lead, how, 'injured'), [sent(lead, how)])]), { faction: 'Jovian' });
  assert.deepEqual([guns(), held()], [plain, { [lead.id]: plain[0] }]);
  assert.deepEqual([crew().reports.length, crew().guns[0]!['xp']], [2, 100], 'only what the first mission taught it');
});

test('a mission teaches the weapon they went with, not the one they were handed since', () => {
  const { crew, fly, hand, people, plain, found } = armedCrew(1);
  const [lead] = people as [Applicant];
  hand(lead.id, plain[0]!);
  const learned = () => Object.fromEntries(crew().guns.map((gun) => [gun.id, gun['xp']]));
  const before = learned();
  fly([sortie('m1', [sent(lead, { gun: found })])]);
  assert.deepEqual(learned(), { ...before, [found]: 100 });
  fly([sortie('m2', [sent(lead)])]);
  assert.deepEqual(
    learned(),
    { [plain[0]!]: (before[plain[0]!] as number) + 100, [found]: 100 },
    'or where it is not said',
  );
});

test('the fallen leave the crew for the memorial, their weapon stays if it was carried out, and a reserve steps up', () => {
  const { open, crew, fly, have } = crewOf(5);
  const reserve = crew().soldiers.at(-1)!;
  assert.ok(!crew().squad.includes(reserve.id));
  const [lost, mate] = crew().soldiers as [Applicant, Applicant];
  have(({ soldiers }) => (soldiers[1]!.mentor = lost.id));
  const how = { status: 'carried', cause: 'bullet', kills: 4 } as const;
  const id = missionFor(lost, how, 'dead');
  fly([sortie(id, [sent(lost, how), sent(mate)])]);
  const after = crew();
  assert.ok(!after.soldiers.some((each) => each.id === lost.id));
  const [fallen] = after.memorial;
  assert.deepEqual(
    [fallen!.call, fallen!.place, fallen!.cause, fallen!.missions, fallen!.kills, fallen!.survivors],
    [lost.call, 'Relay', 'bullet', 2, 7, [mate.id]],
  );
  assert.equal(after.soldiers[0]!.mentor, undefined);
  assert.equal(gearDesk(open, 'Mariner')!.guns.find((gun) => gun.id === lost.weapon)!.carrier, null);
  assert.ok(after.squad.includes(reserve.id) && !after.squad.includes(lost.id));
  assert.equal(commandRecord(after, 'Mariner')!.kills, 4, 'the report still counts them');
  assert.equal(after.soldiers.length, 4, 'and their berth is free');
});

test('others’ Starfarers count for what they did there, and are never this crew’s to settle', () => {
  const { crew, fly } = crewOf(1);
  const [lead] = crew().soldiers as [Applicant];
  const guest = { id: 's99-9', call: 'Rook', name: 'Ada Lake' };
  fly([sortie('m1', [sent(lead, { rescued: [guest.id] }), sent(guest, { status: 'carried' })])]);
  const after = crew();
  assert.deepEqual([after.reports[0]!.results.length, after.soldiers.length], [1, 1]);
  assert.equal(after.soldiers[0]!.rescues, 1);
  assert.match(after.soldiers[0]!.record.join('|'), /rescued Ada Lake “Rook” · Relay/);
  fly([sortie('m2', [sent(guest)])]);
  assert.equal(crew().reports.length, 1);
});

test('with everyone off duty and no Credits for another, the faction lends someone, until one is fit again', () => {
  const { crew, fly, have, owner, open } = crewOf(1);
  const [lead] = crew().soldiers as [Applicant];
  const how = { status: 'carried' } as const;
  const id = missionFor(lead, how, 'injured');
  fly([sortie(id, [sent(lead, how)], { credits: 0 })]);
  const loan = crew().soldiers.find(({ status }) => status === 'loan')!;
  assert.deepEqual(crew().squad, [loan.id, lead.id]);
  assert.ok(gearDesk(open, 'Mariner')!.crew.some((each) => each.loan));
  assert.equal(starfarerRecord(loan, 'Mariner')!.loan, true);
  const flown = sortie('lent', [sent(loan)], { credits: 0, at: now + minute });
  fly([flown], now + minute);
  assert.equal(crew().soldiers.find((each) => each.id === loan.id)!.points, 0, 'a loan earns no rank');
  fly([flown], now + 61 * minute);
  assert.ok(!crew().soldiers.some(({ status }) => status === 'loan'), 'back to the faction');
  assert.deepEqual(crew().squad, [lead.id]);
  have((all) => (all.credits = 500));
  const again = missionFor(lead, how, 'injured', 5000);
  fly([sortie(again, [sent(lead, how)], { at: now + 62 * minute })], now + 62 * minute);
  assert.ok(!crew().soldiers.some(({ status }) => status === 'loan'), 'no one is lent to a crew that can hire');
  assert.equal(owner.faction, 'Jovian');
});

test('a loan taken back while on a mission still brings home its report, its lessons and the weapon found', () => {
  const how = { status: 'carried', kills: 5 } as const;
  /** What a crew comes to whose only fit one, a loan, flies a mission, the crew `read` meanwhile or not. */
  const flown = (outcome: Checkup['outcome'], read: boolean) => {
    const { crew, fly } = crewOf(1);
    const [lead] = crew().soldiers as [Applicant];
    fly([sortie(missionFor(lead, how, 'injured'), [sent(lead, how)], { credits: 0 })]);
    const loan = crew().soldiers.find(({ status }) => status === 'loan')!;
    if (read) fly([], now + 61 * minute);
    const id = missionFor(loan, how, outcome, 5000);
    const ended = now + 70 * minute;
    assert.deepEqual(fly([sortie(id, [sent(loan, how)], { at: ended, weapon: 4 })], ended), { faction: 'Jovian' });
    const { reports, guns, mastery, soldiers, memorial, squad } = crew();
    const found = guns.filter((gun) => gun['standard'] === false).length;
    const lent = soldiers.filter(({ status }) => status === 'loan').length;
    return { reports, found, mastery, lent, memorial, squad, lead: lead.id };
  };
  for (const outcome of ['injured', 'dead'] as const) {
    const whole = flown(outcome, false);
    const read = flown(outcome, true);
    assert.deepEqual([whole.reports.length, whole.found, whole.lent], [2, 1, 0]);
    assert.equal(read.reports[0]!.results[0]!.outcome, outcome);
    assert.deepEqual(read, whole, `${outcome}: read or not, the crew comes to the same`);
    assert.deepEqual([read.memorial.length, read.squad], [Number(outcome === 'dead'), [read.lead]]);
  }
});

test('the crew’s file stays small however long it serves, and its totals keep counting', () => {
  const { crew, fly, kept } = crewOf(4);
  const sizes: number[] = [];
  for (let flown = 1; flown <= 120; flown++) {
    const team = crew()
      .soldiers.filter(({ status }) => status === 'active')
      .map((person) => sent(person, { kills: 1 }));
    fly([sortie(`m${flown}`, team, { at: now + flown * 90 * minute })], now + flown * 90 * minute);
    sizes.push([...kept.values()][0]!.length);
  }
  const record = commandRecord(crew(), 'Mariner')!;
  assert.deepEqual([record.missions, record.wins, record.kills], [120, 120, 480]);
  assert.equal(crew().reports.length, REPORTS_MOST);
  assert.ok(sizes.at(-1)! < sizes[59]! * 1.05, `${sizes[59]} characters, then ${sizes.at(-1)}`);
  assert.ok(sizes.at(-1)! < 80_000);
});

test('what is said of a mission is read whole or not at all', () => {
  const good = sortie('m1', [sent({ id: 's1-1', call: 'Vale', name: 'Ivo Moss' }, { rescued: ['s1-1', 's8-8'] })]);
  assert.deepEqual(sortieOf(good)!.team[0]!.rescued, [], 'no one rescues themselves, or who was not there');
  const [who] = good.team;
  for (const bad of [
    null,
    { ...good, team: [] },
    { ...good, team: [who, who] },
    { ...good, primary: 'yes' },
    { ...good, credits: -1 },
    { ...good, at: null },
    { ...good, team: [{ ...who, maxHp: 0 }] },
    { ...good, team: [{ ...who, status: 'gone' }] },
  ])
    assert.equal(sortieOf(bad), null);
  const armed = (gun: unknown) => sortieOf({ ...good, team: [{ ...who, gun }] })!.team[0]!;
  assert.equal(armed('g2').gun, 'g2');
  assert.ok(!('gun' in armed(7)), 'a weapon it does not name well is one it does not say');
});

test('a weapon brought out of a mission is in the armory once, named in its report, and free to carry', () => {
  const { crew, fly, open } = crewOf(1);
  const [lead] = crew().soldiers as [Applicant];
  const flown = sortie('m1', [sent(lead)], { weapon: 4 });
  fly([flown]);
  fly([flown]);
  const { guns, reports } = crew();
  assert.equal(guns.length, 2);
  const found = guns.find((gun) => gun['standard'] === false)!;
  assert.deepEqual(reports[0]!.found, { variant: found['type'], tier: found['rarity'], archetype: found['archetype'] });
  assert.ok(!('weapon' in reports[0]!));
  const board = gearDesk(open, 'Mariner')!;
  gearDesk(open, 'Mariner', { revision: board.revision, id: lead.id, gun: found.id });
  assert.equal(crew().soldiers[0]!.weapon, found.id);
  fly([sortie('m2', [sent(lead)])]);
  assert.deepEqual([crew().guns.length, crew().reports[0]!.found], [2, undefined], 'none was found there');
});

test('a returned loan still delivers its pending cargo, mastery and weapon after intervening debriefs', () => {
  for (const reconnect of [false, true]) {
    const { crew, have, fly } = crewOf(1);
    have(({ soldiers }) => (soldiers[0]!.recoveryUntil = now + minute));
    fly([], now);
    const [lead, loan] = crew().soldiers as [Applicant, Applicant];
    assert.equal(loan.status, 'loan');
    fly([], now + minute);
    const ended = now + 4 * minute;
    const ordinary = (id: string) => sortie(id, [sent(lead, { gun: lead.weapon, shots: 0 })], { at: now + 2 * minute });
    const { variant, tier, weapon } = rollFind(crew(), 'field-w0', 3);
    const gun = { id: 'field-w0', kind: 'weapon', count: 1, x: 0, y: 0, variant, tier, weapon } as const;
    const stock = { id: 'field-l0', kind: 'material', count: 2, x: 0, y: 2, tier: 0 } as const;
    const later = sortie('later', [sent(loan, { gun: loan.weapon, shots: 9 })], {
      at: now + 3 * minute,
      cargo: [{ id: loan.id, equipped: loan.weapon, deployed: [], items: [gun, stock] }],
    });
    if (reconnect) {
      const missed = Array.from({ length: REPORTS_MOST + 1 }, (_none, i) => ordinary('earlier' + i));
      fly([...missed, later], ended);
    } else {
      fly([ordinary('earlier')], ended);
      fly([later], ended);
    }
    const after = crew();
    assert.equal(after.reports[0]!.id, later.id);
    assert.equal(after.reports[0]!.results[0]!.id, loan.id);
    assert.equal(after.mastery['Jovian/0'], 100);
    assert.equal(after.guns.filter((gun) => !gun.standard).length, 1);
    assert.equal(countCargo(after, 'material'), 2);
    assert.equal(
      after.soldiers.some(({ status }) => status === 'loan'),
      false,
    );
    fly(
      Array.from({ length: REPORTS_MOST }, (_none, i) => ordinary('future' + i)),
      ended,
    );
    assert.ok(!crew().soldiers.some(({ id }) => id === loan.id));
    assert.ok(!crew().guns.some(({ loanTo }) => loanTo === loan.id));
  }
});

test('a full armory cannot recycle the deployed serial of a later queued flight after a weapon swap', () => {
  const { crew, have, fly } = crewOf(1);
  const lead = crew().soldiers[0]!;
  have((roster) => {
    while (roster.guns.length < GUNS_MOST) {
      storeGun(roster, 0, 'Spare.');
      roster.guns.at(-1)!.xp = 1;
    }
    roster.soldiers[0]!.weapon = roster.guns[1]!.id;
  });
  const newGun = crew().soldiers[0]!.weapon;
  const first = sortie('find', [sent(lead, { gun: newGun, shots: 0 })], { weapon: 3 });
  const second = sortie('deployed', [sent(lead, { gun: lead.weapon, shots: 8 })]);
  assert.deepEqual(fly([first, second]), { faction: 'Jovian' });
  const after = crew();
  assert.equal(after.reports[1]!.found?.converted, true);
  assert.equal(after.guns.find(({ id }) => id === lead.weapon)?.xp, 108);
  assert.equal(after.guns.length, GUNS_MOST);
  assert.ok(countCargo(after, 'material') >= 2);
});

test('a gun extracted in a pack still counts against the armory cap and yields materials if converted', () => {
  const { crew, have, fly } = crewOf(1);
  have((roster) => {
    while (roster.guns.length < GUNS_MOST) {
      storeGun(roster, 0, 'Trained.');
      roster.guns.at(-1)!.xp = 1;
    }
  });
  const before = crew();
  const lead = before.soldiers[0]!;
  const id = 'field-w0';
  const { variant, tier, weapon } = rollFind(before, id, 4);
  const items = [{ id, kind: 'weapon', variant, tier, weapon, count: 1, x: 0, y: 0 }] as const;
  const cargo = [{ id: lead.id, equipped: lead.weapon, deployed: [], items }];
  const flight = sortie('full', [sent(lead, { gun: lead.weapon })], { cargo });
  assert.ok(sortieOf(flight));
  assert.deepEqual(fly([flight]), { faction: 'Jovian' });
  const after = crew();
  assert.equal(after.guns.length, GUNS_MOST);
  assert.deepEqual(
    after.guns.map((gun) => gun.id),
    before.guns.map((gun) => gun.id),
  );
  assert.equal(after.reports[0]!.found?.converted, true);
  assert.deepEqual(after.reports[0]!.found?.recycled, [tier]);
  for (const [item, count] of yieldFor(tier)) assert.equal(countCargo(after, item), count);
});
