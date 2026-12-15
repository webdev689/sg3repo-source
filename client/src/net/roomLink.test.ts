import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { channelInto, hosted, settled } from '../../../shared/rooms/hostForTests.ts';
import type { RoomHost } from '../../../shared/rooms/roomHost.ts';
import { CRAFT_X, CRAFT_Y, CRAFT_Z, FULL_HP } from '../../../generated/messages/ts/flightLayout.ts';
import { BODY_X, BODY_Y, BODY_Z } from '../../../generated/messages/ts/walkerLayout.ts';
import { COMBAT_WASM, FLIGHT_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import type { Line } from '../platform/words.ts';
import { type Fighter as Body, type Held, IDLE, combatFrom } from '../rules/combat.ts';
import { type Held as ShipHeld, flightFrom, readCraft, readDrones } from '../rules/flight.ts';
import { placeOf, readBody } from '../rules/walker.ts';
import type { Dial, Heard } from './channels.ts';
import { SENT_MOST, WAITING_MOST } from './prediction.ts';
import { type RoomLink, openRoomLink, openShipLink } from './roomLink.ts';
import { helloBytes } from './wire.ts';

const WALKER = combatFrom(COMBAT_WASM);
const FLIGHT = flightFrom(FLIGHT_WASM);
const TICK_SECONDS = 1 / 60;
const STILL: Held = { forward: 0, sideways: 0, yaw: 0, run: false, crouch: false, jump: false, arms: IDLE };
/** Sideways to the right while looking north: east, along the field, clear of the course. */
const RIGHT: Held = { ...STILL, sideways: 1 };
/** How far east a body drawn stands; not a number for none. */
const eastOf = (body: Body | null | undefined): number => (body ? placeOf(body).x : Number.NaN);

/** A dial into `host`, online, as `account`, on foot or in a ship: what it was told, and the channels it heard on. */
function dialInto(host: RoomHost, account: string, flies: boolean) {
  const said: (Line | null)[] = [];
  const heard: Heard[] = [];
  const channels: { close(): void }[] = [];
  const dial: Dial = Object.assign(
    (hearing: Heard) => {
      heard.push(hearing);
      channels.push(channelInto(host, hearing, helloBytes(account, flies)));
      return Promise.resolve(channels.at(-1) as ReturnType<typeof channelInto>);
    },
    { online: true },
  );
  return { dial, said, heard, channels, says: { line: (line: Line | null) => said.push(line), outdated: () => {} } };
}

/** A player's link into `host` on foot, online, as `account`. */
function player(host: RoomHost, clock: HandClock, account: string) {
  const { dial, says, ...rest } = dialInto(host, account, false);
  return { link: openRoomLink(dial, WALKER, says, clock), ...rest };
}

/** A player's link into `host` in a ship, online, as `account`. */
function pilot(host: RoomHost, clock: HandClock, account: string) {
  const { dial, says, ...rest } = dialInto(host, account, true);
  return { link: openShipLink(dial, FLIGHT, says, clock), ...rest };
}

/** Plays `ticks` room ticks, each player holding its controls, drawing a frame a tick. */
async function play<Controls>(clock: HandClock, ticks: number, held: [RoomLink<Controls>, Controls][]) {
  for (let tick = 0; tick < ticks; tick++) {
    for (const [link, controls] of held) {
      link.tick(controls);
      link.drawn(TICK_SECONDS, 0);
    }
    clock.advance(TICK_SECONDS * 1000);
    await settled();
  }
}

const only = (bodies: ReadonlyMap<number, Body>): Body => {
  assert.equal(bodies.size, 1);
  return [...bodies.values()][0] ?? new Float64Array();
};

test('two players in one room each see their own body at once and the other move, walking', async () => {
  const { host, clock } = hosted();
  const [mover, watcher] = [player(host, clock, 'mover'), player(host, clock, 'watcher')];
  await play(clock, 10, []);
  const held: [RoomLink, Held][] = [
    [mover.link, RIGHT],
    [watcher.link, STILL],
  ];
  await play(clock, 10, held);
  const [ownBefore, seenBefore] = [mover.link.drawn(0, 0).own, only(watcher.link.drawn(0, 0).others)];
  await play(clock, 60, held);
  const [ownAfter, seenAfter] = [mover.link.drawn(0, 0).own, only(watcher.link.drawn(0, 0).others)];
  assert.ok(eastOf(ownAfter) > eastOf(ownBefore), 'the mover sees its body move');
  assert.ok(eastOf(seenAfter) > eastOf(seenBefore), 'the watcher sees the mover move');
  assert.ok(eastOf(seenAfter) < eastOf(ownAfter), 'others are drawn a little behind the room');
  const seen = readBody(seenAfter);
  assert.deepEqual([seen.pose, seen.speed > 4], ['walk', true], "and walking, as the walker reads the room's body");
  assert.equal(mover.link.drawn(0, 0).others.size, 1, 'the mover sees the watcher');
  assert.deepEqual([...mover.said, ...watcher.said], [null, null]);
});

test("each player's dress reaches the others, whole to one who joins later, a change too, and goes with them", async () => {
  const { host, clock } = hosted();
  const [dressed, watcher] = [player(host, clock, 'dressed'), player(host, clock, 'watcher')];
  dressed.link.dress = '{"outfit":"meridian"}';
  const held = (...links: RoomLink[]): [RoomLink, Held][] => links.map((link) => [link, STILL]);
  await play(clock, 20, held(dressed.link, watcher.link));
  const number = [...watcher.link.drawn(0, 0).others.keys()][0] ?? 0;
  assert.deepEqual([...watcher.link.dresses], [[number, '{"outfit":"meridian"}']]);
  assert.deepEqual([...dressed.link.dresses], [], 'none from a page that sent none, and never its own');
  const late = player(host, clock, 'late');
  dressed.link.dress = '{"outfit":"none"}';
  await play(clock, 90, held(dressed.link, watcher.link, late.link));
  assert.deepEqual([...late.link.dresses], [[number, '{"outfit":"none"}']]);
  assert.deepEqual([...watcher.link.dresses], [[number, '{"outfit":"none"}']]);
  dressed.channels[0]?.close();
  await play(clock, 10, held(watcher.link));
  assert.deepEqual([...watcher.link.dresses], [], 'gone with its player');
});

test('the body predicted is the one drawn on the last tick, and moves a tick at a time', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock, 'mover');
  await play(clock, 10, [[mover.link, RIGHT]]);
  const before = mover.link.predicted;
  assert.equal(mover.link.tick(RIGHT), true, 'a tick played says so');
  const after = mover.link.predicted;
  assert.ok(before && after && after !== before);
  assert.deepEqual([...(mover.link.drawn(0, 1).own ?? [])], [...after], 'the whole tick on, it is drawn as it is');
  assert.ok(eastOf(mover.link.drawn(0, 0.5).own) < eastOf(after), 'between ticks, it is drawn between them');
});

test('a join after a lost one starts afresh, numbering its inputs from 1, which the room takes', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock, 'mover');
  await play(clock, 30, [[mover.link, RIGHT]]);
  mover.channels[0]?.close();
  mover.heard[0]?.closed(1006, '');
  await play(clock, 90, [[mover.link, RIGHT]]);
  assert.equal(mover.channels.length, 2, 'joined again');
  const before = mover.link.drawn(0, 0).own;
  await play(clock, 30, [[mover.link, RIGHT]]);
  const after = mover.link.drawn(0, 0).own;
  assert.ok(eastOf(after) > eastOf(before), 'the room takes the inputs of the new join');
  assert.deepEqual(mover.said, [null, 'rejoining', null], 'and turns none of them away');
});

test('while no tick is played the own body is drawn standing still, whatever share of a tick has passed', async () => {
  const { host, clock } = hosted();
  let deaf = false;
  const dial: Dial = (hearing) => {
    const muffled: Heard = {
      message: (bytes) => {
        if (!deaf) hearing.message(bytes);
      },
      closed: (code, reason) => hearing.closed(code, reason),
    };
    return Promise.resolve(channelInto(host, muffled, helloBytes('mover', false)));
  };
  const link = openRoomLink(dial, WALKER, { line: () => undefined, outdated: () => undefined }, clock);
  await play(clock, 40, [[link, RIGHT]]);
  // The room's word stops reaching the page: long enough unheard, its ticks play nothing.
  deaf = true;
  await play(clock, 70, [[link, RIGHT]]);
  const drawn = [0, 0.5, 0.99].map((share) => {
    link.tick(RIGHT);
    return eastOf(link.drawn(0, share).own);
  });
  assert.equal(new Set(drawn).size, 1, `drawn at ${drawn.join(', ')}`);
});

test('what a network held back for seconds while the room was still heard goes through at once, and is taken', async () => {
  const { host, clock } = hosted();
  let holding = false;
  const held: Uint8Array<ArrayBuffer>[] = [];
  let through = (_bytes: Uint8Array<ArrayBuffer>): void => assert.fail('not dialled');
  const dial: Dial = (hearing) => {
    const channel = channelInto(host, hearing, helloBytes('mover', false));
    through = (bytes) => channel.send(bytes);
    const send = (bytes: Uint8Array<ArrayBuffer>) => (holding ? held.push(bytes) : channel.send(bytes));
    return Promise.resolve({ send, close: () => channel.close() });
  };
  const said: (Line | null)[] = [];
  const link = openRoomLink(dial, WALKER, { line: (line) => said.push(line), outdated: () => undefined }, clock);
  await play(clock, 30, [[link, RIGHT]]);
  holding = true;
  await play(clock, 240, [[link, RIGHT]]);
  const stood = link.predicted;
  assert.equal(link.tick(RIGHT), false, 'past the inputs kept, a tick plays none and says so');
  assert.equal(link.predicted, stood, 'and leaves the fighter as it was');
  holding = false;
  for (const bytes of held) through(bytes);
  await play(clock, 60, [[link, RIGHT]]);
  const caughtUp = link.drawn(0, 0).own;
  await play(clock, 60, [[link, RIGHT]]);
  const after = link.drawn(0, 0).own;
  assert.ok(held.length > WAITING_MOST - SENT_MOST, `${held.length} messages held back, as many as the page keeps`);
  assert.deepEqual(said, [null], 'none turned away as a flood');
  assert.ok(eastOf(after) > eastOf(caughtUp), 'and play goes on');
});

test('a game hidden past the time away is let go, and joins again when it plays again', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock, 'mover');
  await play(clock, 30, [[mover.link, RIGHT]]);
  // Hidden: no frames, so no ticks played, while the room's clock runs on.
  for (let second = 0; second < 90; second++) {
    clock.advance(1000);
    await settled();
  }
  assert.equal(mover.channels.length, 1, 'not joined again while hidden');
  assert.deepEqual(mover.said, [null, 'away']);
  await play(clock, 30, [[mover.link, RIGHT]]);
  assert.equal(mover.channels.length, 2);
  assert.deepEqual(mover.said, [null, 'away', 'rejoining', null]);
});

/** Moves the clock on by `seconds` while the game is hidden: no frames, so no ticks played. */
async function hidden(clock: HandClock, seconds: number): Promise<void> {
  for (let second = 0; second < seconds; second++) {
    clock.advance(1000);
    await settled();
  }
}

test('online, a game hidden when its room is lost joins again once it plays, not by itself', async () => {
  const { host, clock } = hosted();
  const mover = player(host, clock, 'mover');
  await play(clock, 30, [[mover.link, RIGHT]]);
  mover.channels[0]?.close();
  mover.heard[0]?.closed(1006, '');
  await hidden(clock, 60);
  assert.equal(mover.channels.length, 1, 'no ticket spent, and no join, while hidden');
  await play(clock, 30, [[mover.link, RIGHT]]);
  assert.equal(mover.channels.length, 2);
  assert.equal(mover.said.at(-1), null, 'welcomed again');
});

test('a hidden tab whose room was lost does not take the room from the tab the player plays in', async () => {
  const { host, clock } = hosted();
  const left = player(host, clock, 'mover');
  await play(clock, 30, [[left.link, RIGHT]]);
  left.channels[0]?.close();
  left.heard[0]?.closed(1006, '');
  // The player opens the game in a new tab and plays there; the first stays hidden.
  const playedIn = player(host, clock, 'mover');
  await play(clock, 60 * 20, [[playedIn.link, RIGHT]]);
  assert.deepEqual(playedIn.said, [null], 'never closed as in another tab');
  assert.equal(left.channels.length, 1);
});

const COAST: ShipHeld = {
  forward: 0,
  strafe: 0,
  lift: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  boost: false,
  gear: false,
  blaster: false,
  missile: false,
  phaser: false,
};

test("a craft's place stands where a body's does, so others' crafts glide and a ship's corrections ease as bodies do", () => {
  assert.deepEqual([CRAFT_X, CRAFT_Y, CRAFT_Z], [BODY_X, BODY_Y, BODY_Z]);
});

test("two pilots in one room each fly their own ship at once, strike only their own drones, and see the other's craft", async () => {
  const { host, clock } = hosted();
  const [flier, watcher] = [pilot(host, clock, 'flier'), pilot(host, clock, 'watcher')];
  await play(clock, 10, []);
  const held: [RoomLink<ShipHeld>, ShipHeld][] = [
    [flier.link, { ...COAST, forward: 1, blaster: true }],
    [watcher.link, COAST],
  ];
  await play(clock, 10, held);
  const northOf = (state: Float64Array | null | undefined) => (state ? readCraft(state).place[1] : Number.NaN);
  const seenBefore = northOf(only(watcher.link.drawn(0, 0).others));
  const ownBefore = northOf(flier.link.predicted);
  await play(clock, 240, held);
  const [own, seen] = [flier.link.predicted, only(watcher.link.drawn(0, 0).others)];
  assert.ok(northOf(own) > ownBefore, 'the flier sees its ship fly');
  assert.ok(northOf(seen) > seenBefore, "the watcher sees the flier's craft fly");
  assert.ok(northOf(seen) < northOf(own), 'others are drawn a little behind the room');
  assert.ok(own && readDrones(own).some((drone) => drone.hp < FULL_HP), "the flier's bolts struck its drones");
  const theirs = watcher.link.predicted;
  assert.ok(theirs && readDrones(theirs).every((drone) => drone.hp === FULL_HP), "and none of the watcher's");
  assert.deepEqual([...flier.said, ...watcher.said], [null, null]);
});
