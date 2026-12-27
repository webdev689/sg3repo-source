import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { INVITE_MS } from './companies.ts';
import { DISCORD_MS } from './discord.ts';
import { GUESTS_SWEPT_MOST, sweep } from './housekeeping.ts';
import { HOUR } from './limits.ts';
import { ORBIT_MS, orbit } from './orbit.ts';
import { PLACE_MS, stay } from './places.ts';
import { keepSave } from './saves.ts';
import { LAPSED, SESSION_IDLE_MS } from './sessions.ts';
import { TICKET_MS } from './tickets.ts';

test('a count is swept once its window ends, so no address it names outlives the window by more than an hour', async () => {
  const { clock, deps, guest, rows } = accounts();
  clock.now = 5 * HOUR;
  await guest();
  assert.equal(await rows('limits'), 2, "one network's count, and everywhere's");
  clock.now = 6 * HOUR - 1;
  await sweep(deps.database, clock.now);
  assert.equal(await rows('limits'), 2, 'within its hour');
  clock.now = 6 * HOUR;
  await sweep(deps.database, clock.now);
  assert.equal(await rows('limits'), 0);
});

test('a ticket past its minute is swept', async () => {
  const { ask, clock, deps, guest, rows } = accounts();
  await ask('POST', '/v1/ticket', { token: await guest(), body: { room: 'test-a' } });
  await sweep(deps.database, clock.now + TICKET_MS - 1);
  assert.equal(await rows('tickets'), 1);
  await sweep(deps.database, clock.now + TICKET_MS);
  assert.equal(await rows('tickets'), 0);
});

test('an invitation that ran out and a place in the city no copy says is held are swept', async () => {
  const { ask, clock, deps, named, rows } = accounts();
  const token = await named('Mariner');
  await named('Navigator');
  await ask('POST', '/v1/social/ask', { token, body: { ask: 'invite', name: 'Navigator' } });
  const { id } = (await deps.database.prepare('SELECT id FROM accounts').first<{ id: string }>())!;
  await stay(deps.database, 1, [{ account: id, network: 'home', slot: 0 }], [], clock.now);
  await sweep(deps.database, clock.now + PLACE_MS - 1);
  assert.deepEqual([await rows('company_invites'), await rows('places')], [1, 1]);
  await sweep(deps.database, clock.now + INVITE_MS + 1);
  assert.deepEqual([await rows('company_invites'), await rows('places')], [0, 0]);
});

test('a vessel no longer said to be round a planet is swept', async () => {
  const { clock, deps, named, rows } = accounts();
  await named('Mariner');
  const { id } = (await deps.database.prepare('SELECT id FROM accounts').first<{ id: string }>())!;
  await keepSave(deps.database, id, savedGame(0), '{"cleared":true}', clock.now, true);
  await orbit(deps.database, id, 0, clock.now);
  await sweep(deps.database, clock.now + ORBIT_MS - 1);
  assert.equal(await rows('orbits'), 1);
  await sweep(deps.database, clock.now + ORBIT_MS);
  assert.equal(await rows('orbits'), 0);
});

test("a named account's lapsed session is kept by the sweep, so the browser that comes back is told it lapsed", async () => {
  const { ask, clock, deps, named } = accounts();
  const token = await named('Mariner');
  clock.now += SESSION_IDLE_MS + 1;
  await sweep(deps.database, clock.now);
  const answer = await ask('POST', '/v1/ticket', { token, body: { room: 'test-a' } });
  assert.deepEqual([answer.status, answer.body['error']], [401, LAPSED]);
});

test('a guest unused for 30 days is swept with all that hangs off it; one in use, and a named one, are kept', async () => {
  const { ask, clock, deps, guest, named, rows } = accounts();
  const away = await guest();
  await ask('POST', '/v1/ticket', { token: away, body: { room: 'test-a' } });
  const playing = await guest();
  await named('Mariner');
  clock.now += SESSION_IDLE_MS - HOUR;
  assert.equal((await ask('GET', '/v1/me', { token: playing })).status, 200);
  clock.now += HOUR + 1;
  await sweep(deps.database, clock.now);
  assert.equal((await ask('GET', '/v1/me', { token: away })).status, 401, '30 days away');
  assert.equal((await ask('GET', '/v1/me', { token: playing })).status, 200, 'seen within the 30 days');
  // The named account stays, and its session, unseen as long, lapsed and kept until its browser comes back.
  assert.deepEqual([await rows('accounts'), await rows('sessions'), await rows('tickets')], [2, 2, 0]);
});

test('the sweep finds old guests by their age, not by reading every account with no Discord', async () => {
  const { clock, deps, tripsOf, planOf } = accounts();
  const [together = []] = await tripsOf(() => sweep(deps.database, clock.now));
  const plan = await planOf(together.at(-1)!);
  assert.ok(plan.includes('SEARCH accounts USING INDEX accounts_guests_by_age (created_at<?)'), plan.join('\n'));
});

test('one sweep deletes a bounded number of unused guests, and the next takes the rest', async () => {
  const { clock, deps, rows } = accounts();
  const made = deps.database.prepare('INSERT INTO accounts (id, created_at) VALUES (?1, ?2)');
  await deps.database.batch(
    Array.from({ length: GUESTS_SWEPT_MOST + 1 }, (_slot, each) => made.bind(`guest-${each}`, 0)),
  );
  await sweep(deps.database, clock.now + SESSION_IDLE_MS);
  assert.equal(await rows('accounts'), 1);
  await sweep(deps.database, clock.now + SESSION_IDLE_MS);
  assert.equal(await rows('accounts'), 0);
});

test('an account linked to Discord has a way back, so it is kept as a named one is, and its session lapses', async () => {
  const { ask, clock, deps, guest, rows } = accounts();
  const token = await guest();
  await deps.database.prepare("UPDATE accounts SET discord_id = '801'").run();
  clock.now += SESSION_IDLE_MS + 1;
  await sweep(deps.database, clock.now);
  assert.equal(await rows('accounts'), 1);
  const answer = await ask('GET', '/v1/me', { token });
  assert.deepEqual([answer.status, answer.body['error']], [401, LAPSED]);
});

test('a Discord sign-in never finished is swept', async () => {
  const discord = { id: 'app-id', secret: 'app-secret', fetch: () => Promise.reject(new Error('never asked')) };
  const { ask, clock, deps, guest, rows } = accounts(discord);
  const headers = { Origin: 'http://localhost' };
  const body = { back: 'http://localhost/' };
  assert.equal((await ask('POST', '/v1/discord/start', { token: await guest(), body, headers })).status, 200);
  await sweep(deps.database, clock.now + DISCORD_MS - 1);
  assert.equal(await rows('discord_asks'), 1);
  await sweep(deps.database, clock.now + DISCORD_MS);
  assert.equal(await rows('discord_asks'), 0);
});
