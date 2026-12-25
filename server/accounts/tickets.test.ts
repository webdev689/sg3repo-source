import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accounts } from './accountsForTests.ts';
import { HOUR } from './limits.ts';
import { COURT, RUN, runRoom } from '../../shared/rooms/roomNames.ts';
import { TICKET_MS, redeem } from './tickets.ts';

/** A world, and a ticket its token's session asks to join a room. */
function world() {
  const made = accounts();
  const ticketFor = async (token: string, room = 'test-a') =>
    (await made.ask('POST', '/v1/ticket', { token, body: { room } })).body['ticket'] as string;
  const redeemed = (ticket: string, room = 'test-a') => redeem(made.deps.database, ticket, room, made.clock.now);
  return { ...made, ticketFor, redeemed };
}

test('a ticket tells the room it names whose it is, once', async () => {
  const { ask, guest, ticketFor, redeemed, tripsOf } = world();
  const token = await guest();
  const account = ((await ask('GET', '/v1/me', { token })).body['account'] as { id: string }).id;
  const ticket = await ticketFor(token);
  assert.match(ticket, /^[0-9a-f]{64}$/);
  const asked = await tripsOf(async () =>
    assert.deepEqual(await redeemed(ticket), { account, name: null, slot: 0 }, "a guest's ticket names no one"),
  );
  assert.equal(asked.length, 1, 'the player waits on the database once');
  assert.equal(await redeemed(ticket), null, 'spent');
});

test("a named account's ticket names its username", async () => {
  const { named, ticketFor, redeemed } = world();
  const ticket = await ticketFor(await named('Mariner'));
  assert.equal((await redeemed(ticket))?.name, 'Mariner');
});

test('a ticket names the commander slot asked for, the first where none is, and only one there is', async () => {
  const { ask, guest, redeemed } = world();
  const token = await guest();
  const asked = (slot?: unknown) => ask('POST', '/v1/ticket', { token, body: { room: 'test-a', slot } });
  for (const [slot, joins] of [
    [undefined, 0],
    [0, 0],
    [3, 3],
  ])
    assert.equal((await redeemed((await asked(slot)).body['ticket'] as string))?.slot, joins);
  for (const slot of [4, -1, 1.5, '1', null])
    assert.equal((await asked(slot)).status, slot === null ? 200 : 400, String(slot));
});

test("a player's own room is named after their account, and no other account's ticket names it", async () => {
  const { ask, guest, redeemed } = world();
  const [token, other] = [await guest(), await guest()];
  const account = ((await ask('GET', '/v1/me', { token })).body['account'] as { id: string }).id;
  const asked = (whose: string, room: string) => ask('POST', '/v1/ticket', { token: whose, body: { room } });
  const { ticket, room } = (await asked(token, RUN)).body as { ticket: string; room: string };
  assert.equal(room, runRoom(account));
  assert.equal((await redeemed(ticket, room))?.account, account);
  assert.equal((await asked(other, room)).status, 400, "another's room");
  assert.equal((await asked(token, COURT)).body['room'], COURT, 'a shared place is as it was asked for');
});

test('a ticket shown at another room is refused, and spent all the same', async () => {
  const { guest, ticketFor, redeemed } = world();
  const ticket = await ticketFor(await guest(), 'test-a');
  assert.equal(await redeemed(ticket, 'test-b'), null);
  assert.equal(await redeemed(ticket, 'test-a'), null);
});

test('a ticket past its minute is refused', async () => {
  const { clock, guest, ticketFor, redeemed } = world();
  const ticket = await ticketFor(await guest());
  clock.now += TICKET_MS;
  assert.equal(await redeemed(ticket), null);
});

test("a ticket is never the session's token, the token joins no room, and the database keeps neither", async () => {
  const { deps, guest, ticketFor, redeemed } = world();
  const token = await guest();
  const ticket = await ticketFor(token);
  assert.notEqual(ticket, token);
  assert.equal(await redeemed(token), null);
  const kept = JSON.stringify((await deps.database.prepare('SELECT * FROM tickets JOIN sessions').all()).results);
  assert.ok(!kept.includes(ticket) && !kept.includes(token), kept);
});

test('a ticket goes with its session', async () => {
  const { ask, guest, ticketFor, redeemed } = world();
  const token = await guest();
  const ticket = await ticketFor(token);
  await ask('POST', '/v1/logout', { token });
  assert.equal(await redeemed(ticket), null);
});

test("a ticket is asked for by a room's name", async () => {
  const { ask, guest } = world();
  const token = await guest();
  for (const body of [{}, { room: '' }, { room: 'Test A' }, { room: 'x'.repeat(129) }, { room: 7 }]) {
    const refused = await ask('POST', '/v1/ticket', { token, body });
    assert.deepEqual([refused.status, refused.body['error']], [400, 'Name the room to join.'], JSON.stringify(body));
  }
});

test('a room showing something that is no ticket learns nothing, and spends nothing', async () => {
  const { guest, ticketFor, redeemed } = world();
  const ticket = await ticketFor(await guest());
  assert.equal(await redeemed(ticket.toUpperCase()), null);
  assert.equal(await redeemed(''), null);
  assert.ok(await redeemed(ticket));
});

test('an account waiting at a full room from two tabs, each trying every 15 seconds, gets a ticket each try', async () => {
  const { clock, guest, ask } = world();
  const token = await guest();
  clock.now = HOUR * 1000;
  const refused = [];
  for (let tried = 0; tried < (2 * HOUR) / 15_000; tried++) {
    const asked = await ask('POST', '/v1/ticket', { token, body: { room: 'test-a' } });
    if (asked.status !== 200) refused.push(asked.status);
    clock.now += 15_000 / 2;
  }
  assert.deepEqual(refused, []);
});
