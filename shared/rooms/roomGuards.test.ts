import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES } from './closes.ts';
import { hosted, joined, settled } from './hostForTests.ts';
import { PageSocket, helloBytes, inputsBytes } from './pageForTests.ts';
import { openRoomDoor } from './roomDoor.ts';
import { HELLO_WAIT_MS, WAITING_FROM_ONE } from './roomHost.ts';
import { ROOM_WASM } from './roomWasmForTests.ts';

const input = (sequence: number) => ({ sequence, seen: 0n, x: 0, y: 0 });

/** The room's door, counting the messages handed to it. */
function counted() {
  const door = openRoomDoor(ROOM_WASM);
  const handed = { count: 0 };
  const counting = {
    ...door,
    input: (player: number, message: Uint8Array) => {
      handed.count += 1;
      return door.input(player, message);
    },
  };
  return { door: counting, handed };
}

test('an input that skips one closes the socket as out of order', async () => {
  const { host } = hosted();
  const page = await joined(host);
  host.message(page, inputsBytes([input(1)]));
  host.message(page, inputsBytes([input(3)]));
  assert.deepEqual(page.closed, CLOSES.outOfOrder);
});

test("a message over the room's most bytes is refused unread", async () => {
  const { door, handed } = counted();
  const { host } = hosted(undefined, door);
  const page = await joined(host);
  host.message(page, new Uint8Array(door.messageMost + 1));
  assert.deepEqual([page.closed, handed.count], [CLOSES.tooBig, 0]);
});

test("a flood across a second's edge is closed once the socket's bucket is spent", async () => {
  const { door, handed } = counted();
  const { host, clock } = hosted(undefined, door);
  const page = await joined(host);
  clock.advance(999);
  for (let sent = 0; sent < 120 && page.closed === null; sent++) host.message(page, helloBytes(''));
  clock.advance(1);
  for (let sent = 0; sent < 120 && page.closed === null; sent++) host.message(page, helloBytes(''));
  assert.deepEqual([page.closed, handed.count], [CLOSES.flood, 120]);
});

test('a socket that has not said hello in five seconds is closed', () => {
  const { host, clock } = hosted();
  const page = new PageSocket();
  host.open(page, '203.0.113.9');
  clock.advance(HELLO_WAIT_MS - 1);
  assert.equal(page.closed, null);
  clock.advance(1);
  assert.deepEqual(page.closed, CLOSES.notSignedIn);
});

test('a player who joined is not closed when the five seconds to say hello pass', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  clock.advance(HELLO_WAIT_MS);
  assert.equal(page.closed, null);
});

test('a sign-in that never answers is closed when the five seconds to say hello pass', () => {
  const { host, clock } = hosted(() => new Promise(() => undefined));
  const page = new PageSocket();
  host.open(page, '203.0.113.9');
  host.message(page, helloBytes('ticket'));
  clock.advance(HELLO_WAIT_MS);
  assert.deepEqual(page.closed, CLOSES.notSignedIn);
});

test('a socket that closes while its sign-in is answered never joins the room', async () => {
  let answer: (signed: { account: string }) => void = () => undefined;
  const { host, clock } = hosted(() => new Promise((resolve) => (answer = resolve)));
  const page = new PageSocket();
  host.open(page, '203.0.113.9');
  host.message(page, helloBytes('ticket'));
  host.closed(page);
  answer({ account: 'gone' });
  await settled();
  assert.deepEqual([page.received.length, clock.waiting], [0, 0], 'no welcome, and no room ticking for it');
});

test('a first message that is not a hello closes the socket', async () => {
  const { host } = hosted();
  for (const first of [inputsBytes([input(1)]), new Uint8Array([1, 2, 3]), 'hello']) {
    const page = new PageSocket();
    host.open(page, '203.0.113.9');
    host.message(page, first);
    await settled();
    assert.deepEqual(page.closed, CLOSES.notAMessage);
  }
});

test('a hello in another protocol is told the game was updated', async () => {
  const { host } = hosted();
  const page = new PageSocket();
  host.open(page, '203.0.113.9');
  host.message(page, helloBytes('', PROTOCOL ^ 1));
  await settled();
  assert.deepEqual(page.closed, CLOSES.updated);
});

test('a message before the room answers the hello closes the socket as out of order', () => {
  const { host } = hosted(() => new Promise(() => undefined));
  const page = new PageSocket();
  host.open(page, '203.0.113.9');
  host.message(page, helloBytes('ticket'));
  host.message(page, inputsBytes([input(1)]));
  assert.deepEqual(page.closed, CLOSES.outOfOrder);
});

test('a ticket that signs in no one closes the socket', async () => {
  const { host } = hosted(() => Promise.resolve(null));
  assert.deepEqual((await joined(host)).closed, CLOSES.notSignedIn);
});

test('a sign-in that cannot be reached asks the page to try again soon', async () => {
  const { host } = hosted(() => Promise.reject(new Error('the accounts did not answer')));
  assert.deepEqual((await joined(host)).closed, CLOSES.signInDown);
});

test('one account plays once in a room: joining again closes its older socket', async () => {
  const { host, clock } = hosted();
  const older = await joined(host, '203.0.113.9', 'same');
  const newer = await joined(host, '198.51.100.7', 'same');
  clock.advance(34);
  assert.deepEqual([older.closed, newer.closed], [CLOSES.elsewhere, null]);
  assert.deepEqual(
    newer
      .snapshots()
      .at(-1)
      ?.bodies.map(({ player }) => player),
    [2],
  );
});

test("a trap as the older tab's player leaves fails the room, and the newer tab joins nothing", async () => {
  const door = openRoomDoor(ROOM_WASM);
  const trapping = {
    ...door,
    leave: () => {
      throw new WebAssembly.RuntimeError('unreachable');
    },
  };
  const { host, clock, restarts } = hosted(undefined, trapping);
  const older = await joined(host, '203.0.113.9', 'same');
  const newer = await joined(host, '198.51.100.7', 'same');
  assert.deepEqual([older.closed, newer.closed, newer.received.length], [CLOSES.elsewhere, CLOSES.failed, 0]);
  assert.equal(restarts.count, 1);
  assert.equal(clock.waiting, 0, 'no timer left');
});

test('a full room refuses plainly', async () => {
  const { host } = hosted();
  const pages = [];
  for (let joining = 0; joining < 17; joining++) pages.push(await joined(host, `203.0.113.${joining}`));
  assert.deepEqual(
    pages.map(({ closed }) => closed),
    [...Array<null>(16).fill(null), CLOSES.full],
  );
});

test('one address holds at most eight sockets waiting to sign in', async () => {
  const { host } = hosted();
  const waiting = Array.from({ length: WAITING_FROM_ONE + 1 }, () => new PageSocket());
  for (const page of waiting) host.open(page, 'one');
  assert.deepEqual(waiting.at(-1)?.closed, CLOSES.crowded);
  assert.equal((await joined(host, 'another')).closed, null, 'another address is taken');
  host.message(waiting[0] ?? new PageSocket(), helloBytes('plays'));
  await settled();
  assert.equal((await joined(host, 'one')).closed, null, 'one signed in leaves a place');
});

test('a socket gives its waiting place back however it stops waiting', async () => {
  const { host, clock } = hosted((ticket) => Promise.resolve(ticket === 'nobody' ? null : { account: ticket }));
  const opened = (count: number) =>
    Array.from({ length: count }, () => {
      const page = new PageSocket();
      host.open(page, 'one');
      return page;
    });
  const [plays, closes, garbles, nobody] = opened(WAITING_FROM_ONE);
  host.message(plays ?? new PageSocket(), helloBytes('plays'));
  host.closed(closes ?? new PageSocket());
  host.message(garbles ?? new PageSocket(), new Uint8Array([1, 2, 3]));
  host.message(nobody ?? new PageSocket(), helloBytes('nobody'));
  await settled();
  const more = opened(5);
  assert.deepEqual(
    more.map(({ closed }) => closed),
    [null, null, null, null, CLOSES.crowded],
    'four places back',
  );
  clock.advance(HELLO_WAIT_MS);
  assert.ok(
    opened(WAITING_FROM_ONE).every(({ closed }) => closed === null),
    'every place back after the deadline',
  );
});
