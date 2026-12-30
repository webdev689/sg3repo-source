import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Builder } from 'flatbuffers';
import { FromRoom, FromRoomBody, Welcome } from '../../../generated/messages/ts/from_room.ts';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { RUN } from '../../../shared/rooms/roomNames.ts';
import { MESSAGES_BURST } from '../../../shared/rooms/tokenBucket.ts';
import { WORDS, type Line } from '../platform/words.ts';
import type { Store } from '../platform/platform.ts';
import type { MissionOptions } from '../rules/mission.ts';
import { AccountLink } from './accounts.ts';
import { type Dial, type Heard, Unreached, dialOnline } from './channels.ts';
import { Connection, HELD_MS, QUIET_DROP_MS, UNHEARD_MOST, outcomeOf } from './connection.ts';

/** The settings the game's run is made with in these tests. */
const OPTIONS = { assist: true, story: false, steady: false };

/** A room's welcome, in `protocol`, with no file. */
function welcomeBytes(protocol = PROTOCOL): Uint8Array {
  const builder = new Builder(64);
  const welcome = Welcome.createWelcome(builder, protocol, 1, 60, 0, 2);
  FromRoom.finishFromRoomBuffer(builder, FromRoom.createFromRoom(builder, FromRoomBody.Welcome, welcome));
  return builder.asUint8Array().slice();
}

/** A connection over channels the test opens and closes by hand, on a clock it moves by hand. A dial, counted from 0,
 *  for which `instead` gives a promise answers with that instead. */
function connected(instead: (dial: number) => Promise<never> | null = () => null, online = false) {
  const clock = new HandClock();
  const channels: { heard: Heard; sent: number; closed: boolean; at: number; options: MissionOptions }[] = [];
  let dials = 0;
  let options = OPTIONS;
  const dial: Dial = (heard, dialled) => {
    const answer = instead(dials++);
    if (answer) return answer;
    const channel = { heard, sent: 0, closed: false, at: clock.now(), options: dialled };
    channels.push(channel);
    return Promise.resolve({ send: () => void channel.sent++, close: () => void (channel.closed = true) });
  };
  if (online) Object.assign(dial, { online: true });
  const said: (Line | null)[] = [];
  let outdated = 0;
  let ended = 0;
  const connection = new Connection(
    dial,
    {
      welcomed: () => undefined,
      stepped: () => undefined,
      options: () => options,
      said: (line, ends) => (said.push(line), (ended += ends ? 1 : 0)),
      outdated: () => outdated++,
    },
    clock,
  );
  const last = () => {
    const channel = channels.at(-1);
    assert.ok(channel, 'a channel was opened');
    return channel;
  };
  const setOptions = (now: MissionOptions) => void (options = now);
  return { clock, channels, connection, said, last, setOptions, outdated: () => outdated, ended: () => ended };
}

/** Lets the dial's promise answer. */
const settled = () => new Promise((resolve) => setImmediate(resolve));

/** Moves the clock on by `seconds`, a second at a time, letting each dial answer. */
async function wait(clock: HandClock, seconds: number): Promise<void> {
  for (let second = 0; second < seconds; second++) {
    clock.advance(1000);
    await settled();
  }
}

test('nothing is sent before the room welcomes the player', async () => {
  const { connection, last } = connected();
  await settled();
  connection.send(new Uint8Array(1));
  assert.equal(last().sent, 0);
  last().heard.message(welcomeBytes());
  connection.send(new Uint8Array(1));
  assert.equal(last().sent, 1);
});

test('a room lost is joined again after 1, 2, 4 and 8 seconds, then every 15, and the player is told', async () => {
  const { clock, channels, said, last } = connected();
  await settled();
  const waits: number[] = [];
  for (let tries = 0; tries < 6; tries++) {
    const [lostAt, opened] = [clock.now(), channels.length];
    last().heard.closed(1006, '');
    while (channels.length === opened) await wait(clock, 1);
    waits.push((clock.now() - lostAt) / 1000);
  }
  assert.deepEqual(waits, [1, 2, 4, 8, 15, 15]);
  assert.equal(said[0], 'rejoining');
});

test('the waits start over once a join has held a minute', async () => {
  const { clock, channels, last } = connected();
  await settled();
  for (let tries = 0; tries < 3; tries++) {
    last().heard.closed(1006, '');
    await wait(clock, 8);
  }
  last().heard.message(welcomeBytes());
  for (let second = 0; second < HELD_MS / 1000; second++) {
    // The room speaks now and then, so the join is not let go as quiet.
    last().heard.message(new Uint8Array(1));
    await wait(clock, 1);
  }
  const before = channels.length;
  last().heard.closed(1006, '');
  await wait(clock, 1);
  assert.equal(channels.length, before + 1, 'joined again after a second, the first wait');
});

test('a player in the room in another tab, a room that does not exist or load, or a page that broke the rules is not rejoined', async () => {
  for (const close of [CLOSES.elsewhere, CLOSES.unknownRoom, CLOSES.notLoaded, CLOSES.outOfOrder, CLOSES.tooBig]) {
    const { clock, channels, said, last, ended } = connected();
    await settled();
    last().heard.message(welcomeBytes());
    last().heard.closed(close.code, close.reason);
    await wait(clock, 60);
    assert.equal(channels.length, 1, close.reason);
    assert.equal(WORDS[said.at(-1) ?? 'faulted'], close.reason, 'the player reads why, as the rooms say it');
    assert.equal(ended(), 1, 'and the game is told nothing more of its play is kept');
  }
});

test('a room on another build sends the page to reload, by its close or by its welcome, and is not rejoined', async () => {
  for (const turnedAway of [
    (heard: Heard) => heard.closed(CLOSES.updated.code, CLOSES.updated.reason),
    (heard: Heard) => heard.message(welcomeBytes(PROTOCOL ^ 1)),
  ]) {
    const { clock, channels, last, outdated, connection } = connected();
    await settled();
    turnedAway(last().heard);
    await wait(clock, 30);
    assert.equal(outdated(), 1);
    assert.equal(channels.length, 1);
    assert.equal(connection.canSend, false);
  }
});

test('a room that says nothing for five seconds is let go and joined again', async () => {
  const { clock, channels, said, last } = connected();
  await settled();
  last().heard.message(welcomeBytes());
  await wait(clock, QUIET_DROP_MS / 1000 - 1);
  assert.equal(last().closed, false);
  clock.advance(1000);
  assert.equal(last().closed, true);
  assert.deepEqual(said, [null, 'rejoining']);
  await wait(clock, 1);
  assert.equal(channels.length, 2);
});

test('a room that let the player go as away is joined again once they play, and not before', async () => {
  const { clock, channels, connection, said, last } = connected();
  await settled();
  last().heard.message(welcomeBytes());
  last().heard.closed(CLOSES.away.code, CLOSES.away.reason);
  await wait(clock, 120);
  assert.equal(channels.length, 1, 'no join, and no ticket spent, while the game plays nothing');
  assert.deepEqual(said, [null, 'away']);
  connection.played();
  connection.played();
  await settled();
  assert.equal(channels.length, 2, 'joined again once');
  assert.deepEqual(said, [null, 'away', 'rejoining']);
});

test('online, a first join that fails is tried again, though the game plays no tick before its first welcome', async () => {
  const clock = new HandClock();
  let dials = 0;
  const dial = Object.assign(
    (() => {
      dials++;
      return Promise.reject(new Unreached('signInDown'));
    }) as Dial,
    { online: true },
  );
  const told = {
    welcomed: () => undefined,
    stepped: () => undefined,
    options: () => OPTIONS,
    said: () => undefined,
    outdated: () => undefined,
  };
  new Connection(dial, told, clock);
  await settled();
  await wait(clock, 3);
  assert.equal(dials, 3, 'joined again after 1 and 2 seconds');
});

test('accounts that refuse too many tries are not asked again before the wait they name', async () => {
  const refused = () => Promise.reject(new Unreached('tooManyTries', 60_000));
  const { clock, channels, said } = connected((dial) => (dial === 0 ? refused() : null));
  await settled();
  assert.deepEqual(said, ['tooManyTries']);
  await wait(clock, 59);
  assert.equal(channels.length, 0, 'not before the wait');
  await wait(clock, 1);
  assert.equal(channels.length, 1);
});

test('the network back joins a lost room at once, but not before a wait the accounts named', async () => {
  const { clock, channels, connection, last } = connected();
  await settled();
  for (let tries = 0; tries < 4; tries++) {
    last().heard.closed(1006, '');
    await wait(clock, 8);
  }
  const opened = channels.length;
  last().heard.closed(1006, '');
  connection.networkBack();
  await settled();
  assert.equal(channels.length, opened + 1, 'joined at once, not after 15 seconds');
  connection.networkBack();
  await settled();
  assert.equal(channels.length, opened + 1, 'a room still held is not joined again');

  const refused = () => Promise.reject(new Unreached('tooManyTries', 60_000));
  const named = connected((dial) => (dial === 0 ? refused() : null));
  await settled();
  named.connection.networkBack();
  await settled();
  assert.equal(named.channels.length, 0, 'the named wait holds');
});

test('a socket opened that never answers is let go after five seconds and tried again', async () => {
  const { clock, channels, said } = connected();
  await settled();
  await wait(clock, QUIET_DROP_MS / 1000 - 1);
  assert.deepEqual(said, []);
  clock.advance(1000);
  assert.deepEqual(said, ['rejoining']);
  await wait(clock, 1);
  assert.equal(channels.length, 2);
});

test('a sign-in that hangs is given its own time, and the player reads that sign-in is not answering', async () => {
  // An ask that never answers: Node lets the abort's timer go unwaited for, so a timer holds the test open.
  const silent = ((_url: string, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      const holding = setTimeout(() => undefined, 1000);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(holding);
        reject(new DOMException('late', 'TimeoutError'));
      });
    })) as typeof fetch;
  const store: Store = { read: () => Promise.resolve(undefined), keep: () => Promise.resolve() };
  const accounts = new AccountLink('http://127.0.0.1:8788', store, silent, 50);
  const dial = dialOnline(
    'ws://127.0.0.1:8787',
    RUN,
    accounts,
    () => 0,
    () => assert.fail('no socket before a ticket'),
  );
  const clock = new HandClock();
  const said: (Line | null)[] = [];
  const told = {
    welcomed: () => undefined,
    stepped: () => undefined,
    options: () => OPTIONS,
    outdated: () => undefined,
  };
  new Connection(dial, { ...told, said: (line) => said.push(line) }, clock);
  clock.advance(QUIET_DROP_MS + 1);
  await settled();
  assert.deepEqual(said, [], 'the room is not taken for lost while the ticket is asked for');
  while (said.length === 0) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(said, ['signInDown']);
});

test('a player whose own network is down reads that the room was lost, not that sign-in is not answering', async () => {
  // A fetch that reaches no one fails at once, as the browser's does with the network down.
  const unreached = (() => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch;
  const store: Store = { read: () => Promise.resolve(undefined), keep: () => Promise.resolve() };
  const accounts = new AccountLink('http://127.0.0.1:8788', store, unreached);
  const dial = dialOnline(
    'ws://127.0.0.1:8787',
    RUN,
    accounts,
    () => 0,
    () => assert.fail('no socket before a ticket'),
  );
  const said: (Line | null)[] = [];
  const told = {
    welcomed: () => undefined,
    stepped: () => undefined,
    options: () => OPTIONS,
    outdated: () => undefined,
  };
  new Connection(dial, { ...told, said: (line) => said.push(line) }, new HandClock());
  await settled();
  assert.deepEqual(said, ['rejoining']);
});

test('a join that fails for a reason no one foresaw is logged, and joined again', async () => {
  const broken: Store = { read: () => Promise.reject(new RangeError('a fault')), keep: () => Promise.resolve() };
  const accounts = new AccountLink('http://127.0.0.1:8788', broken, () => assert.fail('no ask'));
  const dial = dialOnline(
    'ws://127.0.0.1:8787',
    RUN,
    accounts,
    () => 0,
    () => assert.fail('no socket before a ticket'),
  );
  const said: (Line | null)[] = [];
  const logged: unknown[][] = [];
  const before = console.error;
  console.error = (...error: unknown[]) => void logged.push(error);
  try {
    const told = {
      welcomed: () => undefined,
      stepped: () => undefined,
      options: () => OPTIONS,
      outdated: () => undefined,
    };
    new Connection(dial, { ...told, said: (line) => said.push(line) }, new HandClock());
    await settled();
  } finally {
    console.error = before;
  }
  assert.deepEqual(said, ['rejoining']);
  assert.equal(logged.length, 1);
  assert.ok(
    logged[0]?.some((part) => part instanceof RangeError),
    'the error itself is logged',
  );
});

test('the game sends on through a hiccup in the link, as many inputs as the room takes in one bunch', () => {
  assert.ok(UNHEARD_MOST >= 1.5 * 60, 'a second and a half of ticks');
  assert.ok(UNHEARD_MOST < MESSAGES_BURST, 'and no bunch the room would take for a flood');
});

test('past the most inputs sent with no word from the room, the game waits for it before sending more', async () => {
  const { connection, last } = connected();
  await settled();
  last().heard.message(welcomeBytes());
  for (let input = 0; input < UNHEARD_MOST + 5; input++) connection.send(new Uint8Array(1));
  assert.equal(last().sent, UNHEARD_MOST);
  assert.equal(connection.canSend, false);
  last().heard.message(new Uint8Array(1));
  assert.equal(connection.canSend, true);
});

test('a close is read by its code and words; one the table does not name is a dropped network, joined again', () => {
  assert.equal(outcomeOf(CLOSES.full.code, CLOSES.full.reason).line, 'roomFull');
  assert.equal(outcomeOf(CLOSES.crowded.code, CLOSES.crowded.reason).line, 'crowded');
  assert.deepEqual(outcomeOf(1008, 'words from another build'), { next: 'stop', line: 'unreadable' });
  assert.deepEqual(outcomeOf(1006, ''), { next: 'rejoin', line: 'rejoining' });
});

test('a leave closes the channel and nothing is tried again', async () => {
  const { clock, channels, connection, last } = connected();
  await settled();
  connection.close();
  assert.equal(last().closed, true);
  last().heard.closed(1000, '');
  await wait(clock, 30);
  assert.equal(channels.length, 1);
});

test('a room that disagreed with the page is joined again at once, and one that disagrees again soon after a wait', async () => {
  const { clock, channels, said, last } = connected();
  await settled();
  last().heard.message(welcomeBytes());
  last().heard.closed(CLOSES.disagreed.code, CLOSES.disagreed.reason);
  clock.advance(0);
  await settled();
  assert.equal(channels.length, 2, 'joined again at once');
  assert.equal(WORDS[said.at(-1) ?? 'faulted'], CLOSES.disagreed.reason, 'the player reads why, as the rooms say it');
  last().heard.message(welcomeBytes());
  last().heard.closed(CLOSES.disagreed.code, CLOSES.disagreed.reason);
  await wait(clock, 1);
  assert.equal(channels.length, 2, 'not at once again');
  await wait(clock, 1);
  assert.equal(channels.length, 3, 'but after the waits that grow');
});

test('joining again on purpose leaves the room and joins it at once, and tells the player of no lost room', async () => {
  const { channels, connection, said, last, setOptions } = connected();
  await settled();
  last().heard.message(welcomeBytes());
  const left = last();
  setOptions({ assist: false, story: true, steady: true });
  connection.joinAgain();
  await settled();
  assert.equal(left.closed, true);
  assert.equal(channels.length, 2);
  assert.deepEqual(
    channels.map(({ options }) => options),
    [OPTIONS, { assist: false, story: true, steady: true }],
    'with the settings the run has now',
  );
  assert.deepEqual(said, [null]);
  left.heard.closed(1000, '');
  assert.equal(channels.length, 2, 'what the room left says is no news');
  last().heard.closed(1006, '');
  assert.deepEqual(said, [null, 'rejoining'], 'one lost on the way back is told of');
  connection.joinAgain('disagreed');
  assert.deepEqual(said, [null, 'rejoining', 'disagreed'], 'and so is a reason the player is to know');
});

test('a room the game cannot reach once joined is lost and joined again; before the welcome, nothing is lost', async () => {
  const { clock, channels, connection, said, last } = connected();
  await settled();
  connection.lose();
  assert.deepEqual([last().closed, said], [false, []]);
  last().heard.message(welcomeBytes());
  connection.lose();
  assert.equal(last().closed, true);
  await wait(clock, 1);
  assert.equal(channels.length, 2);
  assert.deepEqual(said, [null, 'rejoining']);
});

for (const online of [false, true])
  test(`${online ? 'online' : 'alone'}, a page held up hears what waits for it before it takes the room for lost`, async () => {
    const { clock, last, channels, said } = connected(undefined, online);
    await settled();
    last().heard.message(welcomeBytes());
    // The game's thread makes a landing's ground, or a cold GPU pipeline, for longer than a room may be quiet.
    clock.advance(QUIET_DROP_MS + 2200);
    assert.equal(last().closed, false);
    last().heard.message(welcomeBytes());
    await wait(clock, QUIET_DROP_MS / 1000 - 1);
    assert.deepEqual([last().closed, channels.length], [false, 1]);
    assert.ok(!said.includes('rejoining'));
    await wait(clock, 1);
    assert.equal(last().closed, true, 'a room that says nothing to a page that listens is lost all the same');
    assert.equal(said.at(-1), 'rejoining');
  });

for (const online of [false, true]) {
  const mode = online ? 'online' : 'alone';

  test(`${mode}, silence expires at the deadline from the last message`, async () => {
    const { clock, last, said } = connected(undefined, online);
    await settled();
    clock.advance(QUIET_DROP_MS - 1);
    assert.equal(last().closed, false);
    last().heard.message(welcomeBytes());
    clock.advance(QUIET_DROP_MS - 1);
    assert.equal(last().closed, false);
    clock.advance(1);
    assert.equal(last().closed, true);
    assert.deepEqual(said, [null, 'rejoining']);
  });

  test(`${mode}, a late deadline grants a silent channel only one second to drain`, async () => {
    for (const welcomed of [false, true]) {
      const { clock, last, said, channels } = connected(undefined, online);
      await settled();
      if (welcomed) last().heard.message(welcomeBytes());
      clock.advance(QUIET_DROP_MS + 2200);
      clock.advance(999);
      assert.equal(last().closed, false);
      clock.advance(1);
      assert.equal(last().closed, true);
      assert.deepEqual(said, welcomed ? [null, 'rejoining'] : ['rejoining']);
      clock.advance(1000);
      await settled();
      assert.equal(channels.length, 2);
    }
  });

  test(`${mode}, even the final second may stall with a queued reply`, async () => {
    const { clock, last, said } = connected(undefined, online);
    await settled();
    last().heard.message(welcomeBytes());
    await wait(clock, 4);
    clock.advance(3200);
    assert.equal(last().closed, false);
    last().heard.message(welcomeBytes());
    clock.advance(QUIET_DROP_MS - 1);
    assert.equal(last().closed, false);
    assert.deepEqual(said, [null, null]);
    clock.advance(1);
    assert.equal(last().closed, true);
  });
}

test('an overdue grace expires once, and a hidden online player waits to play before redialling', async () => {
  const { clock, last, connection, channels, said } = connected(undefined, true);
  await settled();
  last().heard.message(welcomeBytes());
  connection.played();
  clock.advance(60_000);
  assert.equal(last().closed, false);
  clock.advance(60_000);
  assert.equal(last().closed, true);
  assert.deepEqual(said, [null, 'rejoining']);
  clock.advance(60_000);
  assert.equal(channels.length, 1);
  connection.played();
  connection.played();
  await settled();
  assert.equal(channels.length, 2);
});

test('a deliberate room change cancels the old grace and leaves the new deadline intact', async () => {
  const { clock, last, connection, said } = connected(undefined, true);
  await settled();
  const old = last();
  old.heard.message(welcomeBytes());
  clock.advance(7200);
  connection.joinAgain();
  await settled();
  old.heard.message(welcomeBytes());
  old.heard.closed(1006, '');
  clock.advance(1000);
  assert.deepEqual(said, [null]);
  assert.equal(last().closed, false);
  clock.advance(QUIET_DROP_MS - 1000);
  assert.equal(last().closed, true);
  assert.deepEqual(said, [null, 'rejoining']);
});

test('a resumed frame checks the deadline even when the timer is still throttled', async () => {
  const { clock, last, connection, said } = connected(undefined, true);
  await settled();
  last().heard.message(welcomeBytes());
  connection.played();
  // Simulate two frames before the timer queue is allowed to run.
  clock.now = () => 60_000;
  connection.played();
  assert.equal(last().closed, false);
  clock.now = () => 61_000;
  connection.played();
  assert.equal(last().closed, true);
  assert.deepEqual(said, [null, 'rejoining']);
  assert.equal(clock.waiting, 1, 'only the retry remains');
});

for (const refusal of ['tooManyTries', 'tooManyNewPlayers'] as const)
  test(`payment and network recovery both honor ${refusal} until the named retry`, async () => {
    const { connection, clock, last, channels, said } = connected(
      (dial) => (dial === 1 ? Promise.reject(new Unreached(refusal, 60_000)) : null),
      true,
    );
    await settled();
    last().heard.message(welcomeBytes());
    last().heard.closed(1006, '');
    await wait(clock, 1);
    clock.advance(100);
    connection.joinAgain();
    connection.networkBack();
    clock.advance(59_899);
    connection.joinAgain();
    assert.equal(channels.length, 1);
    assert.deepEqual(said, [null, 'rejoining', refusal]);
    connection.played();
    clock.advance(1);
    await settled();
    assert.equal(channels.length, 2);
    assert.equal(last().at, 61_000);
    last().heard.message(welcomeBytes());
    assert.equal(said.at(-1), null);
    assert.equal(clock.waiting, 1);
  });

test('normal traffic uses one quiet timer and closing cancels it', async () => {
  const { connection, clock, last } = connected(undefined, true);
  await settled();
  for (let count = 0; count < 300; count++) {
    clock.advance(33);
    last().heard.message(welcomeBytes());
    assert.equal(clock.waiting, 1);
    assert.equal(connection.canSend, true);
  }
  connection.close();
  assert.equal(clock.waiting, 0);
});
