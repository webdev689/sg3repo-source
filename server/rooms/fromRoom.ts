// What every shared room's messages to its pages have in common: how each is finished, and the welcome.

import { Builder } from 'flatbuffers';
import { FromRoom, FromRoomBody, Welcome } from '../../generated/messages/ts/from_room.ts';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';

/** The bytes of the message whose `body`, of this `type`, was built last. */
export function finished(builder: Builder, type: FromRoomBody, body: number): Uint8Array {
  FromRoom.finishFromRoomBuffer(builder, FromRoom.createFromRoom(builder, type, body));
  return builder.asUint8Array().slice();
}

/** The welcome a page is given as it joins. */
export function welcomeBytes(player: number, tickHz: number): Uint8Array {
  const builder = new Builder(64);
  return finished(builder, FromRoomBody.Welcome, Welcome.createWelcome(builder, PROTOCOL, player, tickHz, 0, 0));
}
