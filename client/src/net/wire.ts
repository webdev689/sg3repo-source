// The messages between the game and its room, written and read with flatc's code from the schemas both sides share,
// so the page and the room cannot read them apart. Bodies cross as the rules hold them, exact, so a prediction can
// match the room's word to the bit.

import { Builder, ByteBuffer } from 'flatbuffers';
import {
  Body,
  FromRoom,
  FromRoomBody,
  Snapshot as Shot,
  Welcome as Greeting,
} from '../../../generated/messages/ts/from_room.ts';
import { Hello, Input, Inputs, ToRoom, ToRoomBody } from '../../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { type Controls, type Probe, probeOf } from '../rules/rules.ts';

/** A player's first message from the room: its protocol, their number, its clock, and its rates. */
export interface Welcome {
  readonly kind: 'welcome';
  readonly protocol: number;
  readonly player: number;
  readonly tick: number;
  readonly tickHz: number;
  readonly snapshotEvery: number;
}

/** The room after a tick, built on `base` (0: on nothing): the bodies changed since, the player's own always; the
 *  number of their last input it took; whether it holds their inputs; and the players gone since the base. */
export interface Snapshot {
  readonly kind: 'snapshot';
  readonly tick: number;
  readonly base: number;
  readonly acknowledged: number;
  readonly held: boolean;
  readonly bodies: ReadonlyMap<number, Probe>;
  readonly gone: readonly number[];
}

/** One tick's input as it is sent: its number, the room tick of the newest snapshot the page held, and the controls. */
export interface Sent {
  readonly sequence: number;
  readonly seen: number;
  readonly controls: Controls;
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
  const builder = new Builder(64 + inputs.length * 32);
  Inputs.startInputsVector(builder, inputs.length);
  // A vector of structs is written from its end.
  for (const { sequence, seen, controls } of [...inputs].reverse())
    Input.createInput(builder, sequence, BigInt(seen), controls.x, controls.y);
  const body = Inputs.createInputs(builder, builder.endVector());
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Inputs, body));
  return builder.asUint8Array().slice();
}

function welcomeOf(message: FromRoom): Welcome | null {
  const read = message.body(new Greeting()) as Greeting | null;
  if (read === null) return null;
  const [protocol, player, tick] = [read.protocol(), read.player(), Number(read.tick())];
  return { kind: 'welcome', protocol, player, tick, tickHz: read.tickHz(), snapshotEvery: read.snapshotEvery() };
}

function snapshotOf(message: FromRoom): Snapshot | null {
  const read = message.body(new Shot()) as Shot | null;
  if (read === null) return null;
  const bodies = new Map<number, Probe>();
  const body = new Body();
  for (let index = 0; index < read.bodiesLength(); index++) {
    if (read.bodies(index, body) === null) return null;
    bodies.set(body.player(), probeOf(body.x(), body.y(), body.vx(), body.vy()));
  }
  const [tick, base, gone] = [Number(read.tick()), Number(read.base()), Array.from(read.goneArray() ?? [])];
  return { kind: 'snapshot', tick, base, acknowledged: read.acknowledged(), held: read.held(), bodies, gone };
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
