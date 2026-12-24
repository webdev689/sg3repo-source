// The messages between a page and the room of its Company's mission: what the page says at the pads and the turns its
// commander takes, and the Company, the mission's ground and what everyone did as the room tells them.

import { Builder } from 'flatbuffers';
import { Frames, type FromRoom, Ground, Rally as Rallied } from '../../../generated/messages/ts/from_room.ts';
import { Say as Said, ToRoom, ToRoomBody, Turns } from '../../../generated/messages/ts/to_room.ts';
import type { FlownGround, Rally, Say } from '../../../shared/rooms/rally.ts';

/** The Company, as it stands. */
export interface Rallying {
  readonly kind: 'rally';
  readonly rally: Rally;
}
/** The ground of the mission the page is on, where the page's own came out otherwise. */
export interface Grounded {
  readonly kind: 'ground';
  readonly ground: FlownGround;
}
/** What the room took since it last said, and the number of the page's newest turn it has. */
export interface Taken {
  readonly kind: 'frames';
  readonly received: number;
  readonly stretches: readonly Uint8Array[];
}

function finished(builder: Builder, type: ToRoomBody, body: number): Uint8Array<ArrayBuffer> {
  ToRoom.finishToRoomBuffer(builder, ToRoom.createToRoom(builder, type, body));
  return builder.asUint8Array().slice();
}

export function sayBytes(say: Say): Uint8Array<ArrayBuffer> {
  const builder = new Builder(1024);
  return finished(builder, ToRoomBody.Say, Said.createSay(builder, builder.createString(JSON.stringify(say))));
}

export function turnsBytes(turns: Uint8Array): Uint8Array<ArrayBuffer> {
  const builder = new Builder(64 + turns.length);
  return finished(builder, ToRoomBody.Turns, Turns.createTurns(builder, Turns.createBytesVector(builder, turns)));
}

export function rallyOf(message: FromRoom): Rallying | null {
  const read = message.body(new Rallied()) as Rallied | null;
  return read && { kind: 'rally', rally: JSON.parse(read.json() ?? '') as Rally };
}

export function groundOf(message: FromRoom): Grounded | null {
  const read = message.body(new Ground()) as Ground | null;
  const [land, orders] = [read?.landArray(), read?.ordersArray()];
  return land && orders ? { kind: 'ground', ground: { land: land.slice(), orders: orders.slice() } } : null;
}

export function takenOf(message: FromRoom): Taken | null {
  const read = message.body(new Frames()) as Frames | null;
  if (!read) return null;
  const stretches = Array.from(
    { length: read.stretchesLength() },
    (_none, index) => read.stretches(index)!.bytesArray()?.slice() ?? new Uint8Array(),
  );
  return { kind: 'frames', received: read.received(), stretches };
}
