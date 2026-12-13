import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES } from './closes.ts';
import type { HandClock } from './clockForTests.ts';
import { hosted, joined } from './hostForTests.ts';
import { type PageInput, PageSocket, helloBytes, inputsBytes } from './pageForTests.ts';
import { PLACEHOLDER_AWAY_MS, type RoomHost } from './roomHost.ts';
import { openRoomDoor } from './roomDoor.ts';
import { ROOM_WASM } from './roomWasmForTests.ts';

/** A timer's step a little past one tick, so each fire runs one. */
const STEP_MS = 17;
const TICK_MS = 1000 / 60;

test('a room welcomes a player, takes the inputs a browser writes in order, and its snapshots read back', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  assert.deepEqual(page.read(), [{ welcome: { protocol: PROTOCOL, player: 1, tickHz: 60, snapshotEvery: 2 } }]);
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

/** A page's inputs pushing right, each message the newest eight. */
function pushing(host: RoomHost, page: PageSocket) {
  const sent: PageInput[] = [];
  return {
    sent,
    send: () => {
      sent.push({ sequence: sent.length + 1, seen: 0n, x: 1, y: 0 });
      host.message(page, inputsBytes(sent.slice(-8)));
    },
  };
}

test('a timer that fires late runs six ticks at most, and the room lets the time past them go', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  const inputs = pushing(host, page);
  for (let input = 0; input < 20; input++) inputs.send();
  clock.advance(1005);
  const late = page.snapshots().at(-1);
  assert.deepEqual([late?.tick, late?.acknowledged], [60n, 18], 'six ticks run, a second on the clock');
  clock.advance(STEP_MS);
  clock.advance(STEP_MS);
  assert.equal(page.snapshots().at(-1)?.tick, 62n);
});

/** How many ticks the host's stall lasts: long enough that, counted as the page's, they would leave it a stall behind,
 *  and short enough that the inputs made in it, and the next, all wait. */
const STALLED = 28;

/** A page that plays a second, then `STALLED` ticks while its room's host is stalled, `early` of the inputs made in
 *  them reaching the host before its late timer fires and the rest after, then a second more: the last snapshot's
 *  input taken, the page's body in it, and how many inputs the page sent that it had not taken. */
async function afterAHostStall(early: number) {
  const { host, clock } = hosted();
  const page = await joined(host);
  const inputs = pushing(host, page);
  const play = (ticks: number) => {
    for (let tick = 0; tick < ticks; tick++) {
      inputs.send();
      clock.advance(TICK_MS);
    }
  };
  play(60);
  for (let tick = 0; tick < early; tick++) inputs.send();
  clock.advance(STALLED * TICK_MS);
  for (let tick = early; tick < STALLED; tick++) inputs.send();
  play(60);
  const last = page.snapshots().at(-1);
  assert.equal(page.closed, null);
  const acknowledged = last?.acknowledged ?? 0;
  const x = last?.bodies.find((body) => body.player === 1)?.x;
  return { acknowledged, x, waiting: inputs.sent.length - acknowledged };
}

test("inputs made in a host's stall are all taken alike, whether its late timer or they come first", async () => {
  const inputsFirst = await afterAHostStall(STALLED);
  assert.ok(inputsFirst.waiting <= 1, `${inputsFirst.waiting} inputs still waiting`);
  for (const early of [0, 1]) assert.deepEqual(await afterAHostStall(early), inputsFirst, `${early} before the timer`);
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
    welcome: { protocol: PROTOCOL, player: 2, tickHz: 60, snapshotEvery: 2 },
  });
  clock.advance(STEP_MS);
  clock.advance(STEP_MS);
  assert.equal(next.snapshots().at(-1)?.tick, 6n, 'the clock went on from where it stood');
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

test('a player whose game sends nothing for a while is let go as away, and one that plays on is kept', async () => {
  const { host, clock } = hosted();
  const [away, playing] = [await joined(host), await joined(host)];
  const inputs = pushing(host, playing);
  const play = (millis: number) => {
    for (let fire = 0; fire < millis / STEP_MS; fire++) {
      inputs.send();
      clock.advance(STEP_MS);
    }
  };
  play(PLACEHOLDER_AWAY_MS - 100);
  assert.equal(away.closed, null, 'not before the time');
  play(200);
  assert.deepEqual(away.closed, CLOSES.away);
  assert.equal(playing.closed, null);
});

/** A page playing on the hand clock a tick at a time, sending its next new input on the ticks `sends` picks, counted
 *  from its join. */
function playing(host: RoomHost, clock: HandClock, page: PageSocket, sends: (tick: number) => boolean) {
  const inputs = pushing(host, page);
  let tick = 0;
  return (ticks: number) => {
    for (const end = tick + ticks; tick < end; tick++) {
      if (sends(tick)) inputs.send();
      clock.advance(TICK_MS);
    }
  };
}

/** The ticks in one away span. */
const AWAY_TICKS = (PLACEHOLDER_AWAY_MS / 1000) * 60;

test('a socket kept open with a new input every 25 seconds is let go as away when the span is up', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  const play = playing(host, clock, page, (tick) => tick % (25 * 60) === 0);
  play(AWAY_TICKS - 6);
  assert.equal(page.closed, null, 'not before the span');
  play(12);
  assert.deepEqual(page.closed, CLOSES.away);
});

test('a page that loses every other frame, sending a new input every other tick, is kept', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  playing(host, clock, page, (tick) => tick % 2 === 0)(3 * AWAY_TICKS);
  assert.equal(page.closed, null);
});

test('a page that stops sending is let go as away a span after its last input, as one hidden', async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  const tenSeconds = 10 * 60;
  const play = playing(host, clock, page, (tick) => tick < tenSeconds);
  play(tenSeconds + AWAY_TICKS - 6);
  assert.equal(page.closed, null, 'not before the span');
  play(12);
  assert.deepEqual(page.closed, CLOSES.away);
});

test('a player whose game sends only inputs the room has already, none, or a hello is let go as away', async () => {
  const { host, clock } = hosted();
  const [repeats, empties, hellos, playing] = [
    await joined(host, '203.0.113.1'),
    await joined(host, '203.0.113.2'),
    await joined(host, '203.0.113.3'),
    await joined(host, '203.0.113.4'),
  ];
  const first = inputsBytes([{ sequence: 1, seen: 0n, x: 0, y: 0 }]);
  host.message(repeats, first);
  const inputs = pushing(host, playing);
  const play = (millis: number) => {
    for (let fire = 0; fire < millis / STEP_MS; fire++) {
      inputs.send();
      // Once a second each: the same input again, an empty one, and a hello.
      if (fire % 60 === 0) {
        host.message(repeats, first);
        host.message(empties, inputsBytes([]));
        host.message(hellos, helloBytes(''));
      }
      clock.advance(STEP_MS);
    }
  };
  play(PLACEHOLDER_AWAY_MS - 100);
  assert.deepEqual([repeats.closed, empties.closed, hellos.closed], [null, null, null], 'not before the time');
  play(200);
  assert.deepEqual(
    [repeats.closed, empties.closed, hellos.closed, playing.closed],
    [CLOSES.away, CLOSES.away, CLOSES.away, null],
  );
});
