import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Builder, ByteBuffer } from 'flatbuffers';
import { FromRoom, Rally as Rallied } from '../../generated/messages/ts/from_room.ts';
import { Say as Said, ToRoom, ToRoomBody } from '../../generated/messages/ts/to_room.ts';
import { BEACON_GAP, BEACON_SECONDS, type Rally, SILENT } from '../../shared/rooms/rally.ts';
import { ANSWER } from '../../shared/rooms/roomDoor.ts';
import { openMissionDoor } from './mission.ts';

// No ground is required. Exercise the actual room boundary including both wire envelopes.
function company() {
  const room = openMissionDoor({
    open: () => null,
    ground: () => null,
    leader: () => 'ada',
    pay: () => Promise.resolve(false),
    orders: { war: null, check: () => 'failed', cancel: () => undefined },
    count: () => Promise.resolve({ moved: 0, bar: 0 }),
    load: () => Promise.resolve(null),
  });
  const ada = room.join(0, null, 'ada', 'ada');
  const ben = room.join(0, null, 'ben', 'ben');
  function send(player: number, fields: object) {
    const buffer = new Builder(512);
    const body = Said.createSay(buffer, buffer.createString(JSON.stringify({ ...SILENT, ...fields })));
    ToRoom.finishToRoomBuffer(buffer, ToRoom.createToRoom(buffer, ToRoomBody.Say, body));
    return room.input(player, buffer.asUint8Array());
  }
  function read(player: number) {
    const bytes = room.steppedFor(player);
    const envelope = FromRoom.getRootAsFromRoom(new ByteBuffer(bytes));
    const message = envelope.body(new Rallied()) as Rallied;
    return JSON.parse(message.json()!) as Rally;
  }
  function advance(seconds: number) {
    for (let frame = 0; frame < seconds * room.tickHz; frame++) room.tick();
  }
  return { room, ada, ben, send, read, advance };
}

test('one authenticated Company shares pings with no change to the mission, roster or drop marks', () => {
  const { room, ada, ben, send, read, advance } = company();
  const prior = read(ada);
  const issued = {
    beacon: 'nacre/breakwater',
    player: ada,
    at: 'pads',
    ready: true,
    locked: true,
    mark: { x: 4, z: 12 },
  };
  assert.equal(send(ben, issued), ANSWER.taken);
  const next = read(ada);
  assert.deepEqual(next, {
    ...prior,
    commanders: prior.commanders.map((who) => (who.player === ben ? { ...who, beacon: issued.beacon } : who)),
  });
  assert.deepEqual(read(ben).commanders, next.commanders);
  assert.equal(send(ben, { beacon: 'rusk' }), ANSWER.taken);
  assert.equal(room.steppedFor(ada).length, 0);
  advance(BEACON_GAP);
  send(ben, { beacon: 'rusk' });
  assert.equal(read(ada).commanders.find((who) => who.player === ben)?.beacon, 'rusk');
  advance(BEACON_SECONDS);
  assert.deepEqual(read(ada), prior);
});

test('a ping can name only an existing planet or a landable region and never follows a player out', () => {
  const { room, ada, ben, send, read } = company();
  for (const beacon of ['nacre/shoals', 'aurum/crown-spar', 'unknown', '__proto__', null, {}, 17])
    assert.equal(send(ben, { beacon }), ANSWER.notAMessage);
  send(ben, { at: 'city' });
  send(ben, { beacon: 'nacre' });
  assert.equal(read(ada).commanders.find((who) => who.player === ben)?.beacon, undefined);
  send(ben, { at: 'vessel' });
  send(ben, { beacon: 'raum' });
  assert.equal(read(ada).commanders.find((who) => who.player === ben)?.beacon, 'raum');
  room.leave(ben);
  assert.deepEqual(
    read(ada).commanders.map((who) => who.player),
    [ada],
  );
  const replacement = room.join(0, null, 'cal', 'cal');
  assert.equal(
    read(replacement).commanders.some((who) => who.beacon),
    false,
  );
});
