import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validTactics } from '../../shared/commanders.ts';
import { conditionMask, encodePlan, validPlan, matchesPlan, steps } from '../../shared/commandPlan.ts';
import { acceptSample, observations, sampleScore } from '../../shared/commandSample.ts';
import { share, manifest, discovery, discoveries, choose, propose, observe } from './commandDiscovery.ts';
import { exchangeHabits, habits, noteHabit } from './commandHabits.ts';
import { learnReturn } from './commandRehearsal.ts';
import { orders } from './commandOrders.ts';
import { pilot, startWatch, type RecordOfService } from './commandPopulation.ts';
import { study, teach } from './commandLearning.ts';
import { HOUR } from './limits.ts';

const epoch = 504000;
const first = encodePlan(63, 19, 2, 3);
function practice(id: number, record: RecordOfService, plan = first, context = 19, atHour = epoch) {
  observe(id, record, context, plan, 70, atHour, 'practice');
  observe(id, record, context, plan, 75, atHour, 'practice');
}
function trust(group: RecordOfService[], one: number, two: number, trust = 65) {
  for (const [member, peer] of [
    [one, two],
    [two, one],
  ] as const)
    group[member]!.temper!.peers.push({ id: peer, trust, resentment: 0, respect: 70, affinity: 60, at: epoch });
}

test('every valid gate and action pair round-trips, reserved bits and empty conditions fail closed', () => {
  let count = 0;
  for (let code = 0; code < 1 << 18; code++)
    if (validPlan(code)) {
      const state = (code >> 6) & 63;
      assert.equal(encodePlan(code & 63, state, ...steps(code)), code);
      assert.ok(matchesPlan(code, state));
      assert.ok(!matchesPlan(code, state ^ (code & 63)));
      count++;
    }
  assert.equal(count, (3 ** 6 - 1) * 25);
  for (const raw of [-1, 0, 0x40000, first + 0.5, '12', null, Infinity]) assert.equal(validPlan(raw), false);
  assert.throws(() => encodePlan(2, 1, 2, 3));
});

test('all 500 explore both phases, remember across saves, and validate at most three distinct issued gates', () => {
  const crew = startWatch();
  for (const [id, record] of crew.entries()) {
    const explored = new Set<number>();
    for (let n = 0; n < 67; n++) {
      const plan = propose(id, record, 19, epoch);
      explored.add(plan);
      observe(id, record, 19, plan, -40, epoch, 'practice');
    }
    assert.equal(explored.size, 25);
    assert.equal(choose(id, record, 19, epoch), undefined);
    assert.ok(discoveries(id, record, epoch).length <= 10);
    practice(id, record);
    practice(id, record, encodePlan(63, 16, 5, 2), 16);
    practice(id, record, encodePlan(63, 51, 4, 1), 51);
    practice(id, record, encodePlan(63, 17, 1, 2), 17);
    const saved = JSON.parse(JSON.stringify(record)) as RecordOfService;
    const issued = manifest(id, saved, epoch);
    assert.equal(issued.length, 3);
    const order = orders(pilot(id, saved, epoch * HOUR))!;
    assert.ok(validTactics(order));
    assert.deepEqual([order.plan, order.backup, order.reserve], issued);
    assert.ok(!validTactics({ ...order, backup: order.plan }));
    assert.ok(!validTactics({ ...order, backup: undefined }));
    assert.ok(!validTactics({ ...order, priority: 8 }));
    assert.deepEqual(manifest(id, saved, epoch + 900), []);
  }
});

test('a nearby example can remove an irrelevant condition and fresh failure invalidates the generalization', () => {
  const row = startWatch()[0]!;
  practice(0, row);
  assert.equal(choose(0, row, 51, epoch), undefined);
  observe(0, row, 51, encodePlan(63, 51, 2, 3), 75, epoch + 1, 'practice');
  const both = choose(0, row, 51, epoch + 1)!;
  assert.equal(conditionMask(both), 31);
  assert.equal(choose(0, row, 19, epoch + 1), both);
  assert.equal(choose(0, row, 18, epoch + 1), undefined);
  observe(0, row, 51, both, -80, epoch + 2, 'field');
  assert.equal(choose(0, row, 51, epoch + 2), undefined);
  assert.equal(discovery(0, row, epoch + 2)?.reason, 'serious');
});

test('a witness can suggest a test, only first-hand trials allow promotion and a direct drill still takes priority', () => {
  const row = startWatch()[0]!;
  const human = 19 | (2 << 6) | (3 << 9) | (1 << 17) | (2 << 21) | (7 << 25) | (1 << 28);
  const witnessed = acceptSample(human, 0, 1, undefined)!;
  assert.equal(witnessed.sample & (15 << 17), 0);
  assert.equal(witnessed.plan, first);
  assert.equal(acceptSample(human, 1, 1, first), undefined);
  assert.equal(acceptSample(human, 2, 1, first), undefined);
  assert.equal(acceptSample(human | 4096, 0, 0, first), undefined);
  assert.equal(acceptSample(human | (1 << 30), 0, 1, undefined), undefined);
  assert.equal(acceptSample(4096 | 19 | (2 << 6) | (3 << 9), 0, 0, encodePlan(16, 16, 5, 3), first), undefined);
  const active = acceptSample(4096 | 19 | (2 << 6) | (3 << 9), 0, 0, encodePlan(8, 8, 3, 5), first)!;
  assert.ok(observations([active, witnessed]));
  assert.equal(observations([active, active]), undefined);
  assert.equal(observations([{ ...active, plan: 0 }]), undefined);
  assert.equal(observations([{ ...active, text: 'extra' }]), undefined);
  assert.ok(sampleScore(witnessed.sample) > 0);
  learnReturn(0, row, epoch, [witnessed]);
  learnReturn(0, row, epoch + 1, [witnessed]);
  assert.equal(discovery(0, row, epoch + 1)?.observed, 2);
  assert.equal(choose(0, row, 19, epoch + 1), undefined);
  assert.deepEqual(habits(row, epoch + 1), { frame: 2, utility: 1, priority: 7 });
  practice(0, row, first, 19, epoch + 1);
  learnReturn(0, row, epoch + 2, [active]);
  assert.equal(discovery(0, row, epoch + 2)?.field, 1);
  assert.equal(orders(pilot(0, row, (epoch + 2) * HOUR))?.plan, first);
  teach(0, row, { when: 'separated', act: 'regroup', by: 'any', then: 'none' }, epoch + 2);
  const explicit = orders(pilot(0, row, (epoch + 2) * HOUR))!;
  assert.equal(explicit.plan, undefined);
  assert.equal(explicit.priority, 7);
  assert.equal(explicit.drill?.act, 'regroup');
});

test('one trusted handoff permits a trial, forwarding requires success and cannot loop to an ancestor', () => {
  const group = startWatch();
  practice(0, group[0]!);
  assert.equal(share(0, group[0]!, 1, group[1]!, epoch), false);
  for (let i = 0; i < 5; i++) trust(group, i, i + 1);
  for (let i = 0; i < 4; i++) {
    const student = group[i + 1]!;
    study(group, i, i + 1, epoch + i);
    assert.equal(discovery(i + 1, student, epoch + i)?.reason, 'provisional');
    assert.equal(discovery(i + 1, student, epoch + i)?.depth, i + 1);
    assert.equal(discovery(i + 1, student, epoch + i)?.teacher, i);
    assert.equal(share(i + 1, student, i + 2, group[i + 2]!, epoch + i), false);
    practice(i + 1, student, first, 19, epoch + i + 1);
  }
  assert.equal(share(4, group[4]!, 5, group[5]!, epoch + 5), false);
  trust(group, 2, 0);
  delete group[0]!.research;
  assert.equal(share(2, group[2]!, 0, group[0]!, epoch + 5), false);
});

test('repeated gear outcomes can guide trusted peers, with no cascading unverified preference', () => {
  const group = startWatch(),
    [leader, student, other] = group;
  trust(group, 0, 1);
  trust(group, 1, 2);
  for (let i = 0; i < 3; i++) noteHabit(leader!, epoch + i, 2, 1, 6, 65, 'field');
  exchangeHabits(0, leader!, 1, student!, epoch + 3);
  assert.deepEqual(habits(student!, epoch + 3), { frame: 2, utility: 1, priority: 6, from: 0 });
  exchangeHabits(1, student!, 2, other!, epoch + 4);
  assert.deepEqual(habits(other!, epoch + 4), {});
  assert.deepEqual(habits(student!, epoch + 90), {});
  noteHabit(student!, epoch + 4, 2, 1, 6, -100, 'field');
  assert.deepEqual(habits(student!, epoch + 4), {});
  assert.deepEqual(habits(leader!, epoch + 200), {});
});

test('future observations, stale reports, forged trail and malformed archives carry no authority', () => {
  const row = startWatch()[0]!;
  practice(0, row);
  const before = JSON.stringify(row);
  observe(0, row, 19, first, 100, epoch - 2, 'field');
  observe(0, row, 10, first, 100, epoch, 'field');
  assert.equal(JSON.stringify(row), before);
  assert.equal(discovery(0, row, epoch - 1), undefined);
  row.research!.pages[0]![3] = [0];
  assert.equal(discovery(0, row, epoch), undefined);
  row.research = JSON.parse('{"pages":"broken","n":1}') as RecordOfService['research'] & {};
  assert.doesNotThrow(() => practice(0, row));
  assert.equal(discovery(0, row, epoch)?.wins, 2);
});
