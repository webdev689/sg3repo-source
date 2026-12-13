import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSES } from '../../shared/rooms/closes.ts';
import { hosted, joined } from '../../shared/rooms/hostForTests.ts';
import { PageSocket } from '../../shared/rooms/pageForTests.ts';
import { PLACEHOLDER_PLACES_PER_NETWORK } from '../../shared/rooms/roomHost.ts';
import { accounts } from '../accounts/accountsForTests.ts';
import { networkKey } from '../accounts/address.ts';
import { redeem } from '../accounts/tickets.ts';

/** A room online named `room`, whose tickets the accounts redeem as its object asks them to. */
function online(room = 'probe') {
  const made = accounts();
  const { host } = hosted((ticket) => redeem(made.deps.database, ticket, room, made.clock.now));
  const ticketFor = async (to = room) =>
    (await made.ask('POST', '/v1/ticket', { token: await made.guest(), body: { room: to } })).body['ticket'] as string;
  return { host, ticketFor };
}

test('a ticket the accounts gave for this room joins it once', async () => {
  const { host, ticketFor } = online();
  const ticket = await ticketFor();
  assert.equal((await joined(host, '203.0.113.9', ticket)).closed, null);
  assert.deepEqual((await joined(host, '203.0.113.9', ticket)).closed, CLOSES.notSignedIn, 'spent');
});

test('a ticket for another room does not join this one', async () => {
  const { host, ticketFor } = online();
  assert.deepEqual((await joined(host, '203.0.113.9', await ticketFor('elsewhere'))).closed, CLOSES.notSignedIn);
});

test("sockets from the /64s of one IPv6 /48 share one network's places", () => {
  const { host } = online();
  for (let socket = 0; socket < PLACEHOLDER_PLACES_PER_NETWORK; socket++)
    host.open(new PageSocket(), networkKey(`2001:db8:0:${socket}::1`));
  const next = new PageSocket();
  host.open(next, networkKey('2001:db8:0:ffff::1'));
  assert.deepEqual(next.closed, CLOSES.crowded);
  const elsewhere = new PageSocket();
  host.open(elsewhere, networkKey('2001:db8:1::1'));
  assert.equal(elsewhere.closed, null, 'the next /48 is another network');
});
