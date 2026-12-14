import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES } from './closes.ts';
import { hosted, joined, settled } from './hostForTests.ts';
import { PageSocket, helloBytes, inputsBytes } from './pageForTests.ts';
import { openRoomDoor } from './roomDoor.ts';
import { HELLO_WAIT_MS, JOINING_PER_NETWORK, PLACEHOLDER_PLACES_PER_NETWORK, SOCKETS_MOST } from './roomHost.ts';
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

test('a sign-in that never answers asks the page to try again soon when the five seconds to say hello pass', () => {
  const { host, clock } = hosted(() => new Promise(() => undefined));
  const page = new PageSocket();
  host.open(page, '203.0.113.9');
  host.message(page, helloBytes('ticket'));
  clock.advance(HELLO_WAIT_MS);
  assert.deepEqual(page.closed, CLOSES.signInDown);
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

test('a sign-in that cannot be reached asks the page to try again soon, and is logged', async (t) => {
  const logged = t.mock.method(console, 'error', () => undefined);
  const why = new Error('the accounts did not answer');
  const { host } = hosted(() => Promise.reject(why));
  assert.deepEqual((await joined(host)).closed, CLOSES.signInDown);
  assert.equal(logged.mock.callCount(), 1);
  assert.equal(logged.mock.calls[0]?.arguments.at(-1), why, 'with what threw');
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

test("a trap as the older tab's player leaves fails the room, logged once, and the newer tab joins nothing", async (t) => {
  const logged = t.mock.method(console, 'error', () => undefined);
  const door = openRoomDoor(ROOM_WASM);
  const trap = new WebAssembly.RuntimeError('unreachable');
  const trapping = {
    ...door,
    leave: () => {
      throw trap;
    },
  };
  const { host, clock, restarts } = hosted(undefined, trapping);
  const older = await joined(host, '203.0.113.9', 'same');
  const newer = await joined(host, '198.51.100.7', 'same');
  assert.deepEqual([older.closed, newer.closed, newer.received.length], [CLOSES.elsewhere, CLOSES.failed, 0]);
  assert.equal(restarts.count, 1);
  assert.equal(clock.waiting, 0, 'no timer left');
  assert.equal(logged.mock.callCount(), 1);
  assert.equal(logged.mock.calls[0]?.arguments.at(-1), trap, 'with what threw');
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

test('one network cannot fill a room: past its places, its next player is told it has too many', async () => {
  const { host } = hosted();
  const mine = [];
  for (let each = 0; each < PLACEHOLDER_PLACES_PER_NETWORK; each++) mine.push(await joined(host, 'one'));
  assert.ok(
    mine.every(({ closed, received }) => closed === null && received.length > 0),
    'each plays',
  );
  assert.deepEqual((await joined(host, 'one')).closed, CLOSES.crowded);
  assert.equal((await joined(host, 'another')).closed, null, 'another network plays');
  host.closed(mine[0] ?? new PageSocket());
  assert.equal((await joined(host, 'one')).closed, null, 'one that left gives its place back');
});

/** The accounts `count` players on network `one` sign in as. */
const accountsOf = (count: number) => Array.from({ length: count }, (_each, index) => `player-${index}`);

test('players on one network whose links dropped unseen take their own places back at once', async () => {
  const { host } = hosted();
  const accounts = accountsOf(PLACEHOLDER_PLACES_PER_NETWORK);
  const dropped = [];
  for (const account of accounts) dropped.push(await joined(host, 'one', account));
  const back = [];
  for (const account of accounts) back.push(await joined(host, 'one', account));
  assert.ok(
    back.every(({ closed, received }) => closed === null && received.length > 0),
    'each plays again',
  );
  assert.deepEqual(
    dropped.map(({ closed }) => closed),
    accounts.map(() => CLOSES.elsewhere),
  );
});

test("a second tab on a network whose places are taken takes its player's own place", async () => {
  const { host } = hosted();
  const [first, ...others] = accountsOf(PLACEHOLDER_PLACES_PER_NETWORK);
  const older = await joined(host, 'one', first);
  for (const account of others) await joined(host, 'one', account);
  const newer = await joined(host, 'one', first);
  assert.deepEqual([older.closed, newer.closed, newer.received.length], [CLOSES.elsewhere, null, 1]);
});

test('a player joining from a network whose places are taken is refused there, and plays on where they were', async () => {
  const { host } = hosted();
  const playing = await joined(host, 'two', 'moving');
  for (const account of accountsOf(PLACEHOLDER_PLACES_PER_NETWORK)) await joined(host, 'one', account);
  const moved = await joined(host, 'one', 'moving');
  assert.deepEqual([moved.closed, playing.closed], [CLOSES.crowded, null]);
});

test('one network holds a few sockets that do not play yet, apart from its places', () => {
  const { host } = hosted(() => new Promise(() => undefined));
  const opened = (network: string) => {
    const page = new PageSocket();
    host.open(page, network);
    return page;
  };
  const signing = Array.from({ length: JOINING_PER_NETWORK / 2 }, () => opened('one'));
  for (const page of signing) host.message(page, helloBytes('ticket'));
  const waiting = Array.from({ length: JOINING_PER_NETWORK / 2 }, () => opened('one'));
  assert.ok([...signing, ...waiting].every(({ closed }) => closed === null));
  assert.deepEqual(opened('one').closed, CLOSES.crowded, 'refused as it opens, before any sign-in');
  assert.equal(opened('another').closed, null, 'another network opens');
});

test("a socket gives back its network's count of sockets not playing yet however it goes, and as it plays", async () => {
  const { host, clock } = hosted((ticket) => Promise.resolve(ticket === 'nobody' ? null : { account: ticket }));
  const opened = (count: number) =>
    Array.from({ length: count }, () => {
      const page = new PageSocket();
      host.open(page, 'one');
      return page;
    });
  const [plays, closes, garbles, nobody] = opened(JOINING_PER_NETWORK);
  host.message(plays ?? new PageSocket(), helloBytes('plays'));
  host.closed(closes ?? new PageSocket());
  host.message(garbles ?? new PageSocket(), new Uint8Array([1, 2, 3]));
  host.message(nobody ?? new PageSocket(), helloBytes('nobody'));
  await settled();
  assert.equal(plays?.closed, null);
  assert.deepEqual(
    opened(5).map(({ closed }) => closed),
    [null, null, null, null, CLOSES.crowded],
    'four back',
  );
  clock.advance(HELLO_WAIT_MS);
  assert.deepEqual(
    opened(JOINING_PER_NETWORK + 1).map(({ closed }) => closed),
    [...Array<null>(JOINING_PER_NETWORK).fill(null), CLOSES.crowded],
    'those that never said hello give theirs back at the deadline, and the player holds none',
  );
});

test("sockets from many networks are refused as full past the room's most, and taken again once one goes", () => {
  const { host } = hosted();
  const pages = Array.from({ length: SOCKETS_MOST }, (_page, index) => {
    const page = new PageSocket();
    host.open(page, `network ${index}`);
    return page;
  });
  assert.ok(pages.every(({ closed }) => closed === null));
  const over = new PageSocket();
  host.open(over, 'one more');
  assert.deepEqual(over.closed, CLOSES.full);
  host.closed(pages[0] ?? new PageSocket());
  const again = new PageSocket();
  host.open(again, 'one more');
  assert.equal(again.closed, null);
});
