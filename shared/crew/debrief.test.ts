import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commandRecord } from './commandRecord.ts';
import { crewOf, minute, now, sent, sortie } from './crewForTests.ts';
import { REPORTS_MOST } from './debrief.ts';
import { gearDesk } from './gearDesk.ts';
import { marketKey } from './market.ts';
import { marketDesk } from './marketDesk.ts';
import { type Checkup, diagnose } from './medical.ts';
import type { Applicant } from './recruitRoster.ts';
import { type Sent, sortieOf } from './sortie.ts';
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

test('left behind, someone loses their weapon for good and is issued a standard one; a bought one can be bought again', () => {
  const { open, crew, fly, have } = crewOf(1);
  have((all) => (all.credits = 600));
  const shop = () => marketDesk(open, 'Mariner', 'armory', now);
  const wanted = shop().items.find(({ owned }) => !owned)!;
  const key = marketKey(wanted.item);
  marketDesk(open, 'Mariner', 'armory', now, { revision: shop().revision, key });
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
  assert.equal(shop().items.find(({ item }) => marketKey(item) === key)!.owned, 0);
  marketDesk(open, 'Mariner', 'armory', now, { revision: shop().revision, key });
  assert.equal(shop().items.find(({ item }) => marketKey(item) === key)!.owned, 1);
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
  assert.deepEqual(reports[0]!.found, { variant: found['type'], tier: found['rarity'] });
  assert.ok(!('weapon' in reports[0]!));
  const board = gearDesk(open, 'Mariner')!;
  gearDesk(open, 'Mariner', { revision: board.revision, id: lead.id, gun: found.id });
  assert.equal(crew().soldiers[0]!.weapon, found.id);
  fly([sortie('m2', [sent(lead)])]);
  assert.deepEqual([crew().guns.length, crew().reports[0]!.found], [2, undefined], 'none was found there');
});
