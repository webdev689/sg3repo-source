// A page's side of the messages for the tests, written and read with flatc's TypeScript as a page does, and a socket
// that keeps what the room sends it.

import { Builder, ByteBuffer } from 'flatbuffers';
import { FromRoom, FromRoomBody, Stepped, Welcome } from '../../generated/messages/ts/from_room.ts';
import {
  Acts,
  type Flags,
  Hello,
  Input,
  Inputs,
  type Options,
  ToRoom,
  ToRoomBody,
} from '../../generated/messages/ts/to_room.ts';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import type { Close } from './closes.ts';
import type { Socket } from './roomHost.ts';

/** One tick's input as a page sends it: its number, its run's fingerprint after it, the move sideways (nothing else
 *  held), and its acts' JSON when it has any. */
export interface PageInput {
  readonly sequence: number;
  readonly fingerprint: bigint;
  readonly x?: number;
  readonly acts?: string;
}

export interface WelcomeRead {
  readonly protocol: number;
  readonly player: number;
  readonly tickHz: number;
  readonly saved: string | null;
  readonly seed: number;
}

export interface SteppedRead {
  readonly sequence: number;
  readonly fingerprint: bigint;
}

export function helloBytes(ticket: string, protocol = PROTOCOL, options = 0): Uint8Array {
  const builder = new Builder(128);
  const hello = Hello.createHello(builder, protocol, builder.createString(ticket), options as Options);
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Hello, hello));
  return builder.asUint8Array().slice();
}

/** Inputs, oldest first, as a page sends its newest each time. */
export function inputsBytes(inputs: readonly PageInput[]): Uint8Array {
  const builder = new Builder(512);
  const acts = inputs.flatMap(({ sequence, acts: json }) =>
    json === undefined ? [] : [Acts.createActs(builder, sequence, builder.createString(json))],
  );
  const actsVector = Inputs.createActsVector(builder, acts);
  Inputs.startInputsVector(builder, inputs.length);
  for (const { sequence, fingerprint, x = 0 } of [...inputs].reverse())
    Input.createInput(builder, sequence, fingerprint, x, 0, 0, 0, 0, 0, 0 as Flags);
  const body = Inputs.createInputs(builder, builder.endVector(), actsVector);
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, ToRoomBody.Inputs, body));
  return builder.asUint8Array().slice();
}

/** A room's message: a welcome, or how the player's run stands. */
export function readFromRoom(bytes: Uint8Array): { welcome: WelcomeRead } | { stepped: SteppedRead } {
  const buffer = new ByteBuffer(bytes);
  if (!FromRoom.bufferHasIdentifier(buffer)) throw new Error('not a message from a room');
  const message = FromRoom.getRootAsFromRoom(buffer);
  if (message.bodyType() === FromRoomBody.Welcome) {
    const welcome = new Welcome();
    message.body(welcome);
    const [protocol, player, tickHz] = [welcome.protocol(), welcome.player(), welcome.tickHz()];
    return { welcome: { protocol, player, tickHz, saved: welcome.saved(), seed: welcome.seed() } };
  }
  const stepped = new Stepped();
  message.body(stepped);
  return { stepped: { sequence: stepped.sequence(), fingerprint: stepped.fingerprint() } };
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

  /** The welcome received first. */
  welcome(): WelcomeRead {
    const first = this.read()[0];
    if (!first || !('welcome' in first)) throw new Error('no welcome');
    return first.welcome;
  }

  /** The answers received, read. */
  answers(): SteppedRead[] {
    return this.read().flatMap((message) => ('stepped' in message ? [message.stepped] : []));
  }
}
