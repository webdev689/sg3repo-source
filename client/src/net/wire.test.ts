import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Builder } from 'flatbuffers';
import { Body, Dressed, FromRoom, FromRoomBody, Snapshot } from '../../../generated/messages/ts/from_room.ts';
import { BODY_LIP, BODY_MODE, BODY_X } from '../../../generated/messages/ts/walkerLayout.ts';
import { readFromRoom } from './wire.ts';

/** A snapshot holding one body for player 3, in `mode`, x -0 and its lip at `lip`, every other number its own. */
function snapshotBytes(mode: number, lip = 0.75): Uint8Array {
  const builder = new Builder(256);
  Snapshot.startBodiesVector(builder, 1);
  Body.createBody(builder, 3, 4, -0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, lip, 13, 14, mode, true);
  const bodies = builder.endVector();
  const dressed = Dressed.createDressed(builder, 5, builder.createString('{"outfit":"meridian"}'));
  const shot = Snapshot.createSnapshot(
    builder,
    9n,
    0n,
    1,
    bodies,
    Snapshot.createGoneVector(builder, []),
    Snapshot.createDressedVector(builder, [dressed]),
  );
  FromRoom.finishFromRoomBuffer(builder, FromRoom.createFromRoom(builder, FromRoomBody.Snapshot, shot));
  return builder.asUint8Array();
}

test("a body is read into the walker's layout exactly, a zero's sign kept", () => {
  const read = readFromRoom(snapshotBytes(2));
  assert.ok(read?.kind === 'snapshot');
  const body = read.bodies.get(3);
  assert.ok(body);
  assert.ok(Object.is(body[BODY_X], -0));
  assert.deepEqual([body[BODY_MODE], body[BODY_LIP]], [2, 0.75]);
  assert.deepEqual([...body.slice(0, 19)], [-0, 1, 2, 3, 4, 5, 6, 2, 1, 4, 7, 8, 9, 10, 11, 12, 0.75, 13, 14]);
  assert.deepEqual([...read.dressed], [[5, '{"outfit":"meridian"}']], "and another player's dress as written");
});

test('a snapshot holding a body in no mode the walker has, or with a number not finite, is none', () => {
  assert.equal(readFromRoom(snapshotBytes(4)), null);
  assert.equal(readFromRoom(snapshotBytes(1, Number.NaN)), null);
  assert.equal(readFromRoom(snapshotBytes(1, Number.POSITIVE_INFINITY)), null);
});
