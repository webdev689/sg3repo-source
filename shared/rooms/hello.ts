// A socket's first message, read by the host before the room hears of the player: which protocol the page speaks, the
// ticket it joins with, and the settings its player's run is made with. The host has already held it to the room's
// most bytes; flatc's TypeScript reads without a verifier, so anything it throws on, or any shape but a hello, is no
// hello.

import { ByteBuffer } from 'flatbuffers';
import { Hello, ToRoom, ToRoomBody } from '../../generated/messages/ts/to_room.ts';

export interface HelloRead {
  readonly protocol: number;
  /** Empty when the page plays alone. */
  readonly ticket: string;
  /** The settings' flags, as the room takes them. */
  readonly options: number;
}

/** A hello from its bytes; null for anything else. */
export function readHello(bytes: Uint8Array): HelloRead | null {
  const buffer = new ByteBuffer(bytes);
  try {
    if (bytes.length < 8 || !ToRoom.bufferHasIdentifier(buffer)) return null;
    const message = ToRoom.getRootAsToRoom(buffer);
    const hello = new Hello();
    if (message.bodyType() !== ToRoomBody.Hello || message.body(hello) === null) return null;
    return { protocol: hello.protocol(), ticket: hello.ticket() ?? '', options: hello.options() };
  } catch {
    return null;
  }
}
