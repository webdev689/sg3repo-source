import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodePlan } from '../../shared/commandPlan.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { begin } from '../../shared/war/war.ts';
import { observe, share } from './commandDiscovery.ts';
import { fieldReport, fieldRun } from './commandExperience.ts';
import { groupOf, unionOf } from './commandNames.ts';
import { advance, population, startWatch } from './commandPopulation.ts';
import { witnessed } from './commandPeers.ts';
import { archiveExercise, linkUnions, rememberUnions, sameUnion, society, unionWeight } from './commandSociety.ts';
import { sqliteForTests } from './sqliteForTests.ts';
import { snapshot } from './unionStore.ts';

const region = 'tern/cold-harbor';

test('the watch keeps a single journal per roster, reconnecting a cold snapshot without cross-talk', () => {
  const records = advance(startWatch(), 12, begin(12).fronts, new Set());
  const books = records.flatMap((record) => record.society ?? []);
  assert.equal(books.length, new Set(records.map((_unused, id) => groupOf(id))).size);
  const saved = JSON.stringify(records);
  const fresh = JSON.parse(saved) as typeof records;
  linkUnions(fresh, groupOf);
  for (const [id, row] of fresh.entries()) {
    assert.ok(society(row, 12));
    assert.deepEqual(society(row, 12), society(records[id]!, 12));
  }
  assert.equal(JSON.stringify(fresh), saved);
  rememberUnions(fresh, 12, groupOf);
  assert.equal(JSON.stringify(fresh), saved);
});

test('a delayed field report and a patrol leave different memories and opinions without false personal credit', () => {
  const rows = startWatch();
  fieldReport(
    0,
    rows[0]!,
    48,
    false,
    { status: 'left', level: 3, aid: false, rescued: false, lastStand: false, region, order: 'Defense' },
    51,
  );
  rows[4]!.front = region;
  rows[4]!.order = 'Defense';
  fieldRun(4, rows[4]!, 51, 3, true, 1, false, false);
  rows[1]!.temper!.nerve = 80;
  rows[2]!.temper!.nerve = 25;
  rememberUnions(rows, 51, groupOf);
  assert.match(society(rows[1]!, 51)!.history, /field report.*missed extraction/);
  assert.match(society(rows[5]!, 51)!.history, /patrol log.*tough fight/);
  assert.equal(society(rows[8]!, 51)!.history, '');
  assert.equal(rows[1]!.temper!.field, undefined);
  assert.equal(rows[0]!.society!.memories[0]![0], 48);
  assert.ok(unionWeight(rows[1]!, 51, region) > 0);
  assert.ok(unionWeight(rows[2]!, 51, region) < 0);
  assert.equal(unionWeight(rows[1]!, 51, 'wrong/place'), 0);
  assert.equal(unionWeight(rows[1]!, 2000, region), 0);
  rememberUnions(rows, 52, groupOf);
  assert.equal(rows[0]!.society!.memories.length, 1);
  rememberUnions(rows, 8000, groupOf);
  assert.equal(society(rows[1]!, 8000)!.history, '');
});

test('beliefs follow concrete acts, shared events count once and a restored roster can change its mind', () => {
  const rows = startWatch();
  witnessed(rows, 0, 1, 2, 'supplied');
  witnessed(rows, 4, 5, 2, 'settled');
  rememberUnions(rows, 2, groupOf);
  assert.equal(society(rows[0]!, 2)!.focus, 'supply');
  assert.equal(society(rows[4]!, 2)!.focus, 'peace');
  assert.equal(society(rows[1]!, 2)!.reputation, 51);
  assert.notEqual(society(rows[0]!, 2)!.expression, society(rows[4]!, 2)!.expression);
  for (let watch = 3; watch < 10; watch++) {
    witnessed(rows, 0, 1, watch, 'trained');
    rememberUnions(rows, watch, groupOf);
  }
  assert.equal(society(rows[1]!, 9)!.focus, 'teaching');
  assert.equal(society(rows[1]!, 9)!.companion, 0);
  const fresh = JSON.parse(JSON.stringify(rows)) as typeof rows;
  rememberUnions(fresh, 10, (id) => groupOf(id === 0 ? 4 : id));
  assert.equal(society(fresh[0]!, 10)!.focus, 'peace');
  assert.equal(society(fresh[1]!, 10)!.focus, 'teaching');
  assert.equal(society(rows[0]!, 9)!.focus, 'teaching');
});

test('a taught maneuver outlasts the instructor as a rehearsal only, with personal failures and grudges respected', () => {
  const rows = startWatch();
  const scene = 19;
  const plan = encodePlan(63, scene, 2, 3);
  for (const id of [0, 1])
    rows[id]!.temper!.peers.push({ id: id ^ 1, at: 0, trust: 70, respect: 70, resentment: 0, affinity: 65 });
  for (const score of [60, 80]) observe(0, rows[0]!, scene, plan, score, 1, 'practice');
  rememberUnions(rows, 1, groupOf);
  assert.equal(archiveExercise(2, rows[2]!, 2, scene), undefined);
  assert.ok(share(0, rows[0]!, 1, rows[1]!, 2));
  rememberUnions(rows, 2, groupOf);
  delete rows[0]!.research;
  const restored = JSON.parse(JSON.stringify(rows)) as typeof rows;
  linkUnions(restored, groupOf);
  const recruit = restored[2]!;
  assert.equal(archiveExercise(2, recruit, 200, scene), plan);
  assert.equal(archiveExercise(2, recruit, 200, 18), undefined);
  assert.equal(archiveExercise(4, restored[4]!, 200, scene), undefined);
  assert.equal(archiveExercise(2, recruit, 5000, scene), undefined);
  assert.equal(recruit.research, undefined);
  recruit.temper!.peers.push({ id: 0, at: 2, trust: 55, respect: 50, resentment: 32, affinity: 30 });
  assert.equal(archiveExercise(2, recruit, 200, scene), undefined);
  recruit.temper!.peers = [];
  observe(2, recruit, scene, plan, -80, 200, 'field');
  assert.equal(archiveExercise(2, recruit, 201, scene), undefined);
});

test('hundreds of reports cannot crowd a Union journal with repeat visits or private identifiers', () => {
  const rows = startWatch();
  for (let hour = 1; hour <= 48; hour++) {
    for (let id = 0; id < 4; id++) {
      fieldReport(
        id,
        rows[id]!,
        hour,
        true,
        {
          status: 'standing',
          aid: true,
          rescued: false,
          lastStand: false,
          region: REGIONS[(hour + id) % REGIONS.length]!,
          order: 'Operation',
        },
        hour,
        { serial: 0, call: 'PrivateCaller', injury: false, dead: false },
      );
    }
    rememberUnions(rows, hour, groupOf);
  }
  const saved = JSON.stringify(rows.map((row) => row.society));
  assert.doesNotMatch(saved, /PrivateCaller/);
  assert.ok(saved.length < 10000);
  const book = rows[0]!.society!;
  assert.equal(book.memories.length, 3);
  assert.equal(new Set(book.memories.map((entry) => entry[1])).size, 3);
  const fresh = JSON.parse(JSON.stringify(rows)) as typeof rows;
  linkUnions(fresh, groupOf);
  assert.deepEqual(society(rows[1]!, 48), society(fresh[1]!, 48));
});

test("the real register decides who shares a Union's memories, and a commander in no Union has none", async () => {
  const database = sqliteForTests();
  const start = Date.UTC(2027, 0, 4);
  const HOUR = 3600000;
  await population(database, start, true);
  let records = await population(database, start + HOUR, true);
  records = await population(database, start + 25 * HOUR);
  const { state } = await snapshot(database, start + 25 * HOUR);
  const tags = records.map((_record, id) => state.members['p' + id]!.tag);
  assert.deepEqual(
    records.map((record) => record.union),
    tags,
  );
  assert.ok(tags.some(Boolean) && tags.some((tag) => !tag));
  const books = records.flatMap((record) => record.society?.key ?? []);
  assert.deepEqual(books.sort(), [...new Set(tags)].filter(Boolean).sort());
  const cold = JSON.parse(JSON.stringify(records)) as typeof records;
  linkUnions(cold, unionOf(cold));
  const hour = Math.floor(start / HOUR) + 25;
  for (const fleet of [records, cold])
    for (const [id, record] of fleet.entries()) {
      assert.equal(!!society(record, hour), !!tags[id]);
      const mate = tags.findIndex((tag, other) => other !== id && tag === tags[id]);
      if (mate >= 0) assert.equal(sameUnion(record, fleet[mate]!), !!tags[id]);
    }
});
