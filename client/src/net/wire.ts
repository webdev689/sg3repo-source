// The messages between the game and its room, written and read with flatc's code from the schemas both sides share,
// so the page and the room cannot read them apart. Bodies cross as the walker holds them, exact, so a prediction can
// match the room's word to the bit; what a body reads as does not cross, and the page's walker fills it in.

import { Builder, ByteBuffer } from 'flatbuffers';
import {
  Body,
  Dressed,
  FromRoom,
  FromRoomBody,
  Snapshot as Shot,
  Welcome as Greeting,
} from '../../../generated/messages/ts/from_room.ts';
import { Dress, Hello, Input, Inputs, ToRoom, ToRoomBody } from '../../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import {
  BODY_CROUCHED,
  BODY_ELAPSED,
  BODY_FACING,
  BODY_FLOATS,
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
import type { Body as WalkerBody, Held } from '../rules/walker.ts';

/** A player's first message from the room: its protocol, their number, and its rates. */
export interface Welcome {
  readonly kind: 'welcome';
  readonly protocol: number;
  readonly player: number;
  readonly tickHz: number;
  readonly snapshotEvery: number;
}

/** The room after a tick, built on `base` (0: on nothing): the bodies changed since, the player's own always, each
 *  with nothing yet of what it reads as; the number of their last input it took; the players gone since the base;
 *  and everyone else's dress shown since it, by player, as their page wrote it. */
export interface Snapshot {
  readonly kind: 'snapshot';
  readonly tick: number;
  readonly base: number;
  readonly acknowledged: number;
  readonly bodies: ReadonlyMap<number, WalkerBody>;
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
    const { forward, sideways, yaw, run, crouch, jump } = controls;
    Input.createInput(builder, sequence, BigInt(seen), forward, sideways, yaw, run, crouch, jump);
  }
  const body = Inputs.createInputs(builder, builder.endVector());
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Inputs, body));
  return builder.asUint8Array().slice();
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

/** The walker's body a message's body holds, or null for one in no mode the walker has or with a number that is not
 *  finite, which no step of the room's makes. */
function bodyOf(read: Body): WalkerBody | null {
  const body = new Float64Array(BODY_FLOATS);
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
  return MODES.includes(read.mode()) && body.every(Number.isFinite) ? body : null;
}

function snapshotOf(message: FromRoom): Snapshot | null {
  const read = message.body(new Shot()) as Shot | null;
  if (read === null) return null;
  const bodies = new Map<number, WalkerBody>();
  const body = new Body();
  for (let index = 0; index < read.bodiesLength(); index++) {
    if (read.bodies(index, body) === null) return null;
    const walker = bodyOf(body);
    if (walker === null) return null;
    bodies.set(body.player(), walker);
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
