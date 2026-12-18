import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES } from './closes.ts';
import type { HandClock } from './clockForTests.ts';
import { hosted, joined, played } from './hostForTests.ts';
import { PageSocket, helloBytes, inputsBytes } from './pageForTests.ts';
import { PLACEHOLDER_AWAY_MS, type RoomHost } from './roomHost.ts';
import { openRoomDoor } from './roomDoor.ts';
import { ROOM_WASM } from './roomWasmForTests.ts';

/** A timer's step a little past one tick, so each fire runs one. */
const STEP_MS = 17;
const TICK_MS = 1000 / 60;

test("a room welcomes a player with their run's start, steps it by a page's inputs in order, and answers", async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  const { seed } = page.welcome();
  assert.deepEqual(page.read(), [{ welcome: { protocol: PROTOCOL, player: 1, tickHz: 60, saved: null, seed } }]);
  const inputs = played(host, page);
  for (let tick = 0; tick < 30; tick++) {
    inputs.send();
    clock.advance(STEP_MS);
  }
  const answers = page.answers();
  assert.deepEqual(
    answers.map(({ sequence }) => sequence),
    Array.from({ length: 15 }, (_answer, index) => 2 * index + 2),
    'each input taken on its own tick',
  );
  for (const { sequence, fingerprint } of answers) assert.equal(fingerprint, inputs.sent[sequence - 1]?.fingerprint);
  assert.equal(page.closed, null);
});

test("answers go out every other tick, at the room's rate", async () => {
  const { host, clock } = hosted();
  const page = await joined(host);
  for (let fire = 0; fire < 30; fire++) clock.advance(STEP_MS);
  assert.deepEqual(page.answers().length, 15);
  assert.ok(
    page.answers().every(({ sequence }) => sequence === 0),
    'a run not stepped yet',
  );
});

test('a timer that fires late runs six ticks at most, and the room lets the time past them go', async () => {
  const door = openRoomDoor(ROOM_WASM);
  const letGo: number[] = [];
  const counting = { ...door, letGo: (ticks: number) => (letGo.push(ticks), door.letGo(ticks)) };
  const { host, clock } = hosted(undefined, counting);
  const page = await joined(host);
  const inputs = played(host, page);
  for (let input = 0; input < 20; input++) inputs.send();
  clock.advance(1005);
  assert.deepEqual([page.answers().at(-1)?.sequence, letGo], [18, [54]], 'six ticks run, a second on the clock');
  clock.advance(STEP_MS);
  clock.advance(STEP_MS);
  assert.deepEqual([page.answers().at(-1)?.sequence, page.closed], [20, null]);
});

/** How many ticks the host's stall lasts: long enough that, counted as the page's, they would leave it a stall behind,
 *  and short enough that the inputs made in it, and the next, all wait. */
const STALLED = 28;

/** A page that plays a second, then `STALLED` ticks while its room's host is stalled, `early` of the inputs made in
 *  them reaching the host before its late timer fires and the rest after, then a second more: the last answer, and
 *  how many inputs the page sent that it had not taken. */
async function afterAHostStall(early: number) {
  const { host, clock } = hosted();
  const page = await joined(host);
  const inputs = played(host, page);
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
  const last = page.answers().at(-1);
  assert.equal(page.closed, null, 'each input stepped as its page stepped it');
  const acknowledged = last?.sequence ?? 0;
  assert.equal(last?.fingerprint, inputs.sent[acknowledged - 1]?.fingerprint);
  return { acknowledged, waiting: inputs.sent.length - acknowledged };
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
  assert.equal(next.welcome().player, 2);
  clock.advance(STEP_MS);
  assert.equal(next.answers().length, 0, 'tick 5, not a catch-up past the time no one played');
  clock.advance(STEP_MS);
  assert.equal(next.answers().length, 1, 'tick 6');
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

test('a socket that throws as it is sent to costs the other players no answer', async () => {
  const { host, clock } = hosted();
  const closing = await joined(host);
  const other = await joined(host, '198.51.100.7');
  closing.send = () => {
    throw new Error('closing');
  };
  for (let fire = 0; fire < 4; fire++) clock.advance(STEP_MS);
  assert.equal(other.answers().length, 2);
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
  const inputs = played(host, playing);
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
  const inputs = played(host, page);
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
  const repeated = played(host, repeats);
  repeated.send();
  const first = inputsBytes(repeated.sent);
  const inputs = played(host, playing);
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
