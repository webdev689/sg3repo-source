import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { helloBytes, inputsBytes, readFromRoom } from './pageForTests.ts';
import { ANSWER, openRoomDoor } from './roomDoor.ts';
import { COMBAT_WASM, ROOM_WASM } from './roomWasmForTests.ts';

const input = (sequence: number) => ({ sequence, seen: 0n });

test("the door opens the room's module and reads its most bytes and its tick rate", () => {
  const door = openRoomDoor(ROOM_WASM);
  assert.deepEqual([door.messageMost, door.tickHz], [1024, 60]);
});

test('a module whose exports are not exactly the ones the door names is refused at load', () => {
  assert.throws(() => openRoomDoor(COMBAT_WASM), /exports function combat_course.*lacks function room_open/);
});

test("each answer the door names is the number the room's module gives it", () => {
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join(false);
  assert.equal(door.input(player, helloBytes('')), ANSWER.taken);
  assert.equal(door.input(player, new Uint8Array([1, 2, 3])), ANSWER.notAMessage);
  assert.equal(door.input(player, inputsBytes([input(1)])), ANSWER.taken);
  assert.equal(door.input(player, inputsBytes([input(3)])), ANSWER.outOfOrder);
  assert.equal(door.input(player + 1, inputsBytes([input(1)])), ANSWER.noSuchPlayer);
  assert.equal(door.input(player, new Uint8Array(door.messageMost + 1)), ANSWER.tooBig);
  assert.equal(door.input(player, helloBytes('', PROTOCOL ^ 1)), ANSWER.refused);
});

test("a player's last input received reads back through the door", () => {
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join(false);
  door.input(player, inputsBytes([input(1), input(2)]));
  assert.deepEqual([door.received(player), door.received(player + 1)], [2, 0]);
});

test('a welcome and a snapshot copied out of the module read back with the page reader', () => {
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join(false);
  assert.equal(door.tick() || door.tick(), true);
  assert.deepEqual(readFromRoom(door.welcome(player)), {
    welcome: { protocol: PROTOCOL, player, tickHz: 60, snapshotEvery: 2 },
  });
  const read = readFromRoom(door.snapshotFor(player));
  assert.ok('snapshot' in read && read.snapshot.bodies.some((body) => body.player === player));
  assert.equal(door.welcome(player + 1).length, 0, 'no one');
});

test("a trap inside the room's module throws a WebAssembly.RuntimeError", () => {
  const exports = new WebAssembly.Instance(ROOM_WASM, {}).exports as { reserve(length: number): number };
  // More than 32-bit memory can hold: the module aborts, which traps.
  assert.throws(() => exports.reserve(0xffff_ffff), WebAssembly.RuntimeError);
});
