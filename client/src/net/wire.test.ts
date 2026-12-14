import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Builder } from 'flatbuffers';
import { FIGHTER_ARMS } from '../../../generated/messages/ts/combatLayout.ts';
import { Dressed, Fighter, FromRoom, FromRoomBody, Snapshot } from '../../../generated/messages/ts/from_room.ts';
import { BODY_LIP, BODY_MODE, BODY_X } from '../../../generated/messages/ts/walkerLayout.ts';
import * as testground from '../../../generated/messages/ts/walkerCourse.ts';
import { openRoomDoor } from '../../../shared/rooms/roomDoor.ts';
import { COMBAT_WASM, ROOM_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { agreedTicks } from '../rules/agreedForTests.ts';
import {
  type Combat,
  type Fighter as Fighting,
  type Held,
  IDLE,
  armed,
  combatFrom,
  readArms,
  sameBits,
} from '../rules/combat.ts';
import { readBody, standingAt } from '../rules/walker.ts';
import { inputsBytes, readFromRoom } from './wire.ts';

const STILL: Held = { forward: 0, sideways: 0, yaw: 0, run: false, crouch: false, jump: false, arms: IDLE };
/** A fighter standing at the course's start, its arms stowed. */
const starting = (): Fighting => armed(standingAt(...testground.START, testground.START_FACING));

/** A snapshot holding one fighter for player 3: its arms busy every way, its body in `mode`, x -0 and its lip at
 *  `lip`, every other number its own. */
function snapshotBytes(mode: number, lip = 0.75): Uint8Array {
  const builder = new Builder(256);
  Snapshot.startFightersVector(builder, 1);
  const arms = [-2.5, 0.7, 9, 13, 2, 1, 1, 1, false, 7, 2, 2, true, 12, 3, 1, 2, 2, 1, 5, true, true, 4] as const;
  const body = [4, -0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, lip, 13, 14, mode, true] as const;
  Fighter.createFighter(builder, 3, ...arms, ...body);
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

test("a fighter is read into the walker's layout and combat's exactly, a zero's sign kept", () => {
  const read = readFromRoom(snapshotBytes(2));
  assert.ok(read?.kind === 'snapshot');
  const body = read.bodies.get(3);
  assert.ok(body);
  assert.ok(Object.is(body[BODY_X], -0));
  assert.deepEqual([body[BODY_MODE], body[BODY_LIP]], [2, 0.75]);
  assert.deepEqual([...body.slice(0, 19)], [-0, 1, 2, 3, 4, 5, 6, 2, 1, 4, 7, 8, 9, 10, 11, 12, 0.75, 13, 14]);
  const arms = [2, 1, 1, 1, 0, 7, 2, 2, 1, 12, 3, 9, 1, 13, 2, 2, 1, 5, 1, 1, 4, -2.5, 0.7, 0, 0, 0];
  assert.deepEqual([...body.slice(FIGHTER_ARMS)], arms, 'its arms, with nothing of what they did');
  assert.deepEqual([...read.dressed], [[5, '{"outfit":"meridian"}']], "and another player's dress as written");
});

test('a snapshot holding a body in no mode the walker has, or with a number not finite, is none', () => {
  assert.equal(readFromRoom(snapshotBytes(4)), null);
  assert.equal(readFromRoom(snapshotBytes(1, Number.NaN)), null);
  assert.equal(readFromRoom(snapshotBytes(1, Number.POSITIVE_INFINITY)), null);
});

/** Controls that walk a body from the course's start west, then north onto the chest-high block, the jump held as it
 *  nears; and the poses it shows on the way, stepped by `combat`. */
function ontoTheBlock(combat: Combat): { held: Held[]; poses: Set<string> } {
  let fighter = starting();
  const [held, poses] = [[] as Held[], new Set<string>()];
  const step = (controls: Held) => {
    held.push(controls);
    fighter = combat.step(fighter, controls);
    poses.add(readBody(fighter).pose);
  };
  while (readBody(fighter).x > -1) step({ ...STILL, sideways: -1 });
  for (let tick = 0; tick < 240; tick++) step({ ...STILL, forward: 1, jump: readBody(fighter).y < -0.4 });
  return { held, poses };
}

test("the room's WebAssembly steps a player through the page's own messages as the page's combat does, to the bit", () => {
  const combat = combatFrom(COMBAT_WASM);
  combat.setCourse(testground.COURSE);
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join();
  const { held, poses } = ontoTheBlock(combat);
  assert.ok(poses.has('mantle'), `the way onto the block mantles: ${[...poses].join()}`);
  held.push(...agreedTicks());
  let foreseen = starting();
  const [unlike, hands] = [[] as number[], new Set<string>()];
  for (const [index, controls] of held.entries()) {
    door.input(player, inputsBytes([{ sequence: index + 1, seen: 0, controls }]));
    door.tick();
    foreseen = combat.step(foreseen, controls);
    hands.add(readArms(foreseen).hand);
    const read = readFromRoom(door.snapshotFor(player));
    const snapshot = read?.kind === 'snapshot' && read.acknowledged === index + 1 ? read : null;
    const own = snapshot?.bodies.get(player);
    if (!own || !sameBits(own, foreseen)) unlike.push(index + 1);
  }
  assert.deepEqual([...hands].sort(), ['blade', 'none', 'rifle'], 'each weapon came to hand');
  assert.deepEqual(unlike, [], 'inputs after which the room stood the fighter otherwise');
});
