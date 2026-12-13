import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES } from './closes.ts';
import { hosted, joined } from './hostForTests.ts';
import { type PageInput, PageSocket, inputsBytes } from './pageForTests.ts';
import { openRoomDoor } from './roomDoor.ts';
import { ROOM_WASM } from './roomWasmForTests.ts';

/** A timer's step a little past one tick, so each fire runs one. */
const STEP_MS = 17;

test('a room welcomes a player, takes the inputs a browser writes in order, and its snapshots read back', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  assert.deepEqual(page.read(), [
    { welcome: { protocol: PROTOCOL, player: 1, tick: 0n, tickHz: 60, snapshotEvery: 2 } },
  ]);
  const sent: PageInput[] = [];
  for (let sequence = 1; sequence <= 30; sequence++) {
    // Pushed right, the newest eight sent each time, as a page on a lossy link sends them.
    sent.push({ sequence, seen: 0n, x: 1, y: 0 });
    host.message(page, inputsBytes(sent.slice(-8)));
    clock.advance(STEP_MS);
  }
  const snapshots = page.snapshots();
  assert.deepEqual(
    snapshots.map(({ acknowledged }) => acknowledged),
    snapshots.map(({ tick }) => Number(tick)),
    'each input taken on its own tick',
  );
  const across = snapshots.map(({ bodies }) => bodies.find((body) => body.player === 1)?.x ?? Number.NaN);
  assert.ok(
    across.every((x, index) => index === 0 || x > (across[index - 1] ?? 0)),
    `moved right each time: ${across.join(', ')}`,
  );
  assert.equal(page.closed, null);
});

test("snapshots go out every other tick, at the room's rate", async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  for (let fire = 0; fire < 30; fire++) clock.advance(STEP_MS);
  const ticks = page.snapshots().map(({ tick }) => tick);
  assert.deepEqual(
    ticks,
    Array.from({ length: 15 }, (_tick, index) => BigInt(2 * index + 2)),
  );
});

test('a timer that fires late catches up six ticks at most, and the time past them is let go', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  clock.advance(1000);
  assert.equal(page.snapshots().at(-1)?.tick, 6n);
  clock.advance(STEP_MS);
  clock.advance(STEP_MS);
  assert.equal(page.snapshots().at(-1)?.tick, 8n, 'not the 60 a second would hold');
});

test('the room stops ticking when its last player leaves, and its clock waits for the next', async () => {
  const { host, clock } = hosted();
  const first = await joined(host);
  for (let fire = 0; fire < 4; fire++) clock.advance(STEP_MS);
  host.closed(first);
  assert.equal(clock.waiting, 0, 'no timer left');
  clock.advance(10_000);
  const next = await joined(host);
  assert.deepEqual(next.read()[0], {
    welcome: { protocol: PROTOCOL, player: 2, tick: 4n, tickHz: 60, snapshotEvery: 2 },
  });
});

test('a trap in the room closes every socket with 1011 and asks to start over', async () => {
  const door = openRoomDoor(ROOM_WASM);
  const trapping = {
    ...door,
    tick: () => {
      throw new WebAssembly.RuntimeError('unreachable');
    },
  };
  const { host, clock, restarts } = hosted(undefined, trapping);
  const players = [await joined(host), await joined(host)];
  const waiting = new PageSocket();
  host.open(waiting, '198.51.100.7');
  clock.advance(STEP_MS);
  for (const page of [...players, waiting]) assert.deepEqual(page.closed, CLOSES.failed);
  assert.equal(restarts.count, 1);
  assert.equal(clock.waiting, 0, 'no timer left');
  const late = await joined(host);
  assert.deepEqual(late.closed, CLOSES.failed, 'a failed room takes no one');
});

test('a socket that throws as it is sent to costs the other players no snapshot', async () => {
  const { host, clock } = hosted();
  const closing = await joined(host);
  const other = await joined(host, '198.51.100.7');
  closing.send = () => {
    throw new Error('closing');
  };
  for (let fire = 0; fire < 4; fire++) clock.advance(STEP_MS);
  assert.equal(other.snapshots().length, 2);
});

test('a socket that throws as it is closed stops no other closing when the room fails', async () => {
  const door = openRoomDoor(ROOM_WASM);
  const trapping = {
    ...door,
    tick: () => {
      throw new WebAssembly.RuntimeError('unreachable');
    },
  };
  const { host, clock, restarts } = hosted(undefined, trapping);
  const closing = await joined(host);
  const other = await joined(host, '198.51.100.7');
  closing.close = () => {
    throw new Error('already closed');
  };
  clock.advance(STEP_MS);
  assert.deepEqual([other.closed, restarts.count], [CLOSES.failed, 1]);
});
