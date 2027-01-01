import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ByteBuffer } from 'flatbuffers';
import { ToRoom, Walk } from '../../../generated/messages/ts/to_room.ts';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { setImmediate as settled } from 'node:timers/promises';
import type { Dial, Heard } from './channels.ts';
import { CourtLink } from './courtLink.ts';
import { people, welcome } from './roomForTests.ts';

const FRAME_MS = 1000 / 60;
const LOOK = { face: 1, skin: 0, hair: 2, beard: 0, color: 3, headset: 1, outfit: 4 };
const HERE = { x: 1.5, z: 20, yaw: 0.5, walking: true, look: LOOK, title: 9 };

/** A page in the city over a room the test speaks for. */
async function visit(arrived?: () => void) {
  const [clock, dials] = [new HandClock(), [] as { heard: Heard; walks: Walk[]; left: boolean }[]];
  const dial: Dial = (heard) => {
    const channel = { heard, walks: [] as Walk[], left: false };
    dials.push(channel);
    const send = (bytes: Uint8Array) => {
      const walk = new Walk();
      ToRoom.getRootAsToRoom(new ByteBuffer(bytes)).body(walk);
      channel.walks.push(walk);
    };
    return Promise.resolve({ send, close: () => void (channel.left = true) });
  };
  const court = new CourtLink(dial, clock, arrived);
  /** Draws the city for `millis`, the commander standing behind a menu where `still`. */
  const drawn = (millis: number, still = false) => {
    for (let frame = 0; frame < millis / FRAME_MS; frame += 1) {
      clock.advance(FRAME_MS);
      court.frame(still);
      if (!still) court.stands(HERE);
    }
  };
  drawn(FRAME_MS);
  await settled();
  return { clock, court, dials, drawn };
}

test('Court refreshes after attendance registration, once per visit, and cancels on leave', async () => {
  let reads = 0;
  const arrived = () => {
    reads++;
  };
  const first = await visit(arrived);
  first.dials[0]!.heard.message(welcome(3));
  first.clock.advance(1200);
  assert.equal(reads, 0);
  first.clock.advance(100);
  assert.equal(reads, 1);
  first.clock.advance(2000);
  assert.equal(reads, 1);
  first.court.leave();
  const next = await visit(arrived);
  next.dials[0]!.heard.message(welcome(2));
  next.court.localPilots = ['p2'];
  next.court.leave();
  next.clock.advance(1600);
  assert.deepEqual(next.court.localPilots, []);
  assert.equal(reads, 1);
});

test('the page joins the city as it lands, and says ten times a second where its commander walks', async () => {
  const { dials, drawn } = await visit();
  assert.equal(dials.length, 1);
  drawn(500);
  assert.equal(dials[0]!.walks.length, 0, 'nothing before the welcome');
  dials[0]!.heard.message(welcome(3));
  drawn(1000);
  const { walks } = dials[0]!;
  assert.ok(walks.length >= 8 && walks.length <= 11, `${walks.length} words in a second`);
  const [first, last] = [walks[0]!, walks.at(-1)!];
  assert.deepEqual([last.x(), last.z(), last.yaw(), last.walking()], [1.5, 20, 0.5, true]);
  assert.deepEqual([...(last.lookArray() ?? [])], [1, 0, 2, 0, 3, 1, 4]);
  assert.equal(last.title(), 9, 'the title they chose');
  assert.ok(last.when() > first.when(), 'each by the page clock');
  drawn(300, true);
  assert.equal(walks.at(-1)!.walking(), false, 'standing behind a menu, and still there');
});

test('everyone else is in the roster by name and Foundry, not the player, and gone once the room says so', async () => {
  const { court, dials, drawn } = await visit();
  dials[0]!.heard.message(welcome(3));
  assert.equal(court.selfId, '3');
  const other = { player: 7, name: 'Harrow', pledge: 'Jovian', x: -4, level: 15, title: 9 };
  dials[0]!.heard.message(people(0, [{ player: 3, name: 'Kestrel', x: 1.5 }, other]));
  drawn(FRAME_MS);
  const [visitor, ...rest] = court.roster();
  assert.deepEqual(rest, []);
  const { id, name, faction, level, title, x, look } = visitor!;
  assert.deepEqual([id, name, faction, level, title, x], ['7', 'Harrow', 'jovian', 15, 'Signal Keeper', -4]);
  assert.deepEqual(look, LOOK);
  assert.equal(visitor!.account, null, 'a guest has no username');
  dials[0]!.heard.message(people(100, [{ player: 7, name: 'Harrow', account: 'Rey', x: 0 }]));
  assert.equal(court.roster()[0]?.account, 'Rey');
  assert.ok(!('title' in court.roster()[0]!), 'one who wears no title has none');
  dials[0]!.heard.message(people(200, [{ player: 3, name: 'Kestrel', x: 1.5 }]));
  assert.deepEqual(court.roster(), []);
});

test('only an open menu signals busy, and the latest badge bypasses interpolation', async () => {
  const { clock, court, dials } = await visit();
  const { heard, walks } = dials[0]!;
  heard.message(welcome(3));
  const other = { player: 7, name: 'Harrow', level: 30, x: -4, glyph: 6 };
  court.glyph = 6;
  for (const [time, busy] of [false, true, false].entries()) {
    clock.advance(101);
    court.frame(true, busy);
    assert.equal(walks.at(-1)!.busy(), busy);
    assert.equal(walks.at(-1)!.glyph(), 6);
    assert.equal(walks.at(-1)!.walking(), false);
    heard.message(people(time * 101, [{ ...other, busy }]));
    const [person] = court.roster();
    assert.deepEqual([!!person?.busy, person?.level, person?.glyph], [busy, 30, 6]);
  }
});

test('a paused commander can change and clear a title without drawing a new pose', async () => {
  const { clock, court, dials } = await visit();
  const { heard, walks } = dials[0]!;
  heard.message(welcome(3));
  for (const title of [12, 0]) {
    clock.advance(101);
    court.frame(true, true, title);
    const walk = walks.at(-1)!;
    assert.deepEqual([walk.title(), walk.walking(), walk.busy(), walk.x()], [title, false, true, HERE.x]);
  }
});

test('another walks between the words of them, a frame at a time', async () => {
  const { clock, court, dials } = await visit();
  dials[0]!.heard.message(welcome(3));
  const places: number[] = [];
  for (let frame = 0; frame < 120; frame += 1) {
    if (frame % 6 === 0) dials[0]!.heard.message(people(frame * FRAME_MS, [{ player: 7, name: 'Harrow', x: frame }]));
    clock.advance(FRAME_MS);
    places.push(court.roster()[0]!.x);
  }
  const steps = places.slice(1).map((place, frame) => place - places[frame]!);
  assert.ok(steps.slice(30).every((step) => step > 0.6 && step < 1.4));
});

test('leaving the city closes its room, and a later visit joins again', async () => {
  const { court, dials, drawn } = await visit();
  dials[0]!.heard.message(welcome(3));
  dials[0]!.heard.message(people(0, [{ player: 7, name: 'Harrow', x: 0 }]));
  court.leave();
  assert.deepEqual([dials[0]!.left, court.selfId, court.roster()], [true, '', []]);
  drawn(FRAME_MS);
  assert.equal(dials.length, 2);
});

test('a room that ends leaves the city walked alone, and is not asked again on this visit', async () => {
  const { court, dials, drawn } = await visit();
  dials[0]!.heard.message(welcome(3));
  dials[0]!.heard.message(people(0, [{ player: 7, name: 'Harrow', x: 0 }]));
  dials[0]!.heard.closed(CLOSES.elsewhere.code, CLOSES.elsewhere.reason);
  drawn(10_000);
  await settled();
  assert.deepEqual([dials.length, court.selfId, court.roster()], [1, '', []]);
});

test('one let go as away joins the city again as they walk on', async () => {
  const { dials, drawn } = await visit();
  dials[0]!.heard.message(welcome(3));
  dials[0]!.heard.closed(CLOSES.away.code, CLOSES.away.reason);
  assert.equal(dials.length, 1);
  drawn(200);
  assert.equal(dials.length, 2);
});

test("the network coming back joins the city again before the wait's end", async () => {
  const { court, dials } = await visit();
  dials[0]!.heard.message(welcome(3));
  dials[0]!.heard.closed(1006, '');
  court.networkBack();
  assert.equal(dials.length, 2);
});

test("a friend's city is asked for as the commander lands, or at once from another", async () => {
  const { court, dials, drawn } = await visit();
  dials[0]!.heard.message(welcome(3));
  dials[0]!.heard.message(people(0, [{ player: 7, name: 'Harrow', x: 0 }]));
  court.goTo('Rey');
  assert.deepEqual([dials[0]!.left, dials.length, court.beside], [true, 2, 'Rey']);
  assert.deepEqual([court.selfId, court.roster()], ['', []], 'no one of the city left behind');
  await settled();
  dials[1]!.heard.message(welcome(5));
  assert.deepEqual([court.selfId, court.beside], ['5', null], 'a later join of the same visit goes where it was');
  court.leave();
  court.goTo('Sol');
  assert.equal(dials.length, 2, 'aboard the vessel, nothing is joined yet');
  drawn(FRAME_MS);
  assert.deepEqual([dials.length, court.beside], [3, 'Sol']);
});

test('Gesture age travels both ways and one-shots yield to menus while a seated visitor stays seated', async () => {
  const { clock, court, dials } = await visit();
  const link = dials[0]!;
  link.heard.message(welcome(3));
  court.stands({ ...HERE, walking: false, gesture: 'salute', gestureAge: 0.53 });
  clock.advance(120);
  court.frame(false);
  assert.equal(link.walks.at(-1)?.gesture(), 1);
  assert.equal(link.walks.at(-1)?.gestureAge(), 53);
  clock.advance(120);
  court.frame(true);
  assert.equal(link.walks.at(-1)?.gesture(), 0);
  court.stands({ ...HERE, walking: false, gesture: 'sit' });
  clock.advance(120);
  court.frame(true);
  assert.equal(link.walks.at(-1)?.gesture(), 3);
  link.heard.message(people(0, [{ player: 8, name: 'Rey', x: 3, gesture: 2, gestureAge: 45 }]));
  assert.equal(court.roster()[0]?.gesture, 'wave');
  clock.advance(3000);
  assert.ok(court.roster()[0]!.gestureAge! > 2.1);
});

test('Court and Company preserve bare names with different authenticated Union tags', async () => {
  const { court, dials } = await visit();
  dials[0]!.heard.message(welcome(3));
  dials[0]!.heard.message(
    people(0, [
      { player: 7, name: 'Harrow [MINT]', account: 'Rey', x: 0 },
      { player: 9, name: 'Harrow [DAWN]', account: 'Tao', x: 2 },
    ]),
  );
  assert.deepEqual(
    court.roster().map(({ account, name, tag }) => [account, name, tag]),
    [
      ['Rey', 'Harrow', 'MINT'],
      ['Tao', 'Harrow', 'DAWN'],
    ],
  );
  dials[0]!.heard.message(people(100, [{ player: 7, name: 'Harrow', account: 'Rey', x: 0 }]));
  assert.equal(court.roster()[0]?.tag, undefined);
  court.leave();
});
