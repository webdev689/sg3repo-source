// A page's side of the messages for the tests, written and read with flatc's TypeScript as a page does, and a socket
// that keeps what the room sends it.

import { Builder, ByteBuffer } from 'flatbuffers';
import { Body, FromRoom, FromRoomBody, Snapshot, Welcome } from '../../generated/messages/ts/from_room.ts';
import { Hello, Input, Inputs, ToRoom, ToRoomBody } from '../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import * as layout from '../../generated/messages/ts/walkerLayout.ts';
import type { Close } from './closes.ts';
import type { Socket } from './roomHost.ts';

/** One tick's input as a page holds it: what is not held is let go, a bearing of north. */
export interface PageInput {
  readonly sequence: number;
  readonly seen: bigint;
  readonly forward?: number;
  readonly sideways?: number;
  readonly yaw?: number;
  readonly run?: boolean;
  readonly crouch?: boolean;
  readonly jump?: boolean;
}

export interface WelcomeRead {
  readonly protocol: number;
  readonly player: number;
  readonly tickHz: number;
  readonly snapshotEvery: number;
}

export interface SnapshotRead {
  readonly tick: bigint;
  readonly acknowledged: number;
  /** Each body's feet, and all its numbers in the walker's layout, what it reads as left at 0. */
  readonly bodies: readonly { readonly player: number; readonly x: number; readonly y: number; body: Float64Array }[];
  readonly gone: readonly number[];
}

export function helloBytes(ticket: string, protocol = PROTOCOL): Uint8Array {
  const builder = new Builder(128);
  const hello = Hello.createHello(builder, protocol, builder.createString(ticket));
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Hello, hello));
  return builder.asUint8Array().slice();
}

/** Inputs, oldest first, as a page sends its newest each time. */
export function inputsBytes(inputs: readonly PageInput[]): Uint8Array {
  const builder = new Builder(512);
  Inputs.startInputsVector(builder, inputs.length);
  for (const { sequence, seen, forward = 0, sideways = 0, yaw = 0, run = false, crouch = false, jump = false } of [
    ...inputs,
  ].reverse())
    Input.createInput(builder, sequence, seen, forward, sideways, yaw, run, crouch, jump);
  const body = Inputs.createInputs(builder, builder.endVector());
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Inputs, body));
  return builder.asUint8Array().slice();
}

/** A room's message: a welcome or a snapshot. */
export function readFromRoom(bytes: Uint8Array): { welcome: WelcomeRead } | { snapshot: SnapshotRead } {
  const buffer = new ByteBuffer(bytes);
  if (!FromRoom.bufferHasIdentifier(buffer)) throw new Error('not a message from a room');
  const message = FromRoom.getRootAsFromRoom(buffer);
  if (message.bodyType() === FromRoomBody.Welcome) {
    const welcome = new Welcome();
    message.body(welcome);
    const [protocol, player] = [welcome.protocol(), welcome.player()];
    return { welcome: { protocol, player, tickHz: welcome.tickHz(), snapshotEvery: welcome.snapshotEvery() } };
  }
  const snapshot = new Snapshot();
  message.body(snapshot);
  const bodies = Array.from({ length: snapshot.bodiesLength() }, (_body, index) => {
    const read = snapshot.bodies(index, new Body()) ?? new Body();
    const body = new Float64Array(layout.BODY_FLOATS);
    [body[layout.BODY_X], body[layout.BODY_Y], body[layout.BODY_Z]] = [read.x(), read.y(), read.z()];
    [body[layout.BODY_VX], body[layout.BODY_VY], body[layout.BODY_VZ]] = [read.vx(), read.vy(), read.vz()];
    [body[layout.BODY_FACING], body[layout.BODY_MODE]] = [read.facing(), read.mode()];
    [body[layout.BODY_CROUCHED], body[layout.BODY_SETTLED]] = [Number(read.crouched()), read.settled()];
    [body[layout.BODY_FROM_X], body[layout.BODY_FROM_Y], body[layout.BODY_FROM_Z]] = [
      read.fromX(),
      read.fromY(),
      read.fromZ(),
    ];
    [body[layout.BODY_TO_X], body[layout.BODY_TO_Y], body[layout.BODY_TO_Z]] = [read.toX(), read.toY(), read.toZ()];
    [body[layout.BODY_LIP], body[layout.BODY_ELAPSED], body[layout.BODY_TICKS]] = [
      read.lip(),
      read.elapsed(),
      read.ticks(),
    ];
    return { player: read.player(), x: read.x(), y: read.y(), body };
  });
  const gone = Array.from(snapshot.goneArray() ?? []);
  return { snapshot: { tick: snapshot.tick(), acknowledged: snapshot.acknowledged(), bodies, gone } };
}

/** A socket that keeps what the room sends it, and how it was closed. */
export class PageSocket implements Socket {
  readonly received: Uint8Array[] = [];
  closed: Close | null = null;

  send(bytes: Uint8Array): void {
    this.received.push(bytes.slice());
  }

  close(code: number, reason: string): void {
    this.closed = { code, reason };
  }

  /** Everything received, read. */
  read(): ReturnType<typeof readFromRoom>[] {
    return this.received.map(readFromRoom);
  }

  /** The snapshots received, read. */
  snapshots(): SnapshotRead[] {
    return this.read().flatMap((message) => ('snapshot' in message ? [message.snapshot] : []));
  }
}
