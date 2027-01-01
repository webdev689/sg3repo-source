// The Union's record of a mission beside the pay of the mission: whatever is wrong with the record, the pay is kept
// once, and a crewmate's damaged save costs nobody else their credit.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import type { Db } from './database.ts';
import { earningsOf, pay } from './earnings.ts';
import { keepSave } from './saves.ts';

const game = savedGame(0);

async function crewed() {
  const made = accounts();
  made.clock.now = now;
  const database = made.deps.database;
  const visitor = async (alias: string, seed: number) => {
    const token = await made.guest();
    const { id } = (await made.ask('GET', '/v1/me', { token })).body['account'] as { id: string };
    const save = {
      ...{ alias, cleared: true, pledge: 'Jovian', intro: { seed, kills: 3, vessel: 'Bright Star' } },
      haul: { bank: { credits: 100 } },
    };
    await keepSave(database, id, game, JSON.stringify(save), now, true);
    const body = { slot: 0 };
    assert.equal((await made.ask('POST', '/v1/union', { token, body })).status, 200);
    const crew = JSON.parse((await made.ask('POST', '/v1/crew', { token, body })).body['crew'] as string) as Roster;
    return { id, save, lead: crew.soldiers[0]!, witness: { account: id, slot: 0, alias, seed } };
  };
  const lead = await visitor('Harbor', 21),
    mate = await visitor('Devlin', 22);
  const region = 'juniper/sower-fen';
  const paid = JSON.stringify({
    ...{ ...lead.witness, witnesses: [lead.witness, mate.witness], front: region },
    ...{ began: now - 120_000, until: now, credits: 90, alloy: 0, shards: 0 },
    deeds: { kind: 'hold', level: 1, region, won: true, home: true, kills: 0, rescues: 0, stands: 0, jobs: [] },
    sortie: sortie('one-drop', [sent(lead.lead)], { at: now, primary: true, credits: 90 }),
  });
  const credits = async () => {
    const row = await database
      .prepare('SELECT body FROM earnings WHERE account_id = ?1')
      .bind(lead.id)
      .first<{ body: string }>();
    return earningsOf(row?.body ?? null).credits;
  };
  const events = async () =>
    (
      await database
        .prepare("SELECT json_array_length(body, '$.members') AS members FROM union_events WHERE receipt IS NOT NULL")
        .all<{ members: number }>()
    ).results.map(({ members }) => members);
  return { database, lead, mate, paid, credits, events };
}

test('a mission pays once though the Union cannot write its record of it', async () => {
  const { database, lead, paid, credits } = await crewed();
  await database.prepare('DROP TABLE union_receipts').run();
  assert.equal(await pay(database, lead.id, game, paid), true);
  assert.equal(await pay(database, lead.id, game, paid), true);
  assert.equal(await credits(), 90);
});

test("a crewmate's damaged save stops neither the pay nor the others' Union credit", async () => {
  const { database, lead, mate, paid, credits, events } = await crewed();
  // JSON that JavaScript reads and keeps, but nested deeper than SQLite reads.
  const deep = `${JSON.stringify(mate.save).slice(0, -1)},"x":${'['.repeat(2000)}${']'.repeat(2000)}}`;
  await database.prepare('UPDATE saves SET body = ?2 WHERE account_id = ?1').bind(mate.id, deep).run();
  assert.equal(await pay(database, lead.id, game, paid), true);
  assert.equal(await credits(), 90);
  assert.deepEqual(await events(), [1]);
});

test('an outage that passes costs the crew no Union credit', async () => {
  const { database, lead, paid, credits, events } = await crewed();
  let failures = 1;
  const flaky: Db = {
    prepare: (sql) => database.prepare(sql),
    batch: (asked) => (failures-- > 0 ? Promise.reject(new Error('D1 is away')) : database.batch(asked)),
  };
  assert.equal(await pay(flaky, lead.id, game, paid), true);
  assert.equal(await credits(), 90);
  assert.deepEqual(await events(), [2]);
});

test('a commander who came with a later intake earns their Union the credit too', async () => {
  const { database, lead, paid, events } = await crewed();
  const body = JSON.stringify({ ...JSON.parse(paid), relief: ['p1204', 'p1500'] });
  assert.equal(await pay(database, lead.id, game, body), true);
  assert.deepEqual(await events(), [3]);
});
