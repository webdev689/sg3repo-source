import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minute, now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import type { Roster } from '../../shared/crew/recruitRoster.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import type { Paid } from '../rooms/missionPay.ts';
import { accounts } from './accountsForTests.ts';
import { crewOf } from './crews.ts';
import { type Earnings, pay } from './earnings.ts';
import { deleteSave, keepSave, loadSave } from './saves.ts';

const game = savedGame(0);
const file = {
  ...{ alias: 'Mariner', pledge: 'Jovian', intro: { seed: 9 } },
  haul: { bank: { credits: 426, alloy: 6, medkit: [1, 0, 0, 0, 0] }, field: { credits: 1 } },
};
interface Row {
  readonly body: string;
}
/** What a mission paid, as a room from before it said whose intro or when says it. */
const mission = (id: string, more: Partial<Paid> = {}) => ({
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

test('what a mission paid is no other commander’s, though they have the slot and the callsign now', async () => {
  const { pays, read, crew, save, database, id } = await world();
  assert.equal(await pays(mission('m1', { seed: 9 })), true);
  await deleteSave(database, id, game);
  for (const next of [
    { ...file, intro: { seed: 99 } },
    { alias: 'Mariner', save: 'cell' },
  ]) {
    await save(next);
    assert.equal(await pays(mission('m2', { seed: 9 })), false);
    assert.deepEqual((await read()).haul, 'haul' in next ? file.haul : undefined);
  }
  assert.equal(await pays(mission('m2', { seed: null })), true, 'one with no intro is still who they were');
  await save({ ...file, intro: { seed: '9' } });
  assert.equal(await pays(mission('m2b', { seed: null })), true, 'nor is a seed that is no number one');
  await save({ ...file, intro: { seed: 99 } });
  assert.equal(await pays(mission('m3', { seed: null })), false);
  assert.equal(await pays(mission('m3')), true, 'a room from before says no seed');
  assert.equal((await crew()).shards, 60);
});

/** When a mission was flown, in minutes from `now`. */
const flownFor = (began: number, until: number) => ({ began: now + began * minute, until: now + until * minute });

test('missions flown at once pay the most any of them does, however many there are', async () => {
  const { pays, crew, database, id } = await world();
  const { credits: before } = await crew();
  const armed = (each: string, more: Partial<Paid>) => {
    const flown = mission(each, more);
    return { ...flown, sortie: { ...flown.sortie, credits: flown.credits, weapon: 4 } };
  };
  const paid = async () => {
    const row = await database.prepare('SELECT body FROM earnings WHERE account_id = ?1').bind(id).first<Row>();
    const { credits, alloy, shards, sorties } = JSON.parse(row!.body) as Earnings;
    return { sums: [credits, alloy, shards], last: sorties.at(-1)! };
  };
  assert.equal(await pays(armed('m0', flownFor(0, 10))), true);
  assert.deepEqual([(await paid()).sums, (await paid()).last.weapon], [[100, 10, 20], 4]);
  assert.equal(await pays(armed('m1', { ...flownFor(4, 16), credits: 140, alloy: 8 })), true);
  const { sums, last } = await paid();
  assert.deepEqual([sums, last.id, last.credits, last.weapon], [[140, 10, 20], 'm1', 40, undefined]);
  for (let each = 2; each < 12; each++) await pays(armed(`m${each}`, flownFor(1, 9)));
  assert.deepEqual((await paid()).sums, [140, 10, 20]);
  assert.equal((await crew()).credits, before + 140);
  assert.equal(await pays(armed('next', flownFor(16, 25))), true);
  assert.deepEqual((await paid()).sums, [240, 20, 40], 'and the one after them is paid in full');
});

test('missions flown one after another are all paid in full, whichever the accounts hear of first', async () => {
  for (const order of [
    [0, 1, 2],
    [2, 1, 0],
  ]) {
    const { pays, read, crew } = await world();
    // The first two rooms' clocks are half a minute apart.
    const all = [flownFor(0, 10.5), flownFor(10, 20), flownFor(20, 30)];
    for (const each of order) await pays(mission(`m${each}`, all[each]));
    assert.deepEqual([(await read()).haul.paid, (await crew()).shards], [[300, 30], 60]);
  }
});

test('a mission nobody came back to costs the next one nothing, and one that does not say when is paid', async () => {
  const waited = mission('solo', { ...flownFor(0, 4), credits: 0, alloy: 0 });
  // It was let go long after its commander went down with their Company.
  const company = mission('company', flownFor(5, 20));
  for (const order of [
    [waited, company],
    [company, waited],
  ]) {
    const { pays, read, crew } = await world();
    for (const each of order) await pays(each);
    assert.deepEqual([(await read()).haul.paid, (await crew()).shards], [[100, 10], 40]);
    await pays(mission('m3'));
    await pays(mission('m4', { began: now + 9 * minute, until: now }));
    assert.deepEqual((await read()).haul.paid, [300, 30]);
  }
});

test('one left open elsewhere, which earned no Credits, takes none from the mission they flew', async () => {
  const { pays, read, crew } = await world();
  await pays(mission('idle', { ...flownFor(0, 30), credits: 0, alloy: 0 }));
  await pays(mission('flown', flownFor(5, 25)));
  assert.deepEqual([(await read()).haul.paid, (await crew()).shards], [[100, 10], 20], 'the Shards once');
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

test('overlapping field reports pay for the carried serial once without copying newly recovered gear', async () => {
  const { pays, crew, database, id } = await world();
  const lead = (await crew()).soldiers[0]!;
  const cargo = [
    {
      id: lead.id,
      equipped: lead.weapon,
      deployed: ['i1'],
      items: [
        { id: 'i1', kind: 'medkit' as const, tier: 0, count: 1, x: 0, y: 0 },
        { id: 'field-extra', kind: 'parts' as const, tier: 0, count: 3, x: 3, y: 0 },
      ],
    },
  ];
  const receipt = (name: string) =>
    mission(name, { ...flownFor(2, 12), sortie: sortie(name, [sent(lead, { gun: lead.weapon })], { cargo }) });
  assert.ok(await pays(receipt('first')));
  assert.ok(await pays(receipt('overlapping')));
  const row = await database.prepare('SELECT body FROM earnings WHERE account_id = ?1').bind(id).first<Row>();
  const { sorties } = JSON.parse(row!.body) as Earnings;
  assert.deepEqual(
    sorties.at(-1)!.cargo?.[0]?.items.map(({ id }) => id),
    ['i1'],
  );
  assert.equal((await crew()).salvage, 3);
});
