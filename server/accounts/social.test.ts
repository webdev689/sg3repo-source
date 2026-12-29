import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accounts } from './accountsForTests.ts';
import { AWAY_MS, COMPANY_MOST, INVITE_MS } from './companies.ts';
import { FRIENDS_MOST } from './friends.ts';
import { HOUR } from './limits.ts';
import { PLAYING_MS } from './social.ts';

/** What the read answers, as far as the tests read it. */
interface Said {
  readonly username: string | null;
  readonly friends: readonly { name: string; online: boolean; city: string | null }[];
  readonly asking: readonly string[];
  readonly asked: readonly string[];
  readonly company: { leader: string; members: readonly { name: string }[] } | null;
  readonly invites: readonly string[];
  readonly invited: readonly string[];
  readonly blocked: readonly string[];
}

/** Named players, and a way to ask as each. */
async function world<Name extends string>(...names: Name[]) {
  const made = accounts();
  const players = {} as Record<Name, Awaited<ReturnType<typeof player>>>;
  const player = async (name: string) => {
    const token = await made.named(name);
    const ask = async (asked: string, whom?: string) => {
      const answer = await made.ask('POST', '/v1/social/ask', { body: { ask: asked, name: whom }, token });
      return answer.status === 200 ? null : (answer.body['error'] as string);
    };
    const read = async () => (await made.ask('POST', '/v1/social', { token })).body as unknown as Said;
    return { token, ask, read };
  };
  for (const name of names) players[name] = await player(name);
  return { ...made, ...players };
}

const names = (people: readonly { name: string }[]) => people.map((each) => each.name);

test('a player asks another by username; the one asked accepts, and each lists the other until either ends it', async () => {
  const { Ada, Ben } = await world('Ada', 'Ben');
  assert.equal(await Ada.ask('request', ' bEN '), null);
  assert.deepEqual((await Ada.read()).asked, ['Ben']);
  assert.deepEqual((await Ben.read()).asking, ['Ada']);
  assert.equal(await Ada.ask('request', 'Ben'), 'Already asked.');
  assert.equal(await Ben.ask('request', 'Ada'), null, 'asking them back accepts');
  assert.deepEqual([names((await Ada.read()).friends), names((await Ben.read()).friends)], [['Ben'], ['Ada']]);
  assert.deepEqual([(await Ada.read()).asked, (await Ben.read()).asking], [[], []]);
  assert.equal(await Ada.ask('request', 'Ben'), 'Already friends.');
  assert.equal(await Ben.ask('unfriend', 'Ada'), null);
  assert.deepEqual((await Ada.read()).friends, []);
});

test('a friend is online while their game asks after its own, and one asked is shown nowhere', async () => {
  const { Ada, Ben, clock } = await world('Ada', 'Ben');
  await Ada.ask('request', 'Ben');
  await Ben.ask('request', 'Ada');
  assert.deepEqual((await Ada.read()).friends, [{ name: 'Ben', online: true, city: null }]);
  clock.now += PLAYING_MS;
  assert.deepEqual((await Ada.read()).friends, [{ name: 'Ben', online: false, city: null }]);
});

test('no one is found by a name they lack, nor asks themselves; a guest is told to take a name', async () => {
  const { Ada, ask, guest } = await world('Ada');
  assert.equal(await Ada.ask('request', 'Nobody'), 'No player by that name.');
  assert.equal(await Ada.ask('request', 'ada'), 'That is you.');
  assert.equal(await Ada.ask('constructor', 'Ada'), 'Say what to ask.');
  const token = await guest();
  assert.deepEqual((await ask('POST', '/v1/social', { token })).body, { username: null });
  assert.equal((await ask('POST', '/v1/social/ask', { body: { ask: 'request', name: 'Ada' }, token })).status, 409);
  assert.equal((await ask('POST', '/v1/social')).status, 401);
});

test('two asks that cross at once make one friendship', async () => {
  const { Ada, Ben, rows } = await world('Ada', 'Ben');
  await Promise.all([Ada.ask('request', 'Ben'), Ben.ask('request', 'Ada')]);
  assert.deepEqual([names((await Ada.read()).friends), await rows('friends')], [['Ben'], 1]);
});

test('a list full of friends and own asks takes no more, and strangers asking do not fill it', async () => {
  const { Ada, Ben, Cal, deps, clock } = await world('Ada', 'Ben', 'Cal');
  const id = async (name: string) =>
    (await deps.database.prepare('SELECT id FROM accounts WHERE username = ?1').bind(name).first<{ id: string }>())!.id;
  const fill = async (row: (other: string) => [string, string, number]) => {
    for (let index = 0; index < FRIENDS_MOST - 1; index++) {
      const other = `other-${row.name}-${index}`;
      const { database } = deps;
      await database.prepare('INSERT INTO accounts (id, created_at) VALUES (?1, 0)').bind(other).run();
      await database
        .prepare('INSERT INTO friends (asker_id, asked_id, accepted, created_at) VALUES (?1, ?2, ?3, 0)')
        .bind(...row(other))
        .run();
    }
  };
  const [ada, ben] = [await id('Ada'), await id('Ben')];
  await fill(function strangers(other) {
    return [other, ada, 0];
  });
  await fill(function friends(other) {
    return [ben, other, 1];
  });
  assert.equal(await Ada.ask('request', 'Ben'), null, "ninety-nine strangers' asks take no place of Ada's");
  assert.equal(await Cal.ask('request', 'Ben'), null, 'an ask waits outside a list until it is accepted');
  clock.now += HOUR;
  assert.equal(await Ben.ask('request', 'Ada'), null, 'the last place');
  assert.equal(await Ben.ask('request', 'Cal'), `Remove a friend or a request first: ${FRIENDS_MOST} is the most.`);
  await Ben.ask('unfriend', 'Cal');
  assert.equal(await Cal.ask('request', 'Ben'), 'Their list is full.');
});

test('a player is shown the newest hundred who wait on them, however many ask', async () => {
  const { Ada, deps, tripsOf, planOf } = await world('Ada');
  const { database } = deps;
  const ada = await database.prepare("SELECT id FROM accounts WHERE username = 'Ada'").first<{ id: string }>();
  for (let index = 0; index <= FRIENDS_MOST; index++) {
    const name = `asker${index}`;
    await database
      .prepare('INSERT INTO accounts (id, username, username_key, created_at) VALUES (?1, ?1, ?1, 0)')
      .bind(name)
      .run();
    await database
      .prepare('INSERT INTO friends (asker_id, asked_id, created_at) VALUES (?1, ?2, ?3)')
      .bind(name, ada!.id, index)
      .run();
  }
  const { asking } = await Ada.read();
  assert.deepEqual([asking.length, asking.includes('asker0')], [FRIENDS_MOST, false]);
  const asked = (await tripsOf(() => Ada.read())).flat().find((sql) => sql.includes('friends.accepted'));
  const found = (await planOf(asked!)).filter((step) => step.includes('friends_by_asked'));
  assert.ok(found.length > 0);
  for (const step of found) assert.match(step, /\(asked_id=\? AND accepted=\?\)/, 'not by reading all who ever asked');
});

test('a block ends what is between two players, and what the blocked one asks after never reaches them', async () => {
  const { Ada, Ben } = await world('Ada', 'Ben');
  await Ada.ask('request', 'Ben');
  await Ben.ask('request', 'Ada');
  await Ben.ask('invite', 'Ada');
  assert.equal(await Ada.ask('block', 'Ben'), null);
  const { friends, invites, blocked } = await Ada.read();
  assert.deepEqual([friends, invites, blocked], [[], [], ['Ben']]);
  assert.deepEqual([await Ben.ask('request', 'Ada'), await Ben.ask('invite', 'Ada')], [null, null], 'as if sent');
  assert.deepEqual([(await Ada.read()).asking, (await Ada.read()).invites], [[], []]);
  const told = await Ben.read();
  assert.deepEqual([told.blocked, told.asked, told.invited], [[], ['Ada'], ['Ada']], 'as any ask reads to its sender');
  assert.equal(await Ben.ask('request', 'Ada'), 'Already asked.', 'as any ask made twice');
  assert.equal(await Ada.ask('request', 'Ben'), 'Unblock them first.');
  assert.equal(await Ada.ask('invite', 'Ben'), 'Unblock them first.');
  await Ada.ask('unblock', 'Ben');
  assert.equal(await Ada.ask('request', 'Ben'), null);
});

test('a Company holds four, joined by its leader’s invite, and its lead passes on', async () => {
  const { Ada, Ben, Cal, Dee, Eve } = await world('Ada', 'Ben', 'Cal', 'Dee', 'Eve');
  for (const [name, player] of Object.entries({ Ben, Cal, Dee, Eve })) {
    assert.equal(await Ada.ask('invite', name), null);
    assert.deepEqual((await player.read()).invites, ['Ada']);
  }
  assert.deepEqual((await Ada.read()).invited.length, 4);
  for (const player of [Ben, Cal, Dee]) assert.equal(await player.ask('accept', 'Ada'), null);
  assert.equal(await Eve.ask('accept', 'Ada'), `A Company holds ${COMPANY_MOST}.`);
  const { company } = await Ben.read();
  assert.deepEqual([company?.leader, names(company?.members ?? []).sort()], ['Ada', ['Ada', 'Cal', 'Dee']]);
  assert.equal(await Ben.ask('invite', 'Eve'), 'Only your Company’s leader can invite.');
  assert.equal(await Ben.ask('remove', 'Cal'), 'Only your Company’s leader can do that.');
  assert.equal(await Ada.ask('remove', 'Cal'), null);
  assert.equal((await Cal.read()).company, null);
  assert.equal(await Ada.ask('remove', 'Cal'), 'Not in your Company.');
  assert.equal(await Ada.ask('lead', 'Dee'), null);
  assert.equal((await Ada.read()).company?.leader, 'Dee');
  await Dee.ask('leave');
  assert.equal((await Ada.read()).company?.leader, 'Ada', 'the longest there leads once the leader leaves');
  await Ben.ask('leave');
  assert.equal((await Ada.read()).company, null, 'no Company of one');
});

test('only the leader’s invite lets anyone in: one sent before the lead was handed on has run out', async () => {
  const { Ada, Ben, Cal } = await world('Ada', 'Ben', 'Cal');
  await Ada.ask('invite', 'Ben');
  await Ben.ask('accept', 'Ada');
  await Ada.ask('invite', 'Cal');
  await Ada.ask('lead', 'Ben');
  assert.equal(await Cal.ask('accept', 'Ada'), 'That invitation has run out.');
});

test('two who take the last place at once leave a Company of four, and the other in their own', async () => {
  const { Ada, Ben, Cal, Dee, Eve, Fay } = await world('Ada', 'Ben', 'Cal', 'Dee', 'Eve', 'Fay');
  for (const name of ['Ben', 'Cal', 'Dee', 'Eve']) await Ada.ask('invite', name);
  for (const player of [Ben, Cal]) await player.ask('accept', 'Ada');
  await Eve.ask('invite', 'Fay');
  await Fay.ask('accept', 'Eve');
  const came = await Promise.all([Dee.ask('accept', 'Ada'), Eve.ask('accept', 'Ada')]);
  assert.deepEqual([...came].sort(), [`A Company holds ${COMPANY_MOST}.`, null]);
  assert.equal((await Ada.read()).company?.members.length, 3);
  if (came[1] !== null) assert.deepEqual(names((await Eve.read()).company?.members ?? []), ['Fay']);
});

test('an invitation runs out, is turned down, and ends when its sender joins another Company', async () => {
  const { Ada, Ben, Cal, clock } = await world('Ada', 'Ben', 'Cal');
  await Ada.ask('invite', 'Ben');
  clock.now += INVITE_MS + 1;
  assert.deepEqual((await Ben.read()).invites, []);
  assert.equal(await Ben.ask('accept', 'Ada'), 'That invitation has run out.');
  await Ada.ask('invite', 'Ben');
  await Ben.ask('decline', 'Ada');
  assert.deepEqual((await Ada.read()).invited, []);
  await Ada.ask('invite', 'Ben');
  await Cal.ask('invite', 'Ada');
  await Ada.ask('accept', 'Cal');
  assert.deepEqual((await Ben.read()).invites, []);
});

test('a block between the one invited and any member keeps them out, and says nothing of a block', async () => {
  const { Ada, Ben, Cal } = await world('Ada', 'Ben', 'Cal');
  await Ada.ask('invite', 'Ben');
  await Ben.ask('accept', 'Ada');
  await Ada.ask('invite', 'Cal');
  await Ben.ask('block', 'Cal');
  assert.equal(await Cal.ask('accept', 'Ada'), 'That Company is closed to you.');
});

test('a Company lets go of a member away from the game ten minutes, never the one asking', async () => {
  const { Ada, Ben, clock } = await world('Ada', 'Ben');
  await Ada.ask('invite', 'Ben');
  await Ben.ask('accept', 'Ada');
  clock.now += AWAY_MS;
  assert.deepEqual(names((await Ada.read()).company?.members ?? []), ['Ben']);
  clock.now += 1;
  assert.equal((await Ada.read()).company, null);
});

test('the read waits on the database three times: whose it is, their Company, and everyone they are tied to', async () => {
  const { Ada, Ben, tripsOf } = await world('Ada', 'Ben', 'Cal');
  await Ada.ask('invite', 'Ben');
  await Ben.ask('accept', 'Ada');
  await Ada.ask('request', 'Cal');
  assert.equal((await tripsOf(() => Ada.read())).length, 3);
});

test('a leader who deletes their account hands the Company on, and no Company of one is left', async () => {
  const { Ada, Ben, Cal, ask, rows, clock } = await world('Ada', 'Ben', 'Cal');
  const gone = (token: string) => ask('POST', '/v1/account/delete', { body: { password: 'long enough' }, token });
  for (const name of ['Ben', 'Cal']) await Ada.ask('invite', name);
  for (const player of [Ben, Cal]) {
    clock.now += 1000;
    await player.ask('accept', 'Ada');
  }
  await gone(Ada.token);
  assert.equal((await Cal.read()).company?.leader, 'Ben', 'the longest there leads');
  await gone(Cal.token);
  assert.deepEqual([(await Ben.read()).company, await rows('companies')], [null, 0]);
});

test('an account deleted leaves its friends’ lists and its Company', async () => {
  const { Ada, Ben, ask, rows } = await world('Ada', 'Ben');
  await Ada.ask('request', 'Ben');
  await Ben.ask('request', 'Ada');
  await Ada.ask('invite', 'Ben');
  await Ben.ask('accept', 'Ada');
  await ask('POST', '/v1/account/delete', { body: { password: 'long enough' }, token: Ada.token });
  const { friends, company } = await Ben.read();
  assert.deepEqual([friends, company], [[], null]);
  assert.deepEqual([await rows('companies'), await rows('company_members')], [0, 0]);
});
