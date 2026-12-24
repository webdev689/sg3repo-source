import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSES } from '../../shared/rooms/closes.ts';
import { SavesForTests, hosted, joined, playedToTheAccount, settled } from '../../shared/rooms/hostForTests.ts';
import { PageSocket } from '../../shared/rooms/pageForTests.ts';
import { JOINING_PER_NETWORK, type Signed } from '../../shared/rooms/roomHost.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from '../accounts/accountsForTests.ts';
import { networkKey } from '../accounts/address.ts';
import { keepSave, loadSave } from '../accounts/saves.ts';
import { redeem } from '../accounts/tickets.ts';

/** A room online named `room`, whose tickets the accounts redeem and whose files they keep, as its object asks them
 *  to; tickets are for a new guest's account unless given its session's `token`. */
function online(room = 'test-room') {
  const made = accounts();
  const { database } = made.deps;
  const saves = Object.assign(new SavesForTests(), {
    load: ({ account, slot }: Signed) => loadSave(database, account, savedGame(slot), 0),
    keep: ({ account, slot }: Signed, file: string, first: boolean) =>
      keepSave(database, account, savedGame(slot), file, made.clock.now, first),
  });
  const { host, clock } = hosted((ticket) => redeem(database, ticket, room, made.clock.now), undefined, saves);
  const ticketFor = async (to = room, token?: string, slot?: number) =>
    (await made.ask('POST', '/v1/ticket', { token: token ?? (await made.guest()), body: { room: to, slot } })).body[
      'ticket'
    ] as string;
  return { host, clock, ticketFor, guest: made.guest, ask: made.ask };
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

test("sockets from the /64s of one IPv6 /48 are counted as one network's", () => {
  const { host } = online();
  for (let socket = 0; socket < JOINING_PER_NETWORK; socket++)
    host.open(new PageSocket(), networkKey(`2001:db8:0:${socket}::1`));
  const next = new PageSocket();
  host.open(next, networkKey('2001:db8:0:ffff::1'));
  assert.deepEqual(next.closed, CLOSES.crowded);
  const elsewhere = new PageSocket();
  host.open(elsewhere, networkKey('2001:db8:1::1'));
  assert.equal(elsewhere.closed, null, 'the next /48 is another network');
});

test("an account's file is loaded from the accounts as it joins, and the files its run saves are kept there", async () => {
  const { host, clock, ticketFor, guest } = online();
  const token = await guest();
  const first = await joined(host, '203.0.113.9', await ticketFor('test-room', token));
  assert.equal(first.welcome().saved, null, 'none yet');
  playedToTheAccount(host, clock, first);
  await settled();
  const again = await joined(host, '203.0.113.9', await ticketFor('test-room', token));
  assert.match(again.welcome().saved ?? '', /"alias":"Kestrel"/);
  assert.equal((await joined(host, '198.51.100.7', await ticketFor())).welcome().saved, null, "another's is its own");
});

test("a ticket's slot picks the commander: each loads and keeps its own file, and none reaches another's", async () => {
  const { host, clock, ticketFor, guest } = online();
  const token = await guest();
  const second = await joined(host, '203.0.113.9', await ticketFor('test-room', token, 1));
  playedToTheAccount(host, clock, second);
  await settled();
  for (const slot of [0, 2, 3])
    assert.equal((await joined(host, '203.0.113.9', await ticketFor('test-room', token, slot))).welcome().saved, null);
  const again = await joined(host, '203.0.113.9', await ticketFor('test-room', token, 1));
  assert.match(again.welcome().saved ?? '', /"alias":"Kestrel"/);
});
