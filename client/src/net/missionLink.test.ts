import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ByteBuffer } from 'flatbuffers';
import { Inputs, ToRoom, ToRoomBody } from '../../../generated/messages/ts/to_room.ts';
import type { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { channelInto, hosted, settled } from '../../../shared/rooms/hostForTests.ts';
import type { RoomHost } from '../../../shared/rooms/roomHost.ts';
import { MISSION_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import type { Line } from '../platform/words.ts';
import type { MissionInput } from '../rules/input.ts';
import { type Mission, type MissionOptions, missionFrom } from '../rules/mission.ts';
import type { Channel, Dial, Heard } from './channels.ts';
import { UNHEARD_MOST } from './connection.ts';
import { type MissionStart, openMissionLink } from './missionLink.ts';
import { helloBytes } from './wire.ts';

const OPTIONS: MissionOptions = { assist: false, story: false, steady: false };
/** A file a run resumes at the breach. */
const AT_THE_BREACH = '{"version":3,"alias":"Returned","save":"breach","starter":"Dorset"}';

/** What a pilot does now: begins at the title, takes an alias at the account form, and walks on elsewhere. */
function piloted(mission: Mission): MissionInput {
  const step = mission.state()?.step;
  if (step === 'title') return { acts: ['begin'] };
  if (step === 'account') return { acts: [{ account: 'Kestrel' }] };
  return { x: 1, z: 0.5, look: [0.25, -0.1] };
}

/** A dial into `host`, online, saying hello as `who.account` (which the test may change) with the settings the link
 *  asks for; `through` stands between the channel and what the page sends. */
function dialInto(host: RoomHost, who: { account: string }, through = (channel: Channel) => channel) {
  const [heard, channels, dialled] = [[] as Heard[], [] as Channel[], [] as MissionOptions[]];
  const dial: Dial = Object.assign(
    (hearing: Heard, options: MissionOptions) => {
      heard.push(hearing);
      dialled.push(options);
      channels.push(through(channelInto(host, hearing, helloBytes(who.account, options))));
      return Promise.resolve(channels.at(-1) as Channel);
    },
    { online: true },
  );
  return { dial, heard, channels, dialled };
}

/** A page playing the mission in `host` as `account`, as the game does: its own run, made anew from each start the
 *  link hears with the settings that start names, stepped a tick before the link hears its input. */
function player(host: RoomHost, clock: HandClock, account = 'mover', dialled = dialInto(host, { account })) {
  const said: (Line | null)[] = [];
  const link = openMissionLink(dialled.dial, OPTIONS, { line: (line) => said.push(line), outdated: () => {} }, clock);
  const [mission, starts] = [missionFrom(MISSION_WASM), [] as MissionStart[]];
  link.onStart((start) => {
    starts.push(start);
    mission.make(start.saved === null ? null : JSON.parse(start.saved), start.options, start.seed);
  });
  /** Plays a tick with `input`, telling the link a fingerprint unlike the run's when `astray`. */
  const tick = (input = piloted(mission), astray = false) => {
    if (mission.state() !== null) {
      mission.tick(input);
      mission.events();
    }
    link.ticked(input, mission.fingerprint() ^ (astray ? 1n : 0n));
  };
  return { link, mission, said, starts, tick, ...dialled };
}

type Player = ReturnType<typeof player>;

/** Plays `ticks` room ticks, each page playing one as its pilot does. */
async function play(clock: HandClock, ticks: number, players: Player[]) {
  for (let tick = 0; tick < ticks; tick++) {
    for (const each of players) each.tick();
    clock.advance(1000 / 60);
    await settled();
  }
}

/** Moves the clock on by `seconds` while the game is hidden: no frames, so no ticks played. */
async function hidden(clock: HandClock, seconds: number): Promise<void> {
  for (let second = 0; second < seconds; second++) {
    clock.advance(1000);
    await settled();
  }
}

test('each player plays their own run, which the room steps alike and answers for within a tick or two', async () => {
  const { host, clock } = hosted();
  const [mover, watcher] = [player(host, clock, 'mover'), player(host, clock, 'watcher')];
  await play(clock, 300, [mover, watcher]);
  assert.deepEqual([mover.said, watcher.said], [[null], [null]], 'neither closed as their run came out otherwise');
  assert.deepEqual([mover.starts.length, watcher.starts.length], [1, 1]);
  assert.notEqual(mover.starts[0]?.seed, watcher.starts[0]?.seed, 'each run seeded its own');
  assert.equal(mover.mission.profile()?.alias, 'Kestrel', 'played past the account form');
  const { lagMs } = mover.link.measured;
  assert.ok(lagMs > 0 && lagMs < 50, `answered ${lagMs} ms after`);
});

test('over a link that is late, each input crosses once and in order, and the run is never closed', async () => {
  const { host, clock } = hosted();
  const [late, crossed] = [50, [] as number[]];
  const into = dialInto(host, { account: 'mover' }, (channel) => ({
    send: (bytes) => {
      const message = ToRoom.getRootAsToRoom(new ByteBuffer(bytes));
      const sent = message.bodyType() === ToRoomBody.Inputs ? (message.body(new Inputs()) as Inputs) : null;
      for (let nth = 0; nth < (sent?.inputsLength() ?? 0); nth++) crossed.push(sent!.inputs(nth)!.sequence());
      clock.after(late, () => channel.send(bytes));
    },
    close: () => channel.close(),
  }));
  const dial: Dial = Object.assign(
    (hearing: Heard, options: MissionOptions) =>
      into.dial({ ...hearing, message: (bytes) => clock.after(late, () => hearing.message(bytes)) }, options),
    { online: true },
  );
  const mover = player(host, clock, 'mover', { ...into, dial });
  await play(clock, 300, [mover]);
  assert.ok(crossed.length > 280, `${crossed.length} inputs`);
  assert.deepEqual(
    crossed,
    crossed.map((_sequence, nth) => nth + 1),
  );
  assert.deepEqual([mover.said, mover.starts.length], [[null], 1]);
});

test('a start heard before the page asks for it is told at once', async () => {
  const { host, clock } = hosted();
  const { dial } = dialInto(host, { account: 'mover' });
  const link = openMissionLink(dial, OPTIONS, { line: () => undefined, outdated: () => undefined }, clock);
  await settled();
  const starts: MissionStart[] = [];
  link.onStart((start) => starts.push(start));
  assert.deepEqual(
    starts.map(({ saved }) => saved),
    [null],
  );
});

test('a join after a lost one starts afresh, from the start the room heard, its inputs numbered from 1', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock);
  await play(clock, 30, [mover]);
  mover.channels[0]?.close();
  mover.heard[0]?.closed(1006, '');
  await play(clock, 90, [mover]);
  assert.equal(mover.channels.length, 2, 'joined again');
  await play(clock, 30, [mover]);
  assert.equal(mover.starts.length, 2, 'the new start heard');
  assert.deepEqual(mover.said, [null, 'rejoining', null], 'and none of its inputs turned away or apart');
});

test("a page whose run came out otherwise is let go, joins again at once, and plays on from the room's file", async () => {
  const { host, clock, saves } = hosted();
  const mover = player(host, clock);
  while (!saves.files.has('mover')) await play(clock, 1, [mover]);
  await play(clock, 10, [mover]);
  mover.tick(undefined, true);
  for (let tick = 0; tick < 10 && mover.said.length < 3; tick++) await play(clock, 1, [mover]);
  assert.deepEqual(mover.said, [null, 'disagreed', null], 'joined again within a tick or two of the close');
  assert.match(mover.starts[1]?.saved ?? '', /"alias":"Kestrel"/);
  await play(clock, 120, [mover]);
  assert.deepEqual(mover.said, [null, 'disagreed', null], 'and plays on alike');
});

test("signing in to another account joins again at once, from that account's file", async () => {
  const { host, clock, saves } = hosted();
  saves.files.set('returning', AT_THE_BREACH);
  const who = { account: 'guest' };
  const mover = player(host, clock, 'guest', dialInto(host, who));
  await play(clock, 30, [mover]);
  who.account = 'returning';
  mover.link.rejoin();
  await play(clock, 2, [mover]);
  assert.equal(mover.channels.length, 2);
  assert.deepEqual(
    mover.starts.map(({ saved }) => saved),
    [null, AT_THE_BREACH],
  );
  await play(clock, 120, [mover]);
  assert.deepEqual(mover.said, [null, null], 'and plays on alike, with no lost room to tell of');
});

test('the settings an act changes are the ones the next join makes the run with', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock);
  await play(clock, 30, [mover]);
  const steadier = { assist: true, story: false, steady: true };
  mover.tick({ acts: [{ options: steadier }] });
  mover.link.rejoin();
  await play(clock, 120, [mover]);
  assert.deepEqual(mover.dialled, [OPTIONS, steadier]);
  assert.deepEqual(mover.mission.state()?.options, steadier, 'the page made its run with them');
  assert.deepEqual(mover.said, [null, null], 'as the room made its own');
});

test('settings changed while a join is under way leave the run with those the join carried, as the room has it', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock);
  await play(clock, 30, [mover]);
  mover.link.rejoin();
  const steadier = { assist: true, story: false, steady: true };
  mover.tick({ acts: [{ options: steadier }] });
  await play(clock, 120, [mover]);
  assert.deepEqual(mover.starts.at(-1)?.options, OPTIONS);
  assert.ok(!mover.said.includes('disagreed'), 'the two runs alike');
});

test('what a network held back for a moment while the room was still heard goes through at once, and is taken', async () => {
  const { host, clock } = hosted();
  let holding = false;
  const held: Uint8Array<ArrayBuffer>[] = [];
  let through: Channel | null = null;
  const holder = (channel: Channel): Channel => {
    through = channel;
    return { send: (bytes) => (holding ? held.push(bytes) : channel.send(bytes)), close: () => channel.close() };
  };
  const mover = player(host, clock, 'mover', dialInto(host, { account: 'mover' }, holder));
  await play(clock, 30, [mover]);
  holding = true;
  await play(clock, 15, [mover]);
  holding = false;
  for (const bytes of held) (through as Channel | null)?.send(bytes);
  await play(clock, 120, [mover]);
  assert.equal(held.length, 15);
  assert.deepEqual(mover.said, [null], 'none turned away, and the runs alike');
});

test('a link that stalls for a second and a half in play is caught up, and the run plays on', async () => {
  const { host, clock } = hosted();
  const [toPage, toRoom] = [[] as (() => void)[], [] as (() => void)[]];
  let stalled = false;
  const dialled = dialInto(host, { account: 'mover' });
  const dial: Dial = Object.assign(
    async (hearing: Heard, options: MissionOptions) => {
      const heard: Heard = {
        message: (bytes) => (stalled ? void toPage.push(() => hearing.message(bytes)) : hearing.message(bytes)),
        closed: (code, reason) => hearing.closed(code, reason),
      };
      const channel = await dialled.dial(heard, options);
      const send = (bytes: Uint8Array<ArrayBuffer>) =>
        stalled ? void toRoom.push(() => channel.send(bytes)) : channel.send(bytes);
      return { send, close: () => channel.close() };
    },
    { online: true },
  );
  const mover = player(host, clock, 'mover', { ...dialled, dial });
  await play(clock, 30, [mover]);
  stalled = true;
  await play(clock, 90, [mover]);
  stalled = false;
  for (const held of [...toPage, ...toRoom]) held();
  await play(clock, 120, [mover]);
  assert.deepEqual([mover.said, mover.starts.length], [[null], 1], 'never let go, nor sent back to its file');
});

test('a room unheard for more inputs than it takes at once is taken for lost, and joined again', async () => {
  const { host, clock } = hosted();
  let deaf = false;
  const muffled = (hearing: Heard): Heard => ({
    message: (bytes) => {
      if (!deaf) hearing.message(bytes);
    },
    closed: (code, reason) => hearing.closed(code, reason),
  });
  const dialled = dialInto(host, { account: 'mover' });
  const dial: Dial = Object.assign(
    (hearing: Heard, options: MissionOptions) => dialled.dial(muffled(hearing), options),
    {
      online: true,
    },
  );
  const mover = player(host, clock, 'mover', { ...dialled, dial });
  await play(clock, 30, [mover]);
  deaf = true;
  await play(clock, UNHEARD_MOST + 1, [mover]);
  assert.deepEqual(mover.said, [null, 'rejoining'], 'lost before the room is quiet for five seconds');
  deaf = false;
  await play(clock, 90, [mover]);
  assert.deepEqual([mover.channels.length, mover.said.at(-1)], [2, null]);
});

test('a run paused online past the time away plays its ticks on, which stand it still: the room keeps it, alike', async () => {
  const { host, clock, saves } = hosted();
  saves.files.set('mover', AT_THE_BREACH);
  const mover = player(host, clock);
  while (mover.mission.state()?.step !== 'breach') await play(clock, 1, [mover]);
  mover.tick({ acts: ['pause'] });
  const paused = mover.mission.fingerprint();
  await play(clock, 40 * 60, [mover]);
  assert.equal(mover.mission.state()?.paused, true);
  assert.equal(mover.mission.fingerprint(), paused, 'the rules stepped nothing');
  mover.tick({ acts: ['pause'] });
  await play(clock, 60, [mover]);
  assert.deepEqual(mover.said, [null], 'never let go as away, nor apart');
  assert.deepEqual([mover.starts.length, mover.mission.state()?.step], [1, 'breach']);
});

test('a page whose clock runs fast holds back a tick when the answers show it ahead, and is never let go', async () => {
  const { host, clock } = hosted();
  const [fast, honest] = [player(host, clock, 'fast'), player(host, clock, 'honest')];
  const held = new Map([fast, honest].map((each) => [each, 0]));
  for (let tick = 0; tick < 90 * 60; tick++) {
    for (const each of [fast, honest]) {
      const back = each.link.holdBack();
      if (back) held.set(each, (held.get(each) ?? 0) + 1);
      // The fast page's clock gains a tick every four seconds: a quarter of one a second.
      const ticks = 1 + (each === fast && tick % 240 === 239 ? 1 : 0) - (back ? 1 : 0);
      for (let played = 0; played < ticks; played++) each.tick();
    }
    clock.advance(1000 / 60);
    await settled();
  }
  assert.deepEqual([fast.said, honest.said], [[null], [null]], 'neither let go, nor apart');
  assert.equal(held.get(honest), 0, 'a page that keeps time is never held back');
  assert.ok((held.get(fast) ?? 0) > 0, 'the fast one was');
});

test('a game hidden past the time away is let go, and joins again when it plays again', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock);
  await play(clock, 30, [mover]);
  await hidden(clock, 90);
  assert.equal(mover.channels.length, 1, 'not joined again while hidden');
  assert.deepEqual(mover.said, [null, 'away']);
  await play(clock, 30, [mover]);
  assert.equal(mover.channels.length, 2);
  assert.deepEqual(mover.said, [null, 'away', 'rejoining', null]);
});

test('online, a game hidden when its room is lost joins again once it plays, not by itself', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock);
  await play(clock, 30, [mover]);
  mover.channels[0]?.close();
  mover.heard[0]?.closed(1006, '');
  await hidden(clock, 60);
  assert.equal(mover.channels.length, 1, 'no ticket spent, and no join, while hidden');
  await play(clock, 30, [mover]);
  assert.equal(mover.channels.length, 2);
  assert.equal(mover.said.at(-1), null, 'welcomed again');
});

test('a hidden tab whose room was lost does not take the room from the tab the player plays in', async () => {
  const { host, clock } = hosted();
  const left = player(host, clock);
  await play(clock, 30, [left]);
  left.channels[0]?.close();
  left.heard[0]?.closed(1006, '');
  // The player opens the game in a new tab and plays there; the first stays hidden.
  const playedIn = player(host, clock);
  await play(clock, 60 * 20, [playedIn]);
  assert.deepEqual(playedIn.said, [null], 'never closed as in another tab');
  assert.equal(left.channels.length, 1);
});

test('an act is settled once the room has answered for it, and plain steps keep nothing waiting', async () => {
  const { host, clock } = hosted();
  const page = player(host, clock);
  await play(clock, 5, [page]);
  assert.equal(page.link.settled, true);
  page.tick({ acts: ['begin'] });
  assert.equal(page.link.settled, false);
  for (let tick = 0; tick < 5; tick++) {
    page.tick({ x: 1 });
    clock.advance(1000 / 60);
    await settled();
  }
  assert.equal(page.link.settled, true);
});

test('an act the room never heard stays unsettled, however long the silence, until the next welcome', async () => {
  const { host, clock } = hosted();
  let silent = false;
  const muted = (channel: Channel): Channel => ({
    send: (bytes) => (silent ? undefined : channel.send(bytes)),
    close: () => channel.close(),
  });
  const page = player(host, clock, 'mover', dialInto(host, { account: 'mover' }, muted));
  await play(clock, 30, [page]);
  silent = true;
  page.tick({ acts: ['begin'] });
  await play(clock, 30, [page]);
  assert.equal(page.link.settled, false, 'and nothing sent since answers for it');
  silent = false;
  page.heard[0]?.closed(1006, '');
  page.tick({ acts: ['begin'] });
  assert.equal(page.link.settled, false, 'asked while the room is lost');
  await play(clock, 90, [page]);
  assert.equal(page.starts.length, 2, 'joined again');
  assert.equal(page.link.settled, true);
});
