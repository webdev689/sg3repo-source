import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORBIT_PLACES, savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { ORBIT_MS, orbit } from './orbit.ts';
import { keepSave } from './saves.ts';

const file = (alias: string, vessel: string, livery = 0, more: object = {}) => ({
  ...{ alias, cleared: true, planet: 'Raum', pledge: null, intro: { vessel, livery } },
  ...more,
});

/** A sky of players, each made with a commander's file in their first slot. */
function sky() {
  const made = accounts();
  const { database } = made.deps;
  const keep = async (id: string, saved: object, slot = 0) => {
    made.clock.now += 1;
    assert.ok(await keepSave(database, id, savedGame(slot), JSON.stringify(saved), made.clock.now, true));
  };
  /** A player with a username, or a guest, by their token and account. */
  const player = async (name: string | null, saved?: object, from = '198.51.100.1') => {
    const token = await (name === null ? made.guest(from) : made.named(name, from));
    const { id } = ((await made.ask('GET', '/v1/me', { token })).body as { account: { id: string } }).account;
    if (saved) await keep(id, saved);
    return { id, token };
  };
  /** The names of the vessels `id` is told of, by the place each has from theirs. */
  const seen = async (id: string, slot = 0) => {
    const { place, ships } = await orbit(database, id, slot, made.clock.now);
    return Object.fromEntries(ships.map((ship) => [ship.place - place, ship.name]));
  };
  /** Players enough to fill `count` places, made at once in the table. */
  const crowd = async (count: number) => {
    const ids = Array.from({ length: count }, (_none, index) => `crowd-${String(index).padStart(3, '0')}`);
    for (const id of ids) {
      await database.prepare('INSERT INTO accounts (id, created_at) VALUES (?1, 0)').bind(id).run();
      await keep(id, file('Crowd', id));
      await orbit(database, id, 0, made.clock.now);
    }
    return ids;
  };
  return { ...made, database, keep, player, seen, crowd };
}

test('two players round a planet are told of each other, as their files have them', async () => {
  const { ask, player, keep, clock } = sky();
  const ada = await player('Ada', file('Kestrel', 'Night Heron', 3, { pledge: 'Jovian' }));
  const guest = await player(null, file('Vesper', 'Rook', 5), '198.51.100.2');
  const say = (token: string, body: object = { slot: 0 }) => ask('POST', '/v1/orbit', { token, body });
  assert.deepEqual((await say(ada.token)).body, { place: 0, ships: [] });
  const heron = { place: 0, name: 'Night Heron', livery: 3, pledge: 'Jovian', modules: 0 };
  const crew = [{ account: 'Ada', name: 'Kestrel', level: 1 }];
  assert.deepEqual((await say(guest.token)).body, { place: 1, ships: [{ ...heron, crew }] });
  const rook = { place: 1, name: 'Rook', livery: 5, pledge: null, modules: 0 };
  const vesper = [{ account: null, name: 'Vesper', level: 1 }];
  assert.deepEqual((await say(ada.token)).body, { place: 0, ships: [{ ...rook, crew: vesper }] });
  // A module bought and a level earned since show at once, though the vessel is there already.
  const intro = { vessel: 'Rook', livery: 5, modules: 6 };
  await keep(guest.id, file('Vesper', 'Rook', 5, { intro, haul: { bank: { credits: 435 } } }));
  clock.now += 1;
  await say(guest.token);
  assert.deepEqual((await say(ada.token)).body, {
    place: 0,
    ships: [{ ...rook, modules: 6, crew: [{ ...vesper[0], level: 3 }] }],
  });
  assert.equal((await say(ada.token, { slot: 9 })).status, 400);
  assert.equal((await say('not a token')).status, 401);
});

test('only a boolean busy signal on the authenticated orbit entry changes the badge, never the saved level', async () => {
  const { player, ask, database, clock } = sky();
  const ada = await player('Ada', file('Kestrel', 'Night Heron', 0, { haul: { bank: { credits: 435 } } }));
  const ben = await player('Ben', file('Vesper', 'Rook'));
  for (const busy of [true, false, true, 'true', 1, undefined]) {
    const body = { slot: 0, busy, level: 100, account: ben.id };
    assert.equal((await ask('POST', '/v1/orbit', { token: ada.token, body })).status, 200);
    const { ships } = await orbit(database, ben.id, 0, clock.now);
    const seen = ships[0]!.crew[0]!;
    assert.deepEqual([seen.name, seen.level, !!seen.busy], ['Kestrel', 3, busy === true]);
  }
});

test('a late pause from a previous slot cannot overwrite the current commander or their level', async () => {
  const { player, keep, database, clock } = sky();
  const ada = await player('Ada', file('Kestrel', 'Night Heron'));
  const ben = await player('Ben', file('Vesper', 'Rook'));
  await keep(ada.id, file('Harrow', 'Red Wake', 0, { haul: { bank: { credits: 435 } } }), 2);
  await orbit(database, ada.id, 0, clock.now, true);
  await orbit(database, ada.id, 2, clock.now + 2, false);
  await orbit(database, ada.id, 0, clock.now + 1, true);
  const { ships } = await orbit(database, ben.id, 0, clock.now + 3);
  assert.equal(ships[0]!.name, 'Red Wake');
  assert.deepEqual(ships[0]!.crew, [{ account: 'Ada', name: 'Harrow', level: 3 }]);
});

test('a vessel that warps is told of those round its new planet, and is gone from round the old one', async () => {
  const { keep, player, seen } = sky();
  const ada = await player('Ada', file('Kestrel', 'Night Heron'));
  const ben = await player('Ben', file('Vesper', 'Rook'));
  const cal = await player('Cal', file('Tern', 'Iron Vow', 0, { planet: 'Nacre' }));
  for (const { id } of [ada, ben, cal]) await seen(id);
  assert.deepEqual([await seen(ada.id), await seen(cal.id)], [{ 1: 'Rook' }, {}]);
  await keep(ada.id, file('Kestrel', 'Night Heron', 0, { planet: 'Nacre' }));
  assert.deepEqual(Object.values(await seen(ada.id)), ['Iron Vow']);
  assert.deepEqual(Object.values(await seen(cal.id)), ['Night Heron']);
  assert.deepEqual(await seen(ben.id), {});
});

test('a commander with no vessel yet is round no planet, and others see only names they may read', async () => {
  const { player, seen, rows, database, clock } = sky();
  const early = await player('Ada', file('Kestrel', 'Unflown', 0, { cleared: false }));
  assert.deepEqual(await orbit(database, early.id, 0, clock.now), { place: 0, ships: [] });
  assert.equal(await rows('orbits'), 0);
  const rude = await player('Ben', file('Admin', 'Fuck You'), '198.51.100.2');
  await seen(rude.id);
  const cal = await player('Cal', file('Cal', 'Rook'), '198.51.100.3');
  const { ships } = await orbit(database, cal.id, 0, clock.now);
  assert.deepEqual([ships[0]?.name, ships[0]?.crew], ['', [{ account: 'Ben', name: 'Commander', level: 1 }]]);
});

test('a vessel keeps its place while its player says so, and one gone leaves it to the next', async () => {
  const { player, seen, clock } = sky();
  const [ada, ben, cal] = await Promise.all([
    player('Ada', file('Ada', 'Night Heron')),
    player('Ben', file('Ben', 'Rook'), '198.51.100.2'),
    player('Cal', file('Cal', 'Grey Tern'), '198.51.100.3'),
  ]);
  await seen(ada.id);
  await seen(ben.id);
  for (let asks = 0; asks < 5; asks++) {
    clock.now += 30_000;
    assert.deepEqual(await seen(ben.id), asks < 3 ? { '-1': 'Night Heron' } : {}, `ask ${asks}`);
  }
  assert.deepEqual(await seen(cal.id), { 1: 'Rook' }, "in the place Ada's had");
  assert.deepEqual(await seen(ada.id), { '-2': 'Grey Tern', '-1': 'Rook' });
});

test('a commander who changes vessel is seen in the new one at once', async () => {
  const { player, seen, keep } = sky();
  const ada = await player('Ada', file('Ada', 'Night Heron'));
  const ben = await player('Ben', file('Ben', 'Rook'), '198.51.100.2');
  await seen(ada.id);
  await keep(ada.id, file('Ada', 'Grey Tern', 2), 1);
  await seen(ada.id, 1);
  assert.deepEqual(await seen(ben.id), { '-1': 'Grey Tern' });
});

test('a Company whose leader has no vessel yet is not aboard one: each member is seen in their own', async () => {
  const { ask, player, seen } = sky();
  const ada = await player('Ada');
  const ben = await player('Ben', file('Ben', 'Rook'), '198.51.100.2');
  const cal = await player('Cal', file('Cal', 'Grey Tern'), '198.51.100.3');
  for (const [name, { token }] of [['Ben', ben] as const, ['Cal', cal] as const]) {
    await ask('POST', '/v1/social/ask', { token: ada.token, body: { ask: 'invite', name } });
    await ask('POST', '/v1/social/ask', { token, body: { ask: 'accept', name: 'Ada' } });
  }
  await seen(ben.id);
  assert.deepEqual(await seen(cal.id), { '-1': 'Rook' });
  assert.deepEqual(await seen(ben.id), { 1: 'Grey Tern' });
});

test("a Company is aboard one vessel, its leader's, and no other vessel is parted from it", async () => {
  const { ask, player, seen, database, clock } = sky();
  const ada = await player('Ada', file('Kestrel', 'Night Heron', 3));
  const ben = await player('Ben', file('Vesper', 'Rook'), '198.51.100.2');
  const cal = await player('Cal', file('Cal', 'Grey Tern'), '198.51.100.3');
  await seen(ben.id);
  await ask('POST', '/v1/social/ask', { token: ada.token, body: { ask: 'invite', name: 'Ben' } });
  await ask('POST', '/v1/social/ask', { token: ben.token, body: { ask: 'accept', name: 'Ada' } });
  assert.deepEqual(await seen(ben.id), {}, 'aboard hers before she is');
  assert.deepEqual(await seen(ada.id), {}, 'not told of their own');
  const { ships } = await orbit(database, cal.id, 0, clock.now);
  assert.deepEqual(
    ships.map(({ name, crew }) => [name, crew.map((each) => each.name)]),
    [['Night Heron', ['Kestrel', 'Vesper']]],
    'its leader first',
  );
});

test("a Company's leader is named first, whoever of them the accounts list first", async () => {
  const { crowd, player, database, clock } = sky();
  // Their ids sort as they are made.
  const [member, leader] = await crowd(2);
  await database.prepare("INSERT INTO companies VALUES ('theirs', ?1, 0)").bind(leader!).run();
  for (const id of [member!, leader!]) {
    await database.prepare("INSERT INTO company_members VALUES (?1, 'theirs', 0)").bind(id).run();
    await database.prepare("UPDATE accounts SET username = 'the ' || ?2 WHERE id = ?1").bind(id, id).run();
    await orbit(database, id, 0, clock.now);
  }
  const { ships } = await orbit(database, (await player('Ada', file('Ada', 'Rook'))).id, 0, clock.now);
  assert.deepEqual(
    ships.map(({ name, crew }) => [name, crew.map((each) => each.account)]),
    [[leader, [`the ${leader}`, `the ${member}`]]],
  );
});

test('fifty players share an orbit, the next has another, and one who leaves makes room', async () => {
  const { crowd, seen, player, clock } = sky();
  const ids = await crowd(ORBIT_PLACES);
  const last = await seen(ids.at(-1)!);
  assert.equal(Object.keys(last).length, ORBIT_PLACES - 1);
  assert.equal(new Set(Object.keys(last)).size, ORBIT_PLACES - 1, 'each in a place of its own');
  const next = await player('Ada', file('Ada', 'Night Heron'));
  assert.deepEqual(await seen(next.id), {});
  const other = await player('Ben', file('Ben', 'Rook'), '198.51.100.2');
  assert.deepEqual(await seen(other.id), { '-1': 'Night Heron' });
  // All but the first say so again, and its place goes to one who comes after it is gone.
  clock.now += ORBIT_MS - 10_000;
  for (const id of ids.slice(1)) await seen(id);
  clock.now += 20_000;
  const late = await player('Cal', file('Cal', 'Grey Tern'), '198.51.100.3');
  assert.equal(Object.keys(await seen(late.id)).length, ORBIT_PLACES - 1);
});

test('one who comes takes the lowest place left, in the midst of a crowd', async () => {
  const { crowd, seen, player, database } = sky();
  const ids = await crowd(12);
  for (const gone of [7, 4]) await database.prepare('DELETE FROM orbits WHERE account_id = ?1').bind(ids[gone]!).run();
  const [ada, ben] = [await player('Ada', file('Ada', 'Night Heron')), await player('Ben', file('Ben', 'Rook'))];
  assert.equal((await seen(ada.id))['-4'], 'crowd-000');
  assert.equal((await seen(ben.id))['-7'], 'crowd-000');
});

test('one whose vessel has its place asks only who is there, and says again they are aboard when that is due', async () => {
  const { player, database, clock, tripsOf } = sky();
  const ada = await player('Ada', file('Ada', 'Night Heron'));
  const ben = await player('Ben', file('Ben', 'Rook'));
  await orbit(database, ada.id, 0, clock.now);
  const { place } = await orbit(database, ben.id, 0, clock.now);
  const said = async () => (await tripsOf(() => orbit(database, ben.id, 0, clock.now))).flat();
  const [settled, due] = [await said(), await ((clock.now += ORBIT_MS - 10_000), said())];
  assert.deepEqual([settled.length, settled.filter((sql) => !sql.startsWith('SELECT'))], [3, []]);
  assert.deepEqual(due.slice(3), ['UPDATE orbits SET until = ?2 WHERE account_id = ?1 AND until < ?2 AND slot = ?3']);
  clock.now += ORBIT_MS - 10_000;
  assert.deepEqual(await orbit(database, ben.id, 0, clock.now), { place, ships: [] }, 'there as long again');
});

test('one who leaves a Company in a full orbit stays among those who were round the planet with them', async () => {
  const { ask, crowd, player, seen } = sky();
  await crowd(3);
  const ada = await player('Ada', file('Ada', 'Night Heron'));
  const ben = await player('Ben', file('Ben', 'Rook'), '198.51.100.2');
  await ask('POST', '/v1/social/ask', { token: ada.token, body: { ask: 'invite', name: 'Ben' } });
  await ask('POST', '/v1/social/ask', { token: ben.token, body: { ask: 'accept', name: 'Ada' } });
  await seen(ada.id);
  await seen(ben.id);
  for (let more = 0; more < ORBIT_PLACES - 5; more++) {
    const each = await player(null, file('Late', 'Late'), `198.18.${more}.1`);
    await seen(each.id);
  }
  await ask('POST', '/v1/social/ask', { token: ben.token, body: { ask: 'leave', name: 'Ada' } });
  assert.equal(Object.keys(await seen(ben.id)).length, ORBIT_PLACES - 1);
});

test('two vessels that came to one place are parted by the next to say so', async () => {
  const { player, seen, database, clock } = sky();
  const ada = await player('Ada', file('Ada', 'Night Heron'));
  const ben = await player('Ben', file('Ben', 'Rook'), '198.51.100.2');
  await seen(ada.id);
  await seen(ben.id);
  // As when one's word ends just as they give it again, and the other's, a moment later, is heard first.
  await database.prepare('UPDATE orbits SET place = 0').run();
  clock.now += 45_000;
  assert.deepEqual(await seen(ben.id), { '-1': 'Night Heron' });
  assert.deepEqual(await seen(ada.id), { 1: 'Rook' });
});
