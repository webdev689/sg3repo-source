import assert from 'node:assert/strict';
import { test } from 'node:test';
import { now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import type { Paid } from '../rooms/missionPay.ts';
import { accounts } from './accountsForTests.ts';
import { crewOf } from './crews.ts';
import { pay } from './earnings.ts';
import { deleteSave, keepSave, loadSave } from './saves.ts';

const game = savedGame(0);
const file = {
  ...{ alias: 'Mariner', pledge: 'Jovian', intro: { seed: 9 } },
  haul: { bank: { credits: 426, alloy: 6, medkit: [1, 0, 0, 0, 0] }, field: { credits: 1 } },
};
const mission = (id: string, more: Partial<Paid> = {}): Paid => ({
  ...{ alias: 'Mariner', credits: 100, alloy: 10, shards: 20 },
  sortie: sortie(id, [sent({ id: 'other-0', call: 'Vale', name: 'Ivo Moss' })]),
  ...more,
});

async function world() {
  const made = accounts(),
    { database } = made.deps;
  made.clock.now = now;
  const token = await made.guest();
  const { id } = (await made.ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const save = (body: object) => keepSave(database, id, game, JSON.stringify(body), now);
  await save(file);
  const read = async () =>
    JSON.parse((await loadSave(database, id, game, now))!) as {
      haul: { bank: object; paid?: number[]; field: object };
    };
  const crew = async () => JSON.parse((await crewOf(database, id, 0, now)).crew!) as Roster;
  return {
    ...made,
    database,
    token,
    id,
    save,
    read,
    crew,
    pays: (paid: unknown) => pay(database, id, game, JSON.stringify(paid)),
  };
}

test('what a mission paid is in the file and the crew the next time each is read, once', async () => {
  const { pays, read, crew, save } = await world();
  const before = await crew(),
    flown = { ...mission('m1'), sortie: sortie('m1', [sent(before.soldiers[0]!, { kills: 4 })]) };
  assert.equal((await read()).haul.paid, undefined);
  assert.equal(await pays(flown), true);
  assert.equal(await pays(flown), true, 'the room asks again where it heard no answer');
  const paid = await read();
  assert.deepEqual(paid.haul, {
    bank: { ...file.haul.bank, credits: 526, alloy: 16 },
    paid: [100, 10],
    field: file.haul.field,
  });
  const after = await crew();
  assert.deepEqual([after.credits, after.shards, after.reports.length], [before.credits + 100, 20, 1]);
  assert.deepEqual([after.soldiers[0]!.kills, await crew()], [before.soldiers[0]!.kills + 4, after]);
  // The room of their own vessel, which had their file from before, keeps it again over the one just read.
  await save(file);
  assert.deepEqual((await read()).haul.bank, paid.haul.bank);
  // And one that had what was paid, and spent some of the Alloy.
  await save({ ...file, haul: { ...paid.haul, bank: { ...paid.haul.bank, alloy: 4 } } });
  assert.equal(await pays(mission('m2', { credits: 25, alloy: 0, shards: 0 })), true);
  assert.deepEqual((await read()).haul.bank, { ...file.haul.bank, credits: 551, alloy: 4 });
  assert.equal((await crew()).credits, before.credits + 125);
});

test('Shards spent from the crew are not found again', async () => {
  const { pays, crew, database, id } = await world();
  await pays(mission('m1'));
  const had = await crew();
  const spent = JSON.stringify({ ...had, shards: 5 });
  await database.prepare('UPDATE crews SET body = ?2 WHERE account_id = ?1').bind(id, spent).run();
  assert.equal((await crew()).shards, 5);
  await pays(mission('m2', { shards: 10 }));
  assert.equal((await crew()).shards, 15);
});

test('two rooms that pay one commander at once both do, and nobody is paid who is gone or for no mission', async () => {
  const { pays, read, database, id, rows } = await world();
  assert.deepEqual(await Promise.all([pays(mission('m1')), pays(mission('m2'))]), [true, true]);
  assert.deepEqual((await read()).haul.paid, [200, 20]);
  for (const odd of [{}, { credits: 50 }, { ...mission('m3'), sortie: { id: 'm3' } }])
    assert.equal(await pays(odd), false);
  assert.equal(await pays(mission('m4', { credits: -5, alloy: 0.5, shards: 2 ** 40 })), true, 'read as nothing owed');
  assert.deepEqual((await read()).haul.paid, [200, 20]);
  assert.equal(await pays(mission('m4', { alias: 'Quill' })), false, 'who had the slot before is not who has it now');
  await deleteSave(database, id, game);
  assert.equal(await rows('earnings'), 0, 'what they were paid goes with them');
  assert.equal(await pays(mission('m5')), false);
});

test('a pay that others keep getting in before is one the room asks for again', async () => {
  const { pays, read } = await world();
  let owed = Array.from({ length: 9 }, (_none, each) => mission(`m${each}`));
  let turns = 0;
  for (; owed.length; turns++) {
    const how = await Promise.allSettled(owed.map(pays));
    owed = owed.filter((_paid, each) => how[each]!.status === 'rejected');
  }
  assert.ok(turns > 1, 'some were refused for now');
  assert.deepEqual((await read()).haul.paid, [900, 90]);
});

test('a commander from before there was a haul is paid as any other', async () => {
  const { pays, read, save } = await world();
  await save({ alias: 'Mariner', pledge: 'Jovian' });
  await pays(mission('m1'));
  assert.deepEqual((await read()).haul, { bank: { credits: 100, alloy: 10 }, paid: [100, 10] });
});

test('a delayed receipt cannot pay the same manifest again after its full inventory rolls off the queue', async () => {
  const { pays, crew, read } = await world();
  const lead = (await crew()).soldiers[0]!;
  const cargo = [
    {
      id: lead.id,
      equipped: lead.weapon,
      deployed: [],
      items: [{ id: 'field-a', kind: 'parts' as const, tier: 0, count: 3, x: 0, y: 0 }],
    },
  ];
  const first = mission('m0', { sortie: sortie('m0', [sent(lead)], { cargo }) });
  assert.ok(await pays(first));
  assert.equal((await crew()).salvage, 3);
  for (let i = 1; i <= 4; i++) {
    assert.ok(await pays(mission('m' + i)));
    await crew();
  }
  const before = await crew();
  const file = await read();
  assert.ok(await pays(first));
  assert.deepEqual(await read(), file);
  assert.deepEqual(await crew(), before);
});
