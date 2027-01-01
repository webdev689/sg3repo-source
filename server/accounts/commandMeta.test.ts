import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weaponStats } from '../../shared/armory.ts';
import { awardGun } from '../../shared/crew/workshop.ts';
import { ageModels, nextModel, passModel, rememberModel, specialistNotes } from './commandMeta.ts';
import { equipCrew, fitScore } from './commandOutfit.ts';
import { identity, startWatch } from './commandPopulation.ts';
import { simulateFlight } from './commandSpoils.ts';
import { noticeFlight } from './commandTrends.ts';
import { prepare, settle } from './commandVessel.ts';
import { HOUR } from './limits.ts';

const first = 500000;
const region = 'tern/cold-harbor';

test('the current weapon readings affect sustained fire, range and the value of upgrades', () => {
  const base = weaponStats(0);
  assert.ok(fitScore('Gunner', base) > fitScore('Gunner', { ...base, damage: base.damage * 0.8 }));
  assert.ok(fitScore('Gunner', base) < fitScore('Gunner', { ...base, mag: base.mag * 2 }));
  const long = weaponStats(4);
  assert.ok(fitScore('Scout', long) > fitScore('Gunner', long));
});

test('only successful, settled work establishes a specialist and mutual trust spreads the actual kit', () => {
  const pilots = startWatch();
  const teacher = pilots[0]!;
  const student = pilots[1]!;
  const original = prepare(teacher, identity(0), first * HOUR)!.issued;
  const armory = teacher.hold!.crew;
  const recovery = awardGun(armory, 6, 4, 'teacher', 'Recovered.');
  equipCrew(armory, identity(0).role, original.person.id);
  const issue = prepare(teacher, identity(0), first * HOUR)!.issued;
  assert.equal(issue.held, recovery);
  const model = 1 + (issue.gun!.variant >> 1);
  const payment = simulateFlight([issue], { hour: first, region, order: 'Defense', won: true, level: 1 }).payments[0]!;
  teacher.acted = first;
  rememberModel(teacher, first, issue);
  assert.equal(teacher.scene?.meta, undefined);
  assert.ok(settle(teacher, payment));
  const crew = teacher.hold!.crew;
  const report = crew.reports[0]!;
  function result(offset: number, success: boolean) {
    const hour = first + offset;
    crew.reports[0] = {
      ...report,
      id: 'watch-' + hour,
      at: hour * HOUR,
      success,
      results: report.results.map((one) => ({ ...one, kills: 3 })),
    };
    teacher.acted = hour;
    rememberModel(teacher, hour, issue);
    rememberModel(teacher, hour, issue);
  }
  for (let i = 0; i < 5; i++) result(i, true);
  const hour = first + 5;
  const saved = structuredClone(teacher);
  assert.equal(saved.scene!.meta!.specialist, model);
  assert.equal(saved.scene!.meta!.recent.length, 5);
  const flown = prepare(student, identity(1), first * HOUR)!.issued;
  const studentPay = simulateFlight([flown], { hour: first, region, order: 'Defense', won: true, level: 1 });
  student.acted = first;
  assert.ok(settle(student, studentPay.payments[0]!));
  rememberModel(student, first, flown);
  const bond = { at: hour, affinity: 60, respect: 60, trust: 61, resentment: 0 };
  student.temper!.peers.push({ ...bond, id: 0 });
  passModel(1, student, 0, saved, hour);
  assert.equal(specialistNotes(student, hour, identity(1).pledge).length, 0);
  saved.temper!.peers.push({ ...bond, id: 1 });
  passModel(1, student, 0, saved, hour);
  assert.equal(specialistNotes(student, hour, identity(1).pledge).length, 1);
  assert.equal(nextModel(student, hour, identity(1).role).alternative, model);
  const current = student.scene!.meta!;
  assert.equal(current.specialist, 0);
  assert.equal(current.adopted, 0);
  const copy = structuredClone(student);
  const spare = awardGun(copy.hold!.crew, 6, 4, 'student', 'Recovered.');
  const next = first + 24;
  const following = prepare(copy, identity(1), next * HOUR)!.issued;
  assert.equal(following.held, spare);
  const payment2 = simulateFlight([following], { hour: next, region, order: 'Defense', won: true, level: 1 });
  copy.acted = next;
  assert.ok(settle(copy, payment2.payments[0]!));
  rememberModel(copy, next, following);
  assert.equal(copy.scene!.meta!.adopted, 1);
  assert.equal(copy.scene!.meta!.specialist, 0);
  current.recent = [model, model];
  assert.equal(nextModel(student, hour + 1, identity(1).role).alternative, undefined);
  ageModels(student, hour + 168, () => true);
  assert.equal(current.tip, undefined);
  for (let i = 5; i < 9; i++) result(i, false);
  assert.equal(specialistNotes(teacher, hour + 4, identity(0).pledge).length, 0);
});

test('a trial uses a spare unassigned serial and is counted only if the pilot actually flies with that model', () => {
  const row = startWatch()[0]!;
  const issued = prepare(row, identity(0), first * HOUR)!.issued;
  const crew = row.hold!.crew;
  const payment = simulateFlight([issued], { hour: first, region, order: 'Defense', won: true, level: 1 }).payments[0]!;
  assert.ok(settle(row, payment));
  row.acted = first;
  rememberModel(row, first, issued);
  const meta = row.scene!.meta!;
  const variant = meta.frame === 4 ? 4 : 6;
  const spare = awardGun(crew, variant, 4, 'field', 'Recovered.');
  const item = crew.guns.find((gun) => gun.id === spare)!;
  for (const copy of crew.guns) copy.locked = true;
  for (let day = 1; day <= 40; day++) assert.equal(nextModel(row, first + 24 * day, 'Medic').alternative, undefined);
  item.locked = false;
  crew.guns.find((gun) => gun.id === issued.held)!.locked = false;
  const trial = Array.from({ length: 40 }, (_value, i) => first + 24 * (i + 1)).find(
    (hour) => nextModel(row, hour, 'Medic').alternative !== undefined,
  );
  assert.ok(trial);
  assert.equal(meta.trials, 0);
  assert.equal(meta.next![1], 1 + (variant >> 1));
  const field = prepare(row, identity(0), trial * HOUR)!.issued;
  assert.equal(field.held, spare);
  const flight = simulateFlight([field], { hour: trial, region, order: 'Defense', won: true, level: 1 });
  row.acted = trial;
  row.front = region;
  noticeFlight([row], [0], trial, [field]);
  assert.equal(meta.trials, 0);
  assert.ok(settle(row, flight.payments[0]!));
  noticeFlight([row], [0], trial, [field]);
  noticeFlight([row], [0], trial, [field]);
  assert.equal(meta.trials, 1);
  assert.equal(meta.frame, 1 + (variant >> 1));
});
