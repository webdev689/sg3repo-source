import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { sqliteForTests } from './sqliteForTests.ts';
import { COURT, COURT_PLACES } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { NETWORK_PLACES, PLACE_MS, stay, inCity } from './places.ts';

/** Named players, each a friend of none, and the city's copies saying who is in them. */
async function city<Name extends string>(...names: Name[]) {
  const made = accounts();
  const { deps, clock } = made;
  const [tokens, ids] = [{} as Record<Name, string>, {} as Record<Name, string>];
  for (const [index, name] of names.entries()) {
    // Each from a home of their own, as one makes ten players an hour.
    tokens[name] = await made.named(name, `198.51.100.${index}`);
    const { account } = (await made.ask('GET', '/v1/me', { token: tokens[name] })).body as { account: { id: string } };
    ids[name] = account.id;
  }
  const ask = (name: Name, asked: string, whom: Name) =>
    made.ask('POST', '/v1/social/ask', { body: { ask: asked, name: whom }, token: tokens[name] });
  /** Copy `copy` says these are in it, those of `landed` just come. */
  const says = async (copy: number, there: readonly Name[], landed: readonly Name[] = there, network = '') => {
    const people = there.map((name) => ({ account: ids[name], network: network || name, slot: 0 }));
    const gone = await stay(
      deps.database,
      copy,
      people,
      landed.map((name) => ids[name]),
      clock.now,
    );
    return names.filter((name) => gone.includes(ids[name]));
  };
  /** Where a ticket for the city sends `name`. */
  const sent = async (name: Name, beside?: Name) => {
    const { copy, back } = (
      await made.ask('POST', '/v1/ticket', { body: { room: COURT, beside }, token: tokens[name] })
    ).body;
    return copy === undefined ? null : [copy, back];
  };
  const friends = async (one: Name, other: Name) => {
    await ask(one, 'request', other);
    await ask(other, 'request', one);
  };
  const seen = async (name: Name) =>
    ((await made.ask('POST', '/v1/social', { token: tokens[name] })).body as { friends: { city: string | null }[] })
      .friends;
  return { ...made, ask, says, sent, friends, seen };
}

test('a player lands beside the friend they join, else their Company, else their friends, else anywhere', async () => {
  const { ask, says, sent, friends } = await city('Ada', 'Ben', 'Cal', 'Dee', 'Eve');
  await says(1, ['Eve']);
  assert.equal(await sent('Ada'), null, 'no one they know is there');
  assert.equal(await sent('Ada', 'Eve'), null, 'a stranger is joined by no one');
  await friends('Ada', 'Ben');
  await says(2, ['Ben']);
  assert.deepEqual(await sent('Ada'), [2, false]);
  await ask('Cal', 'invite', 'Ada');
  await ask('Ada', 'accept', 'Cal');
  await says(3, ['Cal']);
  assert.deepEqual(await sent('Ada'), [3, false]);
  assert.deepEqual(await sent('Ada', 'Ben'), [2, false]);
  await says(3, []);
  assert.deepEqual(await sent('Ada', 'Cal'), [2, false], 'one who has left is found nowhere');
  assert.deepEqual(await sent('Dee'), null);
});

test('a player whose link dropped goes back to their own copy, until its word of them runs out', async () => {
  const { says, sent, friends, clock } = await city('Ada', 'Ben');
  await friends('Ada', 'Ben');
  await says(1, ['Ben']);
  await says(2, ['Ada']);
  assert.deepEqual(await sent('Ada'), [2, true]);
  assert.deepEqual(await sent('Ada', 'Ben'), [1, false], 'unless they join a friend');
  clock.now += PLACE_MS;
  assert.equal(await sent('Ada'), null);
});

test('an account holds one place: the copy it landed in last keeps it, and the other lets it go', async () => {
  const { says, rows } = await city('Ada', 'Ben');
  assert.deepEqual(await says(1, ['Ada', 'Ben']), []);
  assert.deepEqual(await says(2, ['Ada']), []);
  assert.deepEqual(await says(1, ['Ada', 'Ben'], []), ['Ada']);
  assert.deepEqual(await says(2, ['Ada'], []), []);
  assert.equal(await rows('places'), 2);
});

test('a copy said again writes nothing until it must, and then keeps each of its own for as long again', async () => {
  const { deps, clock, says } = await city('Ada', 'Ben', 'Cal');
  const held = async () => {
    const asked =
      'SELECT username AS name, copy, network, until FROM places JOIN accounts ON id = account_id ORDER BY 1';
    const { results } = await deps.database
      .prepare(asked)
      .all<Record<'name' | 'network', string> & { until: number }>();
    return Object.fromEntries(results.map(({ name, network, until }) => [name, [network, until - clock.now]]));
  };
  const written = async (said: () => Promise<unknown>) => {
    const count = async () =>
      (await deps.database.prepare('SELECT total_changes() AS changes').first<{ changes: number }>())!.changes;
    const before = await count();
    await said();
    return (await count()) - before;
  };
  await says(1, ['Ada', 'Ben'], ['Ada', 'Ben'], 'home');
  assert.equal(await written(() => says(1, ['Ada', 'Ben'], [], 'home')), 0);
  clock.now += 10_000;
  assert.equal(await written(() => says(1, ['Ada', 'Ben', 'Cal'], ['Cal'], 'home')), 1, 'only the one who came');
  clock.now += 50_000;
  assert.equal(await written(() => says(1, ['Ada', 'Ben', 'Cal'], [], 'home')), 3, 'a minute on');
  assert.deepEqual(await held(), { Ada: ['home', PLACE_MS], Ben: ['home', PLACE_MS], Cal: ['home', PLACE_MS] });
  await says(1, ['Ada', 'Ben', 'Cal'], [], 'the train');
  assert.equal((await held())['Ada']?.[0], 'the train', 'one whose network changed');
  clock.now += PLACE_MS;
  await says(1, ['Ada', 'Ben', 'Cal'], [], 'the train');
  assert.deepEqual((await held())['Ben'], ['the train', PLACE_MS], 'one whose word had run out');
});

test('a network holds a whole city’s places across every copy, and those past it are let go', async () => {
  const names = Array.from({ length: NETWORK_PLACES + 2 }, (_none, index) => `Player${index}`);
  const { says } = await city(...names);
  assert.deepEqual(await says(1, names.slice(0, 10), names, 'one home'), []);
  assert.deepEqual(await says(2, names.slice(10), names, 'one home'), names.slice(NETWORK_PLACES));
  assert.deepEqual(await says(1, names.slice(0, 10), [], 'one home'), [], 'never those there first');
});

test('a friend is shown in the city, open to join or full, and nowhere once they leave', async () => {
  const strangers = Array.from({ length: COURT_PLACES - 1 }, (_none, index) => `Stranger${index}`);
  const { says, seen, friends } = await city('Ada', 'Ben', ...strangers);
  await friends('Ada', 'Ben');
  await says(1, ['Ben']);
  assert.equal((await seen('Ada'))[0]?.city, 'open');
  await says(1, ['Ben', ...strangers]);
  assert.equal((await seen('Ada'))[0]?.city, 'full');
  await says(1, []);
  assert.equal((await seen('Ada'))[0]?.city, null);
});

test('an account deleted while its player walks the city is no trouble to the copy’s next word', async () => {
  const { says, rows, deps } = await city('Ada', 'Ben');
  await says(1, ['Ada', 'Ben']);
  await deps.database.prepare("DELETE FROM accounts WHERE username = 'Ada'").run();
  assert.deepEqual(await says(1, ['Ada', 'Ben'], []), []);
  assert.equal(await rows('places'), 1);
});

test('old city rows keep their place across migration but authorize no slot before a room refresh', async () => {
  const database = sqliteForTests('0016_war_writes.sql');
  const account = 'traveller',
    network = 'home',
    now = 1000;
  await database.prepare('INSERT INTO accounts (id,created_at) VALUES (?1,?2)').bind(account, now).run();
  await database
    .prepare('INSERT INTO places (account_id,copy,network,until) VALUES (?1,3,?2,?3)')
    .bind(account, network, now + PLACE_MS)
    .run();
  const sql = readFileSync(new URL('migrations/0017_place_slot.sql', import.meta.url), 'utf8');
  await database.prepare(sql).run();
  const read = () => database.prepare('SELECT account_id, copy, network, until, slot FROM places').first();
  const old = { account_id: account, copy: 3, network, until: now + PLACE_MS, slot: null };
  assert.deepEqual(await read(), old);
  for (const slot of [0, 1, 2, 3]) assert.equal(await inCity(database, account, slot, now), false);
  await stay(database, 3, [{ account, network, slot: 2 }], [], now);
  assert.deepEqual(await read(), { ...old, slot: 2 });
  assert.equal(await inCity(database, account, 2, now), true);
  assert.equal(await inCity(database, account, 0, now), false);
  assert.equal(await inCity(database, account, 2, now + PLACE_MS), false);
  await stay(database, 4, [{ account, network, slot: 3 }], [account], now);
  assert.deepEqual(await stay(database, 3, [{ account, network, slot: 2 }], [], now), [account]);
  assert.equal(await inCity(database, account, 2, now), false);
  assert.equal(await inCity(database, account, 3, now), true);
  await stay(database, 4, [{ account, network, slot: -1 }], [], now);
  assert.equal(await inCity(database, account, 3, now), false);
  assert.equal(await inCity(database, account, 0, now), false);
});
