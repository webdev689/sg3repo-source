import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Builder } from 'flatbuffers';
import { FIGHTER_ARMS } from '../../../generated/messages/ts/combatLayout.ts';
import {
  Dressed,
  Fighter,
  Flying,
  FromRoom,
  FromRoomBody,
  Snapshot,
} from '../../../generated/messages/ts/from_room.ts';
import { CRAFT_FLOATS, FULL_HP, HITS_AT } from '../../../generated/messages/ts/flightLayout.ts';
import { BODY_LIP, BODY_MODE, BODY_X } from '../../../generated/messages/ts/walkerLayout.ts';
import * as testground from '../../../generated/messages/ts/walkerCourse.ts';
import { openRoomDoor } from '../../../shared/rooms/roomDoor.ts';
import { COMBAT_WASM, FLIGHT_WASM, ROOM_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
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
import {
  type Held as ShipHeld,
  type World,
  flightFrom,
  readDrones,
  readHits,
  sameWorld,
  start,
} from '../rules/flight.ts';
import { readBody, standingAt } from '../rules/walker.ts';
import { inputsBytes, laidOver, readFromRoom, shipInputsBytes } from './wire.ts';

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
    0,
    0,
    0,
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
  const player = door.join(false);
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

/** A snapshot holding player 4's craft, `craft`, and the viewer's own world up to its hits, `world`: whole, or the
 *  numbers that changed, a bit set in `changed` for each. */
function shipSnapshotBytes(
  craft: readonly number[],
  world: readonly number[],
  changed?: readonly number[],
): Uint8Array {
  const builder = new Builder(8192);
  const flying = Flying.createFlying(builder, 4, Flying.createCraftVector(builder, [...craft]), 0);
  Snapshot.startFightersVector(builder, 0);
  const none = builder.endVector();
  const [gone, dressed] = [Snapshot.createGoneVector(builder, []), Snapshot.createDressedVector(builder, [])];
  const ships = Snapshot.createFlyingVector(builder, [flying]);
  const own = Snapshot.createWorldVector(builder, [...world]);
  const bits = changed ? Snapshot.createWorldChangedVector(builder, [...changed]) : 0;
  const shot = Snapshot.createSnapshot(builder, 9n, 0n, 1, none, gone, dressed, ships, own, bits);
  FromRoom.finishFromRoomBuffer(builder, FromRoom.createFromRoom(builder, FromRoomBody.Snapshot, shot));
  return builder.asUint8Array();
}

test("a ship's own world and another's craft are read exactly, a zero's sign kept, and none of another length or not finite", () => {
  const craft = Array.from({ length: CRAFT_FLOATS }, (_number, index) => index / 4);
  const world = Array.from({ length: HITS_AT }, (_number, index) => -index / 8);
  const read = readFromRoom(shipSnapshotBytes(craft, world));
  assert.ok(read?.kind === 'snapshot');
  assert.deepEqual([...(read.crafts.get(4) ?? [])], craft);
  assert.ok(read.world && Object.is(read.world[0], -0), 'a zero below zero');
  assert.deepEqual([...read.world.slice(0, HITS_AT)], world);
  assert.ok(
    read.world.slice(HITS_AT).every((number) => number === 0),
    'and no hits',
  );
  assert.equal(readFromRoom(shipSnapshotBytes(craft.slice(1), world)), null);
  assert.equal(readFromRoom(shipSnapshotBytes(craft, world.slice(1))), null);
  assert.equal(readFromRoom(shipSnapshotBytes([Number.NaN, ...craft.slice(1)], world)), null);
  assert.equal(readFromRoom(shipSnapshotBytes(craft, [...world.slice(1), Number.POSITIVE_INFINITY])), null);
});

test("a ship's world's changes are read exactly and laid over the world held, and none whose bits and numbers disagree", () => {
  const craft = Array<number>(CRAFT_FLOATS).fill(0);
  const changed = Array<number>(Math.ceil(HITS_AT / 8)).fill(0);
  changed[0] = 0b101;
  const read = readFromRoom(shipSnapshotBytes(craft, [-0, 2.5], changed));
  assert.ok(read?.kind === 'snapshot' && read.changes && read.world === null);
  const held = start();
  const laid = laidOver(held, read.changes);
  assert.ok(Object.is(laid[0], -0) && laid[2] === 2.5, 'each number where its bit is set, a zero below zero kept');
  assert.deepEqual([laid[1], ...laid.slice(3, HITS_AT)], [held[1], ...held.slice(3, HITS_AT)], 'the rest as held');
  assert.equal(readFromRoom(shipSnapshotBytes(craft, [1], changed)), null, 'a number short');
  assert.equal(readFromRoom(shipSnapshotBytes(craft, [1, 2], changed.slice(1))), null, 'bits short');
  assert.equal(readFromRoom(shipSnapshotBytes(craft, [1, Number.NaN], changed)), null, 'not finite');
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

/** Controls that fly a craft from where it parks at the drones with every weapon: a boost, the gear up and down, the
 *  jets on every axis, the guns held, missiles let go and the phaser held; and a turn away and back. */
function atTheDrones(): ShipHeld[] {
  const ticks = (count: number, held: Partial<ShipHeld>) => Array<ShipHeld>(count).fill({ ...COAST, ...held });
  return [
    ...ticks(30, { forward: 1, boost: true, gear: true }),
    ...ticks(60, { forward: 1, blaster: true }),
    ...ticks(20, { strafe: 1, lift: -1, roll: 0.5, missile: true }),
    ...ticks(60, { forward: 0.5, phaser: true, yaw: 0.2 }),
    ...ticks(40, { forward: -1, pitch: -0.3, yaw: -0.2, blaster: true, missile: true }),
    ...ticks(30, { forward: 7, yaw: Number.NaN, gear: true }),
  ];
}

test("the room's WebAssembly flies a ship through the page's own messages as the page's flight does, to the bit", () => {
  const flight = flightFrom(FLIGHT_WASM);
  const door = openRoomDoor(ROOM_WASM);
  const player = door.join(true);
  let foreseen = start();
  const [unlike, hits] = [[] as number[], new Set<string>()];
  for (const [index, controls] of atTheDrones().entries()) {
    door.input(player, shipInputsBytes([{ sequence: index + 1, seen: 0, controls }]));
    door.tick();
    foreseen = flight.step(foreseen, controls);
    for (const hit of readHits(foreseen)) hits.add(hit.kind);
    const read = readFromRoom(door.snapshotFor(player));
    const snapshot = read?.kind === 'snapshot' && read.acknowledged === index + 1 ? read : null;
    if (!snapshot?.world || !sameWorld(snapshot.world, foreseen)) unlike.push(index + 1);
  }
  assert.ok(hits.size >= 2, `the shots struck the drones: ${[...hits].join()}`);
  assert.ok(
    readDrones(foreseen).some((drone) => drone.hp < FULL_HP),
    'a drone was worn down',
  );
  assert.deepEqual(unlike, [], 'inputs after which the room stood the ship otherwise');
});

test("built on the snapshot the page holds, a ship's world and a wing's craft send only what changed, to the bit", () => {
  const flight = flightFrom(FLIGHT_WASM);
  const door = openRoomDoor(ROOM_WASM);
  const [player, wing] = [door.join(true), door.join(true)];
  let foreseen = start();
  let held = null as { tick: number; world: World; wing: Float64Array | undefined } | null;
  const [unlike, changed] = [[] as number[], [] as number[]];
  for (const [index, controls] of atTheDrones().entries()) {
    const sent = { sequence: index + 1, seen: held?.tick ?? 0, controls };
    for (const flier of [player, wing]) door.input(flier, shipInputsBytes([sent]));
    const due = door.tick();
    foreseen = flight.step(foreseen, controls);
    if (!due) continue;
    const read = readFromRoom(door.snapshotFor(player));
    assert.ok(read?.kind === 'snapshot' && read.acknowledged === index + 1);
    const world: World | null = read.world ?? (held && read.changes && laidOver(held.world, read.changes));
    const craftChanges = read.craftChanges.get(wing);
    const was: Float64Array | undefined = held?.wing;
    const wingCraft: Float64Array | undefined =
      read.crafts.get(wing) ?? (was && craftChanges ? laidOver(was, craftChanges, CRAFT_FLOATS) : was);
    if (read.changes && craftChanges) changed.push(read.changes.numbers.length + craftChanges.numbers.length);
    // The wing flies as the player does: its craft is the player's world's.
    const craft = [...(wingCraft ?? [])];
    if (
      !world ||
      !sameWorld(world, foreseen) ||
      craft.length !== CRAFT_FLOATS ||
      craft.some((value, number) => !Object.is(value, foreseen[number]))
    ) {
      unlike.push(index + 1);
    }
    if (world) held = { tick: read.tick, world, wing: wingCraft };
  }
  assert.deepEqual(unlike, [], "inputs after which what was laid over the snapshot held was not the room's");
  assert.ok(changed.length > 100, `only ${changed.length} snapshots built on one held`);
});
