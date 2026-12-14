// The messages between the game and its room, written and read with flatc's code from the schemas both sides share,
// so the page and the room cannot read them apart. Fighters cross as combat holds them, exact, so a prediction can
// match the room's word to the bit; what a body reads as and what the arms did do not cross, and the page's combat
// fills them in. A ship's own world crosses as the flight holds it, but for the hits a step drew; others' crafts as
// the flight holds them.

import { Builder, ByteBuffer } from 'flatbuffers';
import {
  type Arms,
  Dressed,
  Fighter,
  Flying,
  FromRoom,
  FromRoomBody,
  Snapshot as Shot,
  Welcome as Greeting,
} from '../../../generated/messages/ts/from_room.ts';
import {
  ARMS_ASKED,
  ARMS_CLOCK,
  ARMS_DRAWING,
  ARMS_FED,
  ARMS_FLOATS,
  ARMS_FRAME,
  ARMS_HAND,
  ARMS_HOLDING,
  ARMS_KEPT,
  ARMS_LAST,
  ARMS_LEFT,
  ARMS_MOVED,
  ARMS_MOVING,
  ARMS_PITCH,
  ARMS_RAISED,
  ARMS_RESTED,
  ARMS_RIFLE,
  ARMS_SPENT,
  ARMS_SWINGING,
  ARMS_SWINGS,
  ARMS_SWUNG,
  ARMS_WANTED,
  ARMS_WAY,
  ARMS_YAW,
  ASKS,
  FIGHTER_ARMS,
  FIGHTER_FLOATS,
} from '../../../generated/messages/ts/combatLayout.ts';
import { CRAFT_FLOATS, HITS_AT, WORLD_FLOATS } from '../../../generated/messages/ts/flightLayout.ts';
import {
  Buttons,
  Dress,
  Hello,
  Input,
  Inputs,
  ShipButtons,
  ShipInput,
  ToRoom,
  ToRoomBody,
} from '../../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import {
  BODY_CROUCHED,
  BODY_ELAPSED,
  BODY_FACING,
  BODY_FROM_X,
  BODY_FROM_Y,
  BODY_FROM_Z,
  BODY_LIP,
  BODY_MODE,
  BODY_SETTLED,
  BODY_TICKS,
  BODY_TO_X,
  BODY_TO_Y,
  BODY_TO_Z,
  BODY_VX,
  BODY_VY,
  BODY_VZ,
  BODY_X,
  BODY_Y,
  BODY_Z,
  MODES,
} from '../../../generated/messages/ts/walkerLayout.ts';
import type { ArmsHeld, Fighter as Fought, Held } from '../rules/combat.ts';
import type { Held as ShipHeld, World } from '../rules/flight.ts';

/** A player's first message from the room: its protocol, their number, and its rates. */
export interface Welcome {
  readonly kind: 'welcome';
  readonly protocol: number;
  readonly player: number;
  readonly tickHz: number;
  readonly snapshotEvery: number;
}

/** The room after a tick, built on `base` (0: on nothing): the fighters changed since, by player, the player's own
 *  always, each with nothing yet of what its body reads as or its arms did; the number of their last input it took;
 *  the players gone since the base; everyone else's dress shown since it, by player, as their page wrote it; the
 *  others' crafts changed since, by player, for those who fly, whole or `craftChanges` since the base; and the player's
 *  own world when they fly, with no hits: `world` whole, or `changes` since the base. */
export interface Snapshot {
  readonly kind: 'snapshot';
  readonly tick: number;
  readonly base: number;
  readonly acknowledged: number;
  readonly bodies: ReadonlyMap<number, Fought>;
  readonly gone: readonly number[];
  readonly dressed: ReadonlyMap<number, string>;
  readonly crafts: ReadonlyMap<number, Float64Array>;
  readonly craftChanges: ReadonlyMap<number, Changes>;
  readonly world: World | null;
  readonly changes: Changes | null;
}

/** A world's numbers that changed since a snapshot's base: a bit set in `changed` for each, the first number's the
 *  lowest bit of the first byte, and the numbers, in order. */
export interface Changes {
  readonly changed: Uint8Array;
  readonly numbers: Float64Array;
}

/** `base`, the numbers a page held of a world, or a craft, with `changes` laid over its first `count` and none past
 *  them: a world's hits. */
export function laidOver(base: Float64Array, changes: Changes, count = HITS_AT): Float64Array {
  const laid = Float64Array.from(base);
  laid.fill(0, count);
  let next = 0;
  for (let number = 0; number < count; number++) {
    if ((changes.changed[number >> 3] ?? 0) & (1 << (number & 7))) laid[number] = changes.numbers[next++] ?? Number.NaN;
  }
  return laid;
}

/** One tick's input as it is sent: its number, the room tick of the newest snapshot the page held, and the controls:
 *  a fighter's, or a ship's. */
export interface Sent<Controls = Held> {
  readonly sequence: number;
  readonly seen: number;
  readonly controls: Controls;
}

/** The first message on a socket: this build's protocol, the ticket to join with, empty alone, and whether the player
 *  joins in a ship. */
export function helloBytes(ticket: string, flies: boolean): Uint8Array<ArrayBuffer> {
  const builder = new Builder(128);
  const hello = Hello.createHello(builder, PROTOCOL, builder.createString(ticket), flies);
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Hello, hello));
  return builder.asUint8Array().slice();
}

/** Inputs, oldest first. */
export function inputsBytes(inputs: readonly Sent[]): Uint8Array<ArrayBuffer> {
  const builder = new Builder(64 + inputs.length * 48);
  Inputs.startInputsVector(builder, inputs.length);
  // A vector of structs is written from its end.
  for (const { sequence, seen, controls } of [...inputs].reverse()) {
    const { forward, sideways, yaw, run, crouch, jump, arms } = controls;
    const [ask, buttons, pitch] = [ASKS.indexOf(arms.ask), buttonsOf(arms), arms.pitch];
    Input.createInput(builder, sequence, BigInt(seen), forward, sideways, yaw, pitch, run, crouch, jump, ask, buttons);
  }
  const body = Inputs.createInputs(builder, builder.endVector(), 0);
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Inputs, body));
  return builder.asUint8Array().slice();
}

/** A ship's inputs, oldest first: in their own vector, the walker's left out. */
export function shipInputsBytes(inputs: readonly Sent<ShipHeld>[]): Uint8Array<ArrayBuffer> {
  const builder = new Builder(64 + inputs.length * 72);
  Inputs.startShipsVector(builder, inputs.length);
  for (const { sequence, seen, controls: held } of [...inputs].reverse()) {
    const { forward, strafe, lift, yaw, pitch, roll } = held;
    const buttons = [
      [held.boost, ShipButtons.Boost],
      [held.gear, ShipButtons.Gear],
      [held.blaster, ShipButtons.Blaster],
      [held.missile, ShipButtons.Missile],
      [held.phaser, ShipButtons.Phaser],
    ].reduce<number>((all, [down, bit]) => (down ? all | Number(bit) : all), 0) as ShipButtons;
    ShipInput.createShipInput(builder, sequence, BigInt(seen), forward, strafe, lift, yaw, pitch, roll, buttons);
  }
  const body = Inputs.createInputs(builder, 0, builder.endVector());
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Inputs, body));
  return builder.asUint8Array().slice();
}

/** The buttons `arms` holds, as bits: any of the flags together, which their type, each flag alone, does not name. */
function buttonsOf({ swing, fire, aim, reload }: ArmsHeld): Buttons {
  const bits: [boolean, number][] = [
    [swing.pressed, Buttons.SwingPressed],
    [swing.held, Buttons.SwingHeld],
    [fire.pressed, Buttons.FirePressed],
    [fire.held, Buttons.FireHeld],
    [aim, Buttons.Aim],
    [reload, Buttons.Reload],
  ];
  return bits.reduce<number>((held, [down, bit]) => (down ? held | bit : held), 0) as Buttons;
}

/** What the player wears, as this page writes it, for the room to pass on. */
export function dressBytes(dress: string): Uint8Array<ArrayBuffer> {
  const builder = new Builder(64 + dress.length);
  const body = Dress.createDress(builder, builder.createString(dress));
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Dress, body));
  return builder.asUint8Array().slice();
}

function welcomeOf(message: FromRoom): Welcome | null {
  const read = message.body(new Greeting()) as Greeting | null;
  if (read === null) return null;
  const [protocol, player] = [read.protocol(), read.player()];
  return { kind: 'welcome', protocol, player, tickHz: read.tickHz(), snapshotEvery: read.snapshotEvery() };
}

/** The fighter a message's fighter holds, or null for one whose body is in no mode the walker has or has a number
 *  that is not finite, which no step of the room's makes. Its arms are as the room sent them: combat refuses arms no
 *  step makes as it fills them in. */
function fighterOf(fighter: Fighter): Fought | null {
  const [read, arms] = [fighter.body(), fighter.arms()];
  if (!read || !arms) return null;
  const body = new Float64Array(FIGHTER_FLOATS);
  [body[BODY_X], body[BODY_Y], body[BODY_Z]] = [read.x(), read.y(), read.z()];
  [body[BODY_VX], body[BODY_VY], body[BODY_VZ], body[BODY_FACING]] = [read.vx(), read.vy(), read.vz(), read.facing()];
  [body[BODY_MODE], body[BODY_CROUCHED], body[BODY_SETTLED]] = [read.mode(), read.crouched() ? 1 : 0, read.settled()];
  [body[BODY_FROM_X], body[BODY_FROM_Y], body[BODY_FROM_Z]] = [read.fromX(), read.fromY(), read.fromZ()];
  [body[BODY_TO_X], body[BODY_TO_Y], body[BODY_TO_Z], body[BODY_LIP]] = [
    read.toX(),
    read.toY(),
    read.toZ(),
    read.lip(),
  ];
  [body[BODY_ELAPSED], body[BODY_TICKS]] = [read.elapsed(), read.ticks()];
  body.set(armsFloats(arms), FIGHTER_ARMS);
  return MODES.includes(read.mode()) && body.every(Number.isFinite) ? body : null;
}

/** The arms' numbers a message's arms hold, in combat's layout, with nothing of what they did. */
function armsFloats(arms: Arms): number[] {
  const floats = Array<number>(ARMS_FLOATS).fill(0);
  const numbers: [number, number][] = [
    [ARMS_WANTED, arms.wanted()],
    [ARMS_LAST, arms.last()],
    [ARMS_HAND, arms.hand()],
    [ARMS_MOVING, arms.moving()],
    [ARMS_DRAWING, Number(arms.drawing())],
    [ARMS_MOVED, arms.moved()],
    [ARMS_KEPT, arms.kept()],
    [ARMS_WAY, arms.way()],
    [ARMS_SWINGING, Number(arms.swinging())],
    [ARMS_SWUNG, arms.swung()],
    [ARMS_RESTED, arms.rested()],
    [ARMS_SWINGS, arms.swings()],
    [ARMS_RIFLE, arms.rifle()],
    [ARMS_CLOCK, arms.clock()],
    [ARMS_FRAME, arms.frame()],
    [ARMS_FED, arms.fed()],
    [ARMS_LEFT, arms.left()],
    [ARMS_SPENT, arms.spent()],
    [ARMS_ASKED, Number(arms.asked())],
    [ARMS_HOLDING, Number(arms.holding())],
    [ARMS_RAISED, arms.raised()],
    [ARMS_YAW, arms.yaw()],
    [ARMS_PITCH, arms.pitch()],
  ];
  for (const [index, number] of numbers) floats[index] = number;
  return floats;
}

function snapshotOf(message: FromRoom): Snapshot | null {
  const read = message.body(new Shot()) as Shot | null;
  if (read === null) return null;
  const bodies = new Map<number, Fought>();
  const fighter = new Fighter();
  for (let index = 0; index < read.fightersLength(); index++) {
    if (read.fighters(index, fighter) === null) return null;
    const floats = fighterOf(fighter);
    if (floats === null) return null;
    bodies.set(fighter.player(), floats);
  }
  const dressed = new Map<number, string>();
  const one = new Dressed();
  for (let index = 0; index < read.dressedLength(); index++) {
    if (read.dressed(index, one) === null) return null;
    dressed.set(one.player(), one.dress() ?? '');
  }
  const crafts = new Map<number, Float64Array>();
  const flying = new Flying();
  const craftChanges = new Map<number, Changes>();
  for (let index = 0; index < read.flyingLength(); index++) {
    if (read.flying(index, flying) === null) return null;
    const changed = flying.changedArray();
    const craft = changed
      ? changesOf(changed, flying.craftArray(), CRAFT_FLOATS)
      : numbersOf(flying.craftArray(), CRAFT_FLOATS);
    if (craft === null) return null;
    if (craft instanceof Float64Array) crafts.set(flying.player(), craft);
    else craftChanges.set(flying.player(), craft);
  }
  let [world, changes]: [World | null, Changes | null] = [null, null];
  const changed = read.worldChangedArray();
  if (changed) {
    changes = changesOf(changed, read.worldArray(), HITS_AT);
    if (changes === null) return null;
  } else if (read.worldLength() > 0) {
    world = new Float64Array(WORLD_FLOATS);
    const sent = numbersOf(read.worldArray(), HITS_AT);
    if (sent === null) return null;
    world.set(sent);
  }
  const [tick, base, gone] = [Number(read.tick()), Number(read.base()), Array.from(read.goneArray() ?? [])];
  const acknowledged = read.acknowledged();
  return { kind: 'snapshot', tick, base, acknowledged, bodies, gone, dressed, crafts, craftChanges, world, changes };
}

/** `count` numbers as sent, copied off the message; null for any other count or a number that is not finite, which no
 *  step of the room's makes. The flight refuses the rest of what no step makes as it steps them. */
/** The numbers that changed in `count` of them: as many as the bits set, none past the last, each finite. */
function changesOf(changed: Uint8Array, sent: Float64Array | null, count: number): Changes | null {
  const set = Array.from(changed, (byte) => bitsIn(byte)).reduce((sum, bits) => sum + bits, 0);
  const numbers = numbersOf(sent ?? new Float64Array(), set);
  if (changed.length !== Math.ceil(count / 8) || numbers === null) return null;
  if ((changed.at(-1) ?? 0) >> (count - 8 * (changed.length - 1))) return null;
  return { changed: Uint8Array.from(changed), numbers };
}

/** How many bits are set in `byte`. */
function bitsIn(byte: number): number {
  let bits = 0;
  for (let rest = byte; rest > 0; rest >>= 1) bits += rest & 1;
  return bits;
}

function numbersOf(sent: Float64Array | null, count: number): Float64Array | null {
  return sent?.length === count && sent.every(Number.isFinite) ? Float64Array.from(sent) : null;
}

/** A room's message, or null for bytes that are none: flatc's TypeScript reads without a verifier, so whatever it
 *  throws on is none too. */
export function readFromRoom(bytes: Uint8Array): Welcome | Snapshot | null {
  const buffer = new ByteBuffer(bytes);
  try {
    if (bytes.length < 8 || !FromRoom.bufferHasIdentifier(buffer)) return null;
    const message = FromRoom.getRootAsFromRoom(buffer);
    switch (message.bodyType()) {
      case FromRoomBody.Welcome:
        return welcomeOf(message);
      case FromRoomBody.Snapshot:
        return snapshotOf(message);
      case FromRoomBody.NONE:
      default:
        return null;
    }
  } catch {
    return null;
  }
}
