import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodePlan } from '../../shared/commandPlan.ts';
import { begin } from '../../shared/war/war.ts';
import { accounts } from './accountsForTests.ts';
import { HOUR } from './limits.ts';
import { prepare } from './commandVessel.ts';
import { mind8 } from './commandCognition.ts';
import { manifest, observe } from './commandDiscovery.ts';
import { study } from './commandLearning.ts';
import { orders } from './commandOrders.ts';
import { advance, pilot, population, startWatch, type RecordOfService } from './commandPopulation.ts';
import { learnReturn, rehearseFlight } from './commandRehearsal.ts';

const hour = 504000;
const scene = 19;
const plan = encodePlan(63, scene, 5, 1);
const book = (id: number, row: RecordOfService, now = hour) => mind8.cognitionView(id, row, now);

test('all 500 retain their old launch until scored trials supply contradictory evidence', () => {
  const group = startWatch();
  assert.equal(group.length, 500);
  for (const [id, row] of group.entries()) {
    observe(id, row, scene, plan, 70, hour, 'practice');
    observe(id, row, scene, plan, 80, hour, 'practice');
    assert.deepEqual(manifest(id, row, hour), [plan]);
    const issue = () => orders(pilot(id, row, hour * HOUR));
    assert.equal(issue()?.plan, plan);
    for (let i = 0; i < 2; i++) mind8.cognitionTrial(id, row, hour, { scene, plan, score: -100, loss: true });
    assert.equal(issue()?.plan, undefined);
    assert.deepEqual(manifest(id, row, hour), []);
    const copy = JSON.parse(JSON.stringify(row)) as RecordOfService;
    assert.deepEqual(book(id, row), book(id, copy));
    assert.deepEqual(manifest(id, copy, hour), []);
  }
});

test('a witnessed move never counts as a personal outcome and a trusted study can transfer a report', () => {
  const group = startWatch();
  const sender = group[0]!,
    recipient = group[1]!;
  const sample = scene | (5 << 6) | (1 << 9) | (1 << 16);
  learnReturn(0, sender, hour, [{ plan, sample }]);
  assert.equal(book(0, sender).beliefs.length, 0);
  learnReturn(0, sender, hour, [{ plan, sample: sample | 4096 }]);
  assert.equal(book(0, sender).beliefs[0]?.trials, 1);
  for (const [row, peer] of [
    [sender, 1],
    [recipient, 0],
  ] as const) {
    row.temper!.peers = [{ id: peer, trust: 70, affinity: 70, respect: 70, resentment: 0, at: hour }];
  }
  recipient.temper!.peers[0]!.resentment = 25;
  study(group, 0, 1, hour);
  assert.equal(recipient.cognition, undefined);
  recipient.temper!.peers[0]!.resentment = 0;
  study(group, 0, 1, hour);
  const learned = book(1, recipient).beliefs[0];
  assert.equal(learned?.source, 0);
  assert.equal(learned?.trials, 0);
  mind8.cognitionTrial(1, recipient, hour + 1, { scene, plan, score: -100 });
  assert.equal(book(1, recipient, hour + 1).beliefs[0]?.corrected, true);
  assert.ok((book(1, recipient, hour + 1).links[0]?.reliability ?? 100) < 50);
  const after = book(1, recipient, hour + 2);
  study(group, 0, 1, hour + 2);
  assert.deepEqual(book(1, recipient, hour + 2), after);
  assert.equal(book(1, recipient, hour + 73).beliefs[0]?.source, undefined);
  assert.equal(book(1, recipient, hour + 73).beliefs[0]?.trials, 1);
});

test('a settled ordinary watch creates bounded cognition and leaves an attached commander alone', () => {
  const { fronts } = begin(hour);
  const fleet = startWatch();
  for (let step = 1; step <= 24; step++) advance(fleet, hour + step, fronts, new Set(['p0']));
  assert.equal(fleet[0]!.cognition, undefined);
  assert.ok(fleet.some((row) => row.cognition));
  for (const [id, row] of fleet.entries()) {
    const view = book(id, row, hour + 24);
    assert.ok(view.beliefs.length <= 5 && view.links.length <= 4);
    assert.ok(JSON.stringify({ cognition: row.cognition }).length < 480);
  }
  assert.ok(
    Buffer.byteLength(JSON.stringify(fleet, (key, value: unknown) => (key === 'hold' ? undefined : value))) < 1850000,
  );
});

test('competing moves get compared before the manifest drops duplicates or fills its three places', () => {
  const alternative = encodePlan(63, scene, 2, 3);
  const other = encodePlan(63, 16, 4, 3);
  const reserve = encodePlan(63, 45, 3, 1);
  for (const [id, row] of startWatch().entries()) {
    for (let pass = 0; pass < 2; pass++) {
      observe(id, row, scene, plan, 90, hour, 'practice');
      observe(id, row, scene, alternative, 50, hour, 'practice');
      observe(id, row, 16, other, 75, hour, 'practice');
      observe(id, row, 45, reserve, 70, hour, 'practice');
    }
    assert.deepEqual(manifest(id, row, hour), [plan, other, reserve]);
    for (let pass = 0; pass < 2; pass++) mind8.cognitionTrial(id, row, hour, { scene, plan: alternative, score: 95 });
    const archived = JSON.stringify([row.cognition, row.research]);
    const tactics = orders(pilot(id, row, hour * HOUR));
    assert.deepEqual([tactics?.plan, tactics?.backup, tactics?.reserve], [alternative, other, reserve]);
    assert.equal(JSON.stringify([row.cognition, row.research]), archived);
    assert.deepEqual(manifest(id, row, hour + 505), []);
  }
});

test('a range question consumes one of exactly three practice turns and can correct its source without a payout', () => {
  const row = startWatch()[0]!;
  const issued = prepare(row, pilot(0, row, hour * HOUR), hour * HOUR)!.issued;
  const before = [row.sorties, row.bank, row.xp, row.hold!.crew.credits];
  const drill = encodePlan(63, 0, 3, 3);
  mind8.cognitionReport(0, row, hour, { source: 1, plan: drill, scene: 0, score: -90 });
  assert.equal(book(0, row).gap?.reason, 'untested report');
  assert.deepEqual(manifest(0, row, hour), []);
  rehearseFlight(0, row, hour, issued, 1, [0, 1], true, { dead: false, injury: false });
  const view = book(0, row);
  assert.equal(view.beliefs.find((entry) => entry.plan === drill)?.corrected, true);
  assert.equal(view.links.find((entry) => entry.id === 1)?.visits, 1);
  assert.equal(
    view.beliefs.reduce((sum, item) => sum + item.trials, 0),
    3,
  );
  assert.equal(row.research?.n, 3);
  assert.deepEqual([row.sorties, row.bank, row.xp, row.hold!.crew.credits], before);
});

test('invalid samples, stale writes, future events and duplicate testimony cannot affect a current choice', () => {
  const row = startWatch()[4]!;
  const raw = scene | (1 << 6) | (2 << 9) | 4096;
  learnReturn(4, row, hour, [{ plan, sample: raw }]);
  assert.equal(row.cognition, undefined);
  assert.equal(row.research, undefined);
  const report = { source: 5, scene, plan, score: 100 };
  assert.equal(mind8.cognitionReport(4, row, hour, report), true);
  assert.equal(mind8.cognitionReport(4, row, hour, report), false);
  assert.equal(mind8.cognitionExchange(4, row, 6, startWatch()[6]!, hour), 0);
  const stored = JSON.stringify(row);
  assert.equal(mind8.cognitionTrial(4, row, hour - 1, { scene, plan, score: 99 }), false);
  assert.deepEqual(book(4, row, hour - 1).beliefs, []);
  assert.equal(JSON.stringify(row), stored);
  row.cognition![3][0]![6] = 4;
  assert.deepEqual(book(4, row).beliefs, []);
  assert.equal(mind8.cognitionTrial(4, row, hour, { scene, plan, score: 42 }), true);
  assert.equal(book(4, row).beliefs[0]?.source, undefined);
});

test('a cold account worker restores the persisted record and does not double count a watch', async () => {
  const { database } = accounts().deps;
  const fresh = () => ({ prepare: database.prepare.bind(database), batch: database.batch.bind(database) });
  const first = await population(database, hour * HOUR);
  const touched = first.flatMap((row, id) => (row.cognition ? [id] : []));
  assert.ok(touched.length);
  const restored = await population(fresh(), hour * HOUR + 35);
  for (const id of touched) {
    assert.deepEqual(restored[id]!.cognition, first[id]!.cognition);
    assert.deepEqual(orders(pilot(id, restored[id]!, hour * HOUR)), orders(pilot(id, first[id]!, hour * HOUR)));
  }
});

test('new advice can replace an expired personal score without erasing the rest of the notebook', () => {
  const row = startWatch()[14]!;
  const other = encodePlan(63, scene, 2, 3);
  mind8.cognitionTrial(14, row, hour, { scene, plan, score: 90 });
  mind8.cognitionReport(14, row, hour + 500, { scene, plan, score: 25, source: 3 });
  mind8.cognitionTrial(14, row, hour + 521, { scene, plan: other, score: 55 });
  mind8.cognitionReport(14, row, hour + 528, { scene, plan, score: 100, source: 3 });
  const after = book(14, row, hour + 529);
  const renewed = after.beliefs.find((move) => move.plan === plan);
  assert.equal(renewed?.trials, 0);
  assert.equal(renewed?.at, undefined);
  assert.equal(renewed?.score, 0);
  assert.equal(renewed?.opinion, 100);
  assert.equal(after.beliefs.find((move) => move.plan === other)?.score, 55);
});

test('a negative half-point average has the same representation on warm and cold workers', () => {
  const row = startWatch()[0]!;
  for (const score of [-1, 0]) mind8.cognitionTrial(0, row, hour, { scene, plan, score });
  assert.equal(book(0, row).beliefs[0]?.score, 0);
  assert.deepEqual(row.cognition, JSON.parse(JSON.stringify(row.cognition)) as RecordOfService['cognition']);
});

test('practice teaches a commander but never moves how they feel, and a tip it proves still earns trust', () => {
  const row = startWatch()[0]!;
  const rest = book(0, row).feelings;
  mind8.cognitionReport(0, row, hour, { source: 1, scene, plan, score: 90 });
  const told = book(0, row);
  for (const score of [95, 80, -100]) mind8.cognitionTrial(0, row, hour, { scene, plan, score, practice: true });
  const after = book(0, row);
  assert.deepEqual(after.feelings, told.feelings);
  assert.equal(after.beliefs[0]?.trials, 3);
  const trust = (view: typeof after) => view.links.find((link) => link.id === 1)!.trust;
  assert.ok(trust(after) > trust(told));
  mind8.cognitionTrial(0, row, hour, { scene, plan, score: -100, loss: true });
  assert.ok(book(0, row).feelings.fear! > rest.fear!);
});

test('the range leaves the feelings a settled flight gave its crew', () => {
  const [flown, duty] = [startWatch()[0]!, startWatch()[0]!];
  const issued = prepare(flown, pilot(0, flown, hour * HOUR), hour * HOUR, 1)!.issued;
  const result = { injury: false, dead: false };
  rehearseFlight(0, flown, hour, issued, 1, [0], false, result);
  mind8.cognitionDuty(0, duty, hour, [0], false, result);
  assert.ok(book(0, flown).beliefs.length > 0);
  assert.deepEqual(book(0, flown).feelings, book(0, duty).feelings);
});
