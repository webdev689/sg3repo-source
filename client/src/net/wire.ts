// The messages between the game and its room, written and read with flatc's code from the schemas both sides share,
// so the page and the room cannot read them apart. Fighters cross as combat holds them, exact, so a prediction can
// match the room's word to the bit; what a body reads as and what the arms did do not cross, and the page's combat
// fills them in.

import { Builder, ByteBuffer } from 'flatbuffers';
import {
  type Arms,
  Dressed,
  Fighter,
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
import { Buttons, Dress, Hello, Input, Inputs, ToRoom, ToRoomBody } from '../../../generated/messages/ts/to_room.ts';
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
 *  the players gone since the base; and everyone else's dress shown since it, by player, as their page wrote it. */
export interface Snapshot {
  readonly kind: 'snapshot';
  readonly tick: number;
  readonly base: number;
  readonly acknowledged: number;
  readonly bodies: ReadonlyMap<number, Fought>;
  readonly gone: readonly number[];
  readonly dressed: ReadonlyMap<number, string>;
}

/** One tick's input as it is sent: its number, the room tick of the newest snapshot the page held, and the controls. */
export interface Sent {
  readonly sequence: number;
  readonly seen: number;
  readonly controls: Held;
}

/** The first message on a socket: this build's protocol and the ticket to join with, empty alone. */
export function helloBytes(ticket: string): Uint8Array<ArrayBuffer> {
  const builder = new Builder(128);
  const hello = Hello.createHello(builder, PROTOCOL, builder.createString(ticket));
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
  const body = Inputs.createInputs(builder, builder.endVector());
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
  const [tick, base, gone] = [Number(read.tick()), Number(read.base()), Array.from(read.goneArray() ?? [])];
  return { kind: 'snapshot', tick, base, acknowledged: read.acknowledged(), bodies, gone, dressed };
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
