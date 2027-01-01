import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Drill, POPULATION, validDrill } from '../../shared/commanders.ts';
import { ledger } from './commandCampaign.ts';
import { fieldRun } from './commandExperience.ts';
import {
  belief,
  decide,
  lessons,
  practice,
  reflect,
  students,
  study,
  teach,
  teachPeer,
  type School,
} from './commandLearning.ts';
import { brief } from './commandLessons.ts';
import { debrief, heardRadio } from './commandPeers.ts';
import { identity, nameOf, pilot, startWatch, type RecordOfService } from './commandPopulation.ts';
import { HOUR } from './limits.ts';

const rescue: Drill = { when: 'down', act: 'rescue', by: 'nearest', then: 'cover' };
const gather: Drill = { when: 'separated', act: 'regroup', by: 'any', then: 'none' };
const hold: Drill = { when: 'extract', act: 'hold', by: 'any', then: 'none' };
const fire: Drill = { when: 'pinned', act: 'cover', by: 'any', then: 'none' };
const lessonsBySide = [rescue, gather, hold, fire];

function joint(fleet: RecordOfService[], sender: number, receiver: number, hour: number) {
  debrief(fleet, sender, receiver, hour);
  debrief(fleet, receiver, sender, hour);
  study(fleet, sender, receiver, hour);
}

test('Voss can teach Wren, but a warning, replay or untested rumor cannot turn into a successful drill', () => {
  const fleet = startWatch();
  const voss = 227;
  const wren = 259;
  assert.equal(nameOf(voss), 'Voss');
  assert.equal(nameOf(wren), 'Wren');
  const student = 258;
  const instructor = fleet[voss]!;
  const w = fleet[wren]!;
  const next = fleet[student]!;
  teach(voss, instructor, rescue, 10);
  assert.equal(decide(voss, instructor, 9), undefined);
  assert.equal(decide(voss, instructor, 10)!.reason, 'lesson');
  study(fleet, voss, wren, 10);
  assert.equal(w.school, undefined);
  joint(fleet, voss, wren, 11);
  assert.deepEqual(brief(wren, w, 11), rescue);
  const rumor = decide(wren, w, 11)!;
  assert.equal(rumor.source, voss);
  assert.equal(rumor.origin, voss);
  assert.equal(rumor.depth, 1);
  assert.equal(rumor.reason, 'mentor');
  assert.equal(rumor.wins, 0);
  assert.equal(rumor.practices, 0);
  for (let i = 0; i < 20; i++) study(fleet, voss, wren, 11);
  assert.deepEqual(decide(wren, w, 11), rumor);
  assert.equal(decide(voss, instructor, 11)!.report, undefined);
  joint(fleet, wren, student, 12);
  assert.equal(next.school, undefined);
  reflect(wren, w, 13, { drill: rescue, won: false, simulated: true });
  study(fleet, wren, student, 13);
  assert.equal(next.school, undefined);
  reflect(wren, w, 14, { drill: rescue, won: true, simulated: true });
  reflect(wren, w, 14, { drill: rescue, won: true, simulated: true });
  assert.equal(decide(wren, w, 14)!.practices, 2);
  study(fleet, wren, student, 14);
  const second = decide(student, next, 14)!;
  assert.equal(second.source, wren);
  assert.equal(second.origin, voss);
  assert.equal(second.depth, 2);
  assert.equal(second.practices, 0);
  assert.deepEqual(second.report, { source: wren, won: true, simulated: true, at: 14 });
  assert.deepEqual(pilot(student, next, 14 * HOUR).mind!.field!.drill, rescue);
  assert.equal(decide(student, next, 86)!.report, undefined);
  reflect(student, next, 15, { drill: rescue, won: true, aid: true });
  joint(fleet, student, voss, 16);
  assert.equal(decide(voss, instructor, 16)!.report, undefined);
  assert.equal(decide(voss, instructor, 16)!.depth, 0);
});

test('credible corrections reduce confidence without changing the observer’s own record', () => {
  const fleet = startWatch();
  const first = fleet[0]!;
  const next = fleet[1]!;
  teach(0, first, rescue, 1);
  reflect(0, first, 1, { drill: rescue, won: true });
  joint(fleet, 0, 1, 2);
  const positive = decide(1, next, 2)!;
  assert.equal(positive.report?.won, true);
  reflect(0, first, 3, { drill: rescue, won: false, injury: true });
  study(fleet, 0, 1, 4);
  const caution = decide(1, next, 4)!;
  assert.equal(caution.report?.won, false);
  assert.ok(caution.confidence < positive.confidence);
  assert.equal(caution.losses, 0);
  assert.equal(caution.wins, 0);
  const before = JSON.stringify(next.school);
  study(fleet, 0, 1, 4);
  assert.equal(JSON.stringify(next.school), before);
  reflect(1, next, 5, { drill: rescue, won: true, aid: true });
  assert.ok(decide(1, next, 5)!.confidence > caution.confidence);
  assert.equal(decide(1, next, 5)!.wins, 1);
});

test('a dispute on either side vetoes teaching even for a mentor, and an unknown channel cannot teach', () => {
  const fleet = startWatch();
  const a = fleet[0]!;
  const b = fleet[1]!;
  joint(fleet, 0, 1, 1);
  ledger(a).protege = 1;
  ledger(b).mentor = 0;
  teach(0, a, gather, 2);
  for (const member of [a, b]) {
    const tie = member.temper!.peers[0]!;
    tie.resentment = 35;
    study(fleet, 0, 1, 2);
    assert.equal(b.school, undefined);
    tie.resentment = 0;
  }
  heardRadio(fleet, 0, 1, 'this is not a drill', 2);
  assert.equal(b.school, undefined);
  heardRadio(fleet, 0, 1, 'drill', 3);
  assert.deepEqual(decide(1, b, 3)!.drill, gather);
});

test('a witnessed run outweighs testimony, repeated accounts are one event, contradictory stories lose force', () => {
  const fleet = startWatch();
  const member = fleet[0]!;
  const person = member.temper!;
  member.front = 'tern/cold-harbor';
  member.order = 'Operation';
  fieldRun(0, member, 8, 1, false, 0, false, false);
  ledger(member).last = [8, member.front, false, 1, 2, 1];
  person.stories.push({ kind: 'lost', site: 'tern', id: 1, at: 8 });
  const prior = belief(member, 8)!;
  assert.equal(prior.losses, 1);
  assert.equal(prior.wins, 0);
  assert.equal(prior.outlook, 'dangerous');
  assert.equal(belief(member, 8, 'rusk'), undefined);
  person.peers.push({ id: 1, at: 9, trust: 99, affinity: 95, respect: 95, resentment: 0 });
  person.heard = { source: 1, story: { kind: 'won', at: 9, id: 2, site: 'tern' } };
  assert.deepEqual(belief(member, 8), prior);
  const update = belief(member, 9, 'tern/cold-harbor')!;
  assert.ok(update.conflict && update.confidence < prior.confidence);
  assert.ok(update.weight <= 0);
  assert.equal(update.wins, 0);
  assert.equal(update.report?.source, 1);
  person.peers[0]!.resentment = 75;
  assert.ok(belief(member, 9)!.confidence > update.confidence);
  assert.equal(belief(member, 81)!.report, undefined);
  assert.equal(belief(member, 8 + 14 * 24), undefined);
  person.heard = { source: 1, story: { kind: 'argued', at: 400, id: 2, site: 'tern' } };
  assert.equal(belief(member, 400), undefined);
});

test('all 500 keep adverse evidence, suspend a bad drill, try it in practice and can rebuild confidence', () => {
  const records = startWatch();
  const different = new Set<number>();
  for (const [index, row] of records.entries()) {
    teach(index, row, rescue, 1);
    const before = decide(index, row, 1)!;
    assert.ok(before.active);
    different.add(before.score);
    assert.ok(validDrill(before.alternative) && before.alternative.act !== before.drill.act);
    assert.ok(before.clear > before.pinned);
    reflect(index, row, 2, { drill: rescue, won: true, left: true });
    reflect(index, row, 3, { drill: rescue, won: false });
    const after = decide(index, row, 3)!;
    assert.ok(!after.active && after.confidence < before.confidence);
    assert.equal(after.losses, 2);
    assert.equal(brief(index, row, 3), undefined);
    assert.equal(Array.from({ length: 8 }, (_unused, i) => practice(index, row, i + 3)).filter(Boolean).length, 1);
    teach(index, row, rescue, 4);
    assert.equal(decide(index, row, 4)!.losses, 2);
    for (let hour = 5; hour <= 10; hour++) reflect(index, row, hour, { drill: rescue, won: true, simulated: true });
    const better = decide(index, row, 11)!;
    assert.equal(better.practiceWins, 5);
    assert.equal(better.wins, 0);
    assert.ok(better.active && better.confidence > after.confidence);
    const clone = structuredClone(row);
    reflect(index, clone, 11, { drill: rescue, won: false, injury: true });
    assert.ok(decide(index, clone, 11)!.confidence < better.confidence);
  }
  assert.ok(different.size >= 8);
});

test('four schools can reach all 500 through distinct chains of successful teaching without crossing circles', () => {
  const fleet = startWatch();
  const sides = [...new Set(fleet.map((_unused, i) => identity(i).pledge))];
  const participants = new Set<number>();
  const traced = new Set<number>();
  for (const [side, pledge] of sides.entries()) {
    const drill = lessonsBySide[side]!;
    const circle = fleet.flatMap((_unused, i) => (identity(i).pledge === pledge ? [i] : []));
    const veteran = circle[0]!;
    teach(veteran, fleet[veteran]!, drill, 1);
    for (const [slot, student] of circle.entries()) {
      // The instructor can demonstrate in front of two students on one flight.
      const hour = Math.floor(slot / 2) + 2;
      const learner = fleet[student]!;
      if (slot > 0) {
        const teacher = circle[Math.floor((slot - 1) / 4)]!;
        assert.equal(learner.school, undefined);
        joint(fleet, teacher, student, hour);
        assert.equal(decide(student, learner, hour)?.source, teacher);
      }
      const view = decide(student, learner, hour)!;
      assert.equal(view.origin, veteran);
      assert.deepEqual(view.drill, drill);
      assert.ok(view.depth <= 4);
      traced.add(view.depth);
      participants.add(student);
      reflect(student, learner, hour, { drill, won: true, simulated: true });
    }
  }
  assert.equal(participants.size, POPULATION);
  assert.deepEqual([...traced], [0, 1, 2, 3, 4]);
});

test('the archive bounds and validates instruction shape, lineage and evidence without recording user text', () => {
  const fleet = startWatch();
  const row = fleet[8]!;
  const injected = { ...rescue, player: 'Never Save This' };
  teach(8, row, injected, 1);
  teach(8, row, { ...rescue, when: 'pinned' }, 1);
  teach(8, row, rescue, -1);
  assert.equal(row.school, undefined);
  row.school = [
    [99, [8], 1, []],
    [0, [16, 16], 1, []],
    [0, [], 1, [], [1500, 2]],
  ] as School;
  assert.equal(decide(8, row, 2), undefined);
  const now = 500000;
  for (const [index, member] of fleet.entries()) {
    for (const [n, drill] of lessonsBySide.entries()) {
      teach(index, member, drill, now + n);
      for (let i = 0; i < 7; i++) reflect(index, member, now + n + i, { drill, won: i % 2 === 0, simulated: true });
    }
    assert.equal(member.school!.length, 4);
    const data = JSON.stringify(member.school);
    assert.ok(Buffer.byteLength(data) < 500);
    const copy = structuredClone(member);
    copy.school = JSON.parse(data) as School;
    assert.deepEqual(lessons(index, copy, now + 20), lessons(index, member, now + 20));
    assert.ok(!data.includes('Never Save This'));
  }
  const retained = JSON.stringify(row.school);
  reflect(8, row, now + 15, { drill: { ...rescue, by: 'medic' }, won: true });
  assert.equal(JSON.stringify(row.school), retained);
});

test('a correction takes effect this watch even when the earlier advice scored higher', () => {
  const fleet = startWatch();
  const row = fleet[0]!;
  teach(0, row, rescue, 7);
  const other: Drill = { ...hold, when: 'down' };
  teach(0, row, other, 7);
  assert.deepEqual(brief(0, row, 7), other);
  assert.deepEqual(pilot(0, row, 7 * HOUR).mind!.field!.drill, other);
  teach(0, row, rescue, 7);
  assert.deepEqual(brief(0, row, 7), rescue);
  assert.equal(row.school!.length, 2);
  reflect(0, row, 8, { drill: rescue, won: false, left: true });
  teach(0, row, rescue, 8);
  assert.equal(lessons(0, row, 8).find((plan) => plan.drill.act === 'rescue')!.losses, 1);
  assert.deepEqual(brief(0, row, 8), other);
});

test('a teacher remembers whom they taught but never reads that pilot’s subsequent record', () => {
  const fleet = startWatch();
  const mentor = fleet[0]!;
  teach(0, mentor, fire, 1);
  teach(0, mentor, rescue, 2);
  joint(fleet, 0, 1, 3);
  assert.deepEqual(students(0, mentor, 2), []);
  assert.deepEqual(students(0, mentor, 3), [{ student: 1, drill: rescue, at: 3 }]);
  study(fleet, 0, 1, 3);
  assert.equal(fleet[1]!.school!.length, 1);
  reflect(1, fleet[1]!, 4, { drill: rescue, won: false, injury: true });
  study(fleet, 0, 1, 4);
  assert.equal(fleet[1]!.school!.length, 2);
  assert.deepEqual(students(0, mentor, 4), [
    { student: 1, drill: fire, at: 4 },
    { student: 1, drill: rescue, at: 3 },
  ]);
  assert.equal(decide(0, mentor, 4, 'down')!.report, undefined);
  const full = fleet[3]!;
  for (const when of ['pinned', 'down', 'extract', 'separated'] as const) teach(3, full, { ...hold, when }, 1);
  joint(fleet, 0, 3, 5);
  assert.equal(
    students(0, mentor, 5).some((event) => event.student === 3),
    false,
  );
  const copy = structuredClone(mentor);
  copy.school = JSON.parse(JSON.stringify(mentor.school)) as School;
  assert.deepEqual(students(0, copy, 5), students(0, mentor, 5));
});

test('rehearsing the same choice under a different threat can change the preferred move without a new lesson', () => {
  const records = startWatch();
  const options: Drill[] = [hold, { ...hold, act: 'push' }, fire, gather];
  for (const [index, row] of records.entries()) {
    for (const option of options) teach(index, row, option, 0);
  }
  let different = 0;
  for (const [index, row] of records.entries()) {
    const safer = decide(index, row, 100)!;
    const burdened = structuredClone(row);
    burdened.losses = 2;
    burdened.temper!.fatigue = 85;
    burdened.temper!.field = { fear: 70, practice: 10, care: 25, hour: 100, confidence: 30, bonds: [], past: [] };
    const frailer = decide(index, burdened, 100)!;
    if (safer.drill.act !== frailer.drill.act) different++;
    assert.deepEqual(row.school, burdened.school);
  }
  assert.ok(different > 0);
});

test('a specific radio transfer can teach exactly its stated rule and cannot create a reciprocal lesson', () => {
  const fleet = startWatch();
  const sender = fleet[0]!;
  const target = fleet[1]!;
  joint(fleet, 0, 1, 1);
  teach(0, sender, rescue, 2);
  teach(0, sender, gather, 3);
  teach(1, target, fire, 4);
  teachPeer(fleet, 0, 1, 5, hold);
  assert.equal(target.school!.length, 1);
  teachPeer(fleet, 0, 1, 5, rescue);
  teachPeer(fleet, 0, 1, 5, rescue);
  assert.equal(sender.school!.length, 2);
  assert.equal(target.school!.length, 2);
  assert.equal(decide(0, sender, 6, 'pinned'), undefined);
  assert.equal(decide(1, target, 6, 'separated'), undefined);
  assert.deepEqual(decide(1, target, 6, 'down')!.drill, rescue);
  assert.deepEqual(students(0, sender, 6), [{ student: 1, drill: rescue, at: 5 }]);
});

test('the same flight witnessed twice is not independent evidence', () => {
  const fleet = startWatch();
  joint(fleet, 0, 1, 1);
  for (const id of [0, 1]) {
    teach(id, fleet[id]!, rescue, 2);
    reflect(id, fleet[id]!, 3, { drill: rescue, won: true });
  }
  const first = decide(0, fleet[0]!, 3)!;
  study(fleet, 0, 1, 3);
  const after = decide(0, fleet[0]!, 3)!;
  assert.equal(after.confidence, first.confidence);
  assert.equal(after.report?.source, 1);
  assert.equal(after.wins, 1);
});

test('a distant success cannot be relayed as a fresh demonstration', () => {
  const fleet = startWatch();
  teach(0, fleet[0]!, gather, 1);
  joint(fleet, 0, 1, 1);
  reflect(1, fleet[1]!, 2, { drill: gather, won: true });
  joint(fleet, 1, 2, 74);
  assert.equal(fleet[2]!.school, undefined);
  reflect(1, fleet[1]!, 75, { drill: gather, won: true });
  study(fleet, 1, 2, 76);
  assert.equal(decide(2, fleet[2]!, 76)?.source, 1);
});
