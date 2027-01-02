import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { ledger } from './commandCampaign.ts';
import { coach, reportFlight } from './commandCircles.ts';
import { challengeFloor, soughtKind } from './commandGoals.ts';
import { learnDeployment, lifeOf, needRest, preferredMission, reviewLife } from './commandLife.ts';
import { connection } from './commandMemory.ts';
import { agePeers, debrief, rivals } from './commandPeers.ts';
import { attendance } from './commandSessions.ts';
import { introduce, startWatch } from './commandPopulation.ts';
import { roll, seedOf } from './commandTemper.ts';
import { HOUR } from './limits.ts';

test('regular crews get to know every wingmate, agree on tomorrow and recognise falling out', () => {
  const rows = startWatch().slice(0, 3);
  const group = [0, 1, 2];
  for (const [id, row] of rows.entries()) {
    const book = ledger(row);
    book.leader = 0;
    book.partners = group.filter((other) => other !== id);
    row.front = REGIONS[0]!;
  }
  const flight = (hour: number) => {
    for (const id of group) debrief(rows, id, id === 0 ? 1 : 0, hour);
    reportFlight(rows, group, hour, true, 2);
  };
  flight(1);
  assert.ok(rows.every((row) => !row.temper!.life?.meet));
  flight(2);
  for (const row of rows) {
    agePeers(row, 3);
    agePeers(row, 4);
    assert.equal(row.temper!.life?.friends, 2);
    assert.deepEqual(row.temper!.life?.meet, [0, 26]);
  }
  flight(26);
  reportFlight(rows, group, 26, true, 2);
  assert.ok(rows.every((row) => row.temper!.life?.joined === 1));
  const student = rows[1]!;
  ledger(student).mentor = 0;
  const soldier = student.crew[0]!;
  const initial = soldier[1];
  for (let step = 0; step < 2; step++) coach(rows, 1, group, 26, soldier);
  assert.equal(soldier[1], initial + 1);
  assert.equal(student.temper!.life?.trained, 1);

  student.losses = 1;
  for (let hour = 27; hour < 30; hour++) debrief(rows, 1, 0, hour);
  assert.ok(rivals(rows, 0, 1));
  agePeers(student, 30);
  agePeers(student, 31);
  assert.equal(student.temper!.life?.conflicts, 1);
  coach(rows, 1, group, 31, soldier);
  assert.equal(soldier[1], initial + 1);
});

test('recruits try unseen missions, learn from real outcomes and can change their minds', () => {
  const rows = startWatch();
  const index = rows.length;
  introduce(rows, 0, 24);
  const row = rows[index]!;
  const life = lifeOf(index, row);
  row.order = 'Defense';
  learnDeployment(row, 24, true, true, false);
  assert.equal(life.modes, undefined);
  for (let hour = 25; hour <= 28; hour++) learnDeployment(row, hour, true, true, false, 'Operation');
  assert.equal(life.favorite, undefined);
  learnDeployment(row, 29, false, false, false, 'Defense');
  assert.equal(life.favorite, 'Operation');
  const plans = Array.from({ length: 60 }, (_unused, key) => preferredMission(row, ['open', 'expedition'], key));
  assert.ok(plans.includes('expedition'));
  assert.ok(!plans.includes('hold'));
  for (let hour = 30; hour < 36; hour++) learnDeployment(row, hour, true, true, false, 'Defense');
  assert.equal(life.favorite, 'Defense');
});

test('a completionist shelves only the stalled objective and resumes with the earned progress intact', () => {
  const row = startWatch()[0]!;
  const life = lifeOf(0, row);
  life.collector = true;
  row.honours = [0, 12, 'operations-hard', 4, 25];
  assert.equal(preferredMission(row, ['hold', 'open'], 3), 'open');
  assert.equal(challengeFloor(row), 3);
  for (let hour = 1; hour < 12; hour++) learnDeployment(row, hour, false, false, false, 'Defense');
  assert.equal(life.pauses, undefined);
  for (let hour = 12; hour < 21; hour++) learnDeployment(row, hour, false, false, false, 'Operation');
  const until = life.pause![2];
  assert.equal(life.pauses, 1);
  assert.equal(soughtKind(row, ['open', 'hold']), undefined);
  assert.equal(challengeFloor(row), 0);
  reviewLife(0, row, until - 1);
  assert.equal(life.resumed, undefined);
  reviewLife(0, row, until);
  reviewLife(0, row, until);
  assert.equal(life.resumed, 1);
  assert.deepEqual(row.honours, [0, 12, 'operations-hard', 4, 25]);
  assert.equal(soughtKind(row, ['hold', 'open']), 'open');
  assert.equal(challengeFloor(row), 3);
});

test('burnout can last weeks and counts the actual return once without cutting into population targets', () => {
  const rows = startWatch();
  const index = rows.findIndex((row, id) => row.sorties >= 80 && roll(seedOf(id) + 101) % 5 === 0);
  const row = rows[index]!;
  row.session = [98, 100, 0, 0];
  const life = lifeOf(index, row);
  life.strain = [100, 100];
  needRest(index, row, 101);
  needRest(index, row, 101);
  const until = life.restUntil!;
  assert.ok(until >= 101 + 14 * 24);
  assert.equal(life.rests, 1);
  const active = attendance(rows, 102, new Set(), []);
  assert.ok(!active.includes(index));
  assert.ok(active.length >= 180 && active.length <= 300);
  const leave = new Set(['p' + index]);
  attendance(rows, until, leave, []);
  attendance(rows, until + 1, leave, []);
  assert.equal(life.returns, 1);
  assert.equal(life.restUntil, undefined);
});

test('only distinct recent deployments on the same account, mission and front can prompt a shared memory', () => {
  const now = 2000 * HOUR;
  const tie = { history: 3, memory: 'Our last flight.', seen: now };
  const history = [now, now - HOUR, now - 2 * HOUR].map((stamp) => ({
    at: stamp,
    region: REGIONS[0],
    order: 'Defense',
  }));
  const veterans = JSON.stringify(history);
  const memories = connection({ ...tie, veterans }, now)!.episodes;
  assert.equal(memories[0], tie.memory);
  assert.match(memories[1]!, /at least three times/);
  assert.equal(connection({ ...tie, veterans, bond: 'blocked' }, now), undefined);
  assert.deepEqual(connection(tie, now)!.episodes, [tie.memory]);
  assert.deepEqual(connection({ ...tie, veterans }, now + 46 * 24 * HOUR)!.episodes, [tie.memory]);
  history[1]!.region = REGIONS[1];
  assert.deepEqual(connection({ ...tie, veterans: JSON.stringify(history) }, now)!.episodes, [tie.memory]);
  history[1] = history[0]!;
  assert.deepEqual(connection({ ...tie, veterans: JSON.stringify(history) }, now)!.episodes, [tie.memory]);
});
