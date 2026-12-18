import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { pageRun } from './missionForTests.ts';
import { helloBytes, inputsBytes, readFromRoom } from './pageForTests.ts';
import { ANSWER, openRoomDoor } from './roomDoor.ts';
import { COMBAT_WASM, ROOM_WASM } from './roomWasmForTests.ts';

const input = (sequence: number) => ({ sequence, fingerprint: 0n });
/** A file a run resumes at the breach. */
const AT_THE_BREACH = '{"version":3,"alias":"Returned","save":"breach","starter":"Dorset"}';

test("the door opens the room's module and reads its most bytes and its tick rate", () => {
  const door = openRoomDoor(ROOM_WASM);
  assert.deepEqual([door.messageMost, door.tickHz], [4096, 60]);
});

test('a module whose exports are not exactly the ones the door names is refused at load', () => {
  assert.throws(() => openRoomDoor(COMBAT_WASM), /exports function combat_course.*lacks function room_open/);
});

test("each answer the door names is the number the room's module gives it", () => {
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join(0, null);
  assert.equal(door.input(player, helloBytes('')), ANSWER.taken);
  assert.equal(door.input(player, new Uint8Array([1, 2, 3])), ANSWER.notAMessage);
  assert.equal(door.input(player, inputsBytes([input(1)])), ANSWER.taken);
  assert.equal(door.input(player, inputsBytes([{ ...input(2), acts: '["fly"]' }])), ANSWER.notAMessage);
  assert.equal(door.input(player, inputsBytes([input(3)])), ANSWER.outOfOrder);
  assert.equal(door.input(player + 1, inputsBytes([input(1)])), ANSWER.noSuchPlayer);
  assert.equal(door.input(player, new Uint8Array(door.messageMost + 1)), ANSWER.tooBig);
  assert.equal(door.input(player, helloBytes('', PROTOCOL ^ 1)), ANSWER.refused);
});

test("a player's last input received reads back through the door", () => {
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join(0, null);
  door.input(player, inputsBytes([input(1), input(2)]));
  assert.deepEqual([door.received(player), door.received(player + 1)], [2, 0]);
});

/** The seed of the run of the first player to join a room opened with `seed`. */
function firstSeed(seed: number): number {
  const door = openRoomDoor(ROOM_WASM, seed);
  const read = readFromRoom(door.welcome(door.join(0, null)));
  return 'welcome' in read ? read.welcome.seed : Number.NaN;
}

test("a welcome names the file and the seed a player's run was made from, each run's seed its own", () => {
  const door = openRoomDoor(ROOM_WASM, 9);
  const [player, other] = [door.join(5, AT_THE_BREACH), door.join(0, null)];
  const [first, second] = [readFromRoom(door.welcome(player)), readFromRoom(door.welcome(other))];
  assert.ok('welcome' in first && 'welcome' in second);
  const { seed } = first.welcome;
  assert.deepEqual(first.welcome, { protocol: PROTOCOL, player, tickHz: 60, saved: AT_THE_BREACH, seed });
  assert.deepEqual([second.welcome.saved, second.welcome.seed === seed], [null, false]);
  assert.equal(door.welcome(other + 1).length, 0, 'no one');
  assert.deepEqual([firstSeed(9) === seed, firstSeed(10) === seed], [true, false], "drawn from the room's seed");
});

test("a run stepped by the page's inputs answers with its fingerprint, and a file it saves comes out once", () => {
  const door = openRoomDoor(ROOM_WASM, 3);
  const player = door.join(0, null);
  const welcome = readFromRoom(door.welcome(player));
  assert.ok('welcome' in welcome);
  const run = pageRun(null, {}, welcome.welcome.seed);
  // Through the title and the crossing to the account form, which saves the file once the alias is taken.
  const account = '[{"account":"Kestrel"}]';
  let kept: string | null = null;
  for (let sequence = 1; sequence < 3600 && kept === null; sequence++) {
    const json = sequence === 1 ? '["begin"]' : account;
    const fingerprint = run.tick({ acts: JSON.parse(json) as unknown });
    assert.equal(door.input(player, inputsBytes([{ sequence, fingerprint, acts: json }])), ANSWER.taken);
    door.tick();
    kept = door.kept(player);
    assert.deepEqual(readFromRoom(door.steppedFor(player)), { stepped: { sequence, fingerprint } });
  }
  assert.equal(door.disagreed(player), false);
  assert.match(kept ?? '', /"alias":"Kestrel"/);
  assert.equal(door.kept(player), null, 'once');
  const next = (readFromRoom(door.steppedFor(player)) as { stepped: { sequence: number } }).stepped.sequence + 1;
  door.input(player, inputsBytes([{ sequence: next, fingerprint: 1n }]));
  door.tick();
  assert.deepEqual([door.disagreed(player), door.disagreed(player + 1)], [true, false]);
});

test("a trap inside the room's module throws a WebAssembly.RuntimeError", () => {
  const exports = new WebAssembly.Instance(ROOM_WASM, {}).exports as { reserve(length: number): number };
  // More than 32-bit memory can hold: the module aborts, which traps.
  assert.throws(() => exports.reserve(0xffff_ffff), WebAssembly.RuntimeError);
});
