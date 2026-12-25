import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missionRoom, savedGame, soloRoom, vesselRoom } from '../../shared/rooms/roomNames.ts';
import { sent, sortie } from '../../shared/crew/crewForTests.ts';
import { accounts } from './accountsForTests.ts';
import { pay } from './earnings.ts';
import { keepSave, loadSave } from './saves.ts';
import { UNPAINTED, aboard, commanderOf } from './vessels.ts';

/** Two players in a Company Ada leads, and a third in none. */
async function company() {
  const made = accounts();
  const { deps, clock } = made;
  const [tokens, ids] = [{} as Record<string, string>, {} as Record<string, string>];
  for (const [index, name] of ['Ada', 'Ben', 'Cal'].entries()) {
    const token = (tokens[name] = await made.named(name, `198.51.100.${index}`));
    ids[name] = ((await made.ask('GET', '/v1/me', { token })).body as { account: { id: string } }).account.id;
  }
  const ask = (name: string, asked: string, whom: string) =>
    made.ask('POST', '/v1/social/ask', { body: { ask: asked, name: whom }, token: tokens[name]! });
  await ask('Ada', 'invite', 'Ben');
  await ask('Ben', 'accept', 'Ada');
  const { id } = (await deps.database.prepare('SELECT id FROM companies').first<{ id: string }>())!;
  const ticket = async (name: string, room = 'vessel') => {
    const { status, body } = await made.ask('POST', '/v1/ticket', { body: { room }, token: tokens[name]! });
    return [status, body['room'] ?? body['error']];
  };
  const keep = async (name: string, slot: number, file: object) => {
    clock.now += 1000;
    assert.ok(await keepSave(deps.database, ids[name]!, savedGame(slot), JSON.stringify(file), clock.now));
  };
  /** The commander is played again: their file is loaded and, until something happens to them, not kept. */
  const play = async (name: string, slot: number) => {
    clock.now += 1000;
    await loadSave(deps.database, ids[name]!, savedGame(slot), clock.now);
  };
  /** The vessel's room says these are aboard, each with the commander in a slot. */
  const says = async (...there: [name: string, slot: number][]) => {
    const people = there.map(([name, slot]) => ({ account: ids[name]!, network: name, slot }));
    const { gone, vessel, leader } = await aboard(deps.database, id, people);
    const named = Object.keys(ids).find((name) => ids[name] === leader);
    return { gone: Object.keys(ids).filter((name) => gone.includes(ids[name]!)), vessel, leader: named };
  };
  return { ask, id, ids, deps, ticket, keep, play, says, database: deps.database };
}

const file = (vessel: string, livery: number, pledge: string | null = null, cleared = true, more: object = {}) => ({
  cleared,
  pledge,
  intro: { vessel, livery, ...more },
});

test('a Company is given a ticket for its vessel and its mission, a player in none for their own mission', async () => {
  const { ask, id, ids, ticket } = await company();
  for (const name of ['Ada', 'Ben']) assert.deepEqual(await ticket(name), [200, vesselRoom(id)], name);
  assert.deepEqual(await ticket('Ben', 'mission'), [200, missionRoom(id)]);
  assert.deepEqual(await ticket('Cal'), [403, 'You are not in a Company.']);
  assert.deepEqual(await ticket('Cal', 'mission'), [200, soloRoom(ids['Cal']!)]);
  for (const room of [vesselRoom(id), missionRoom(id), soloRoom(ids['Ben']!)])
    assert.equal((await ticket('Ben', room))[0], 400, 'nobody names one');
  await ask('Ben', 'leave', 'Ada');
  assert.equal((await ticket('Ben'))[0], 403);
});

test('a player in no Company leads a mission of their own, which nobody else is on', async () => {
  const { ask, ids, database } = await company();
  const people = ['Cal', 'Ben'].map((name) => ({ account: ids[name]!, network: name, slot: 0 }));
  const own = () => aboard(database, ids['Cal']!, people);
  assert.deepEqual(await own(), { gone: [ids['Ben']], vessel: null, leader: ids['Cal'] });
  await ask('Ada', 'invite', 'Cal');
  await ask('Cal', 'accept', 'Ada');
  assert.deepEqual((await own()).gone, [ids['Ben']], 'one who has joined a Company since finishes what they are on');
});

test('one who is not in the Company, or no longer, is let go from its vessel', async () => {
  const { ask, says } = await company();
  assert.deepEqual((await says(['Ada', 0], ['Ben', 0])).gone, []);
  assert.deepEqual((await says(['Ada', 0], ['Cal', 0])).gone, ['Cal']);
  assert.equal((await says(['Ben', 0])).leader, 'Ada', 'and who leads it is told, there or not');
  await ask('Ada', 'remove', 'Ben');
  assert.ok((await says(['Ada', 0], ['Ben', 0])).gone.includes('Ben'));
});

test('the vessel is that of the commander its leader has aboard, else the one they played last', async () => {
  const { keep, play, says } = await company();
  assert.equal((await says(['Ben', 0])).vessel, null, 'they have none');
  await keep(
    'Ada',
    0,
    file('Night Heron', 3, 'Jovian', true, { modules: 5, interior: 26, ordnance: { panther: 2, meerkatCannon: 1 } }),
  );
  await keep('Ada', 2, file('Grey Tern', 1));
  await keep('Ada', 3, file('Unflown', 1, null, false));
  await keep('Ben', 0, file('Not This One', 2));
  const tern = { name: 'Grey Tern', livery: 1, pledge: null, modules: 0, planet: 'Raum', hangar: 0, interior: 0 };
  assert.deepEqual((await says(['Ben', 0])).vessel, tern);
  const heron = {
    name: 'Night Heron',
    livery: 3,
    pledge: 'Jovian',
    modules: 5,
    planet: 'Raum',
    hangar: 5,
    interior: 26,
  };
  assert.deepEqual((await says(['Ada', 0], ['Ben', 0])).vessel, heron);
  await play('Ada', 0);
  assert.equal((await says(['Ben', 0])).vessel?.name, 'Night Heron', 'played, though not saved since');
});

test('a commander is of the level their missions have paid for, though their file has yet to hold it', async () => {
  const { ids, deps, keep } = await company(),
    { database } = deps;
  const level = async () => (await commanderOf(database, ids['Ada']!))!.level;
  const has = (credits: number, more = {}) =>
    keep('Ada', 0, { ...file('Heron', 3), haul: { bank: { credits }, ...more } });
  await has(20_000);
  const high = await level();
  await has(0);
  assert.equal(await level(), 1);
  const flown = sortie('m1', [sent({ id: 'other-0', call: 'Vale', name: 'Ivo Moss' })]);
  const paid = JSON.stringify({ alias: null, credits: 20_000, alloy: 0, shards: 0, sortie: flown });
  assert.ok(await pay(database, ids['Ada']!, savedGame(0), paid));
  assert.equal(await level(), high);
  await has(20_000, { paid: [20_000, 0] });
  assert.equal(await level(), high, 'and no higher once it does');
});

test('a vessel from before they were named is the unpainted Iron Vow, and a name others should not read is none', async () => {
  const { keep, says } = await company();
  await keep('Ada', 0, { cleared: true, pledge: null });
  const unnamed = {
    name: 'Iron Vow',
    livery: UNPAINTED,
    pledge: null,
    modules: 0,
    planet: 'Raum',
    hangar: 0,
    interior: 0,
  };
  assert.deepEqual((await says(['Ada', 0])).vessel, unnamed);
  for (const name of ['Fuck You', 'Stargrim Staff']) {
    await keep('Ada', 0, file(name, 2));
    assert.equal((await says(['Ada', 0])).vessel?.name, '', name);
  }
});
