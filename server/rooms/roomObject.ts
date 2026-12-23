import { DurableObject } from 'cloudflare:workers';
import room from '../../generated/wasm/room.wasm';
import { realClock } from '../../shared/rooms/clock.ts';
import { openRoomDoor } from '../../shared/rooms/roomDoor.ts';
import { KEEP_APART_MS, PLACEHOLDER_AWAY_MS, RoomHost, type Saves, type Socket } from '../../shared/rooms/roomHost.ts';
import { COURT, COURT_PLACES, savedGame } from '../../shared/rooms/roomNames.ts';
import { addressOf, networkKey } from '../accounts/address.ts';
import { openCourtDoor } from './court.ts';
import { COPY_FULL, roomOf } from './front.ts';
import type { Env } from './worker.ts';

/**
 * One room online: a Durable Object for each room's name, holding the room in its memory alone and its players'
 * sockets beside it. Sockets are accepted the standard way, not to hibernate: a room ticks while anyone plays, which
 * keeps it awake, and with no one in there is no socket to keep. The Worker has already turned away every join no room
 * would take; a copy of the city with no place left says so, for the Worker to ask the next. Each player's file is
 * loaded from the accounts as they join, and each file their run saves is kept there.
 */
export class RoomObject extends DurableObject<Env> {
  /** Made at the first join, so an object asked for without one holds no WebAssembly. */
  private host: RoomHost | null = null;

  override fetch(request: Request): Response {
    const name = roomOf(request.url) ?? '';
    // Judged on the sockets held, those still signing in too, so two who join at once do not both take the last place.
    if (name === COURT && (this.host?.held ?? 0) >= COURT_PLACES) return new Response(null, { status: COPY_FULL });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    server.accept();
    server.binaryType = 'arraybuffer';
    const accounts = this.env.ACCOUNTS;
    const saves: Saves = {
      load: ({ account, slot }) => accounts.loadSave(account, savedGame(slot)),
      keep: ({ account, slot }, file) => accounts.keepSave(account, savedGame(slot), file),
    };
    this.host ??= new RoomHost(name === COURT ? openCourtDoor() : openRoomDoor(room), {
      clock: realClock,
      signIn: (ticket) => accounts.redeem(ticket, name),
      saves,
      failed: () => this.ctx.abort('the room failed'),
      awayMs: PLACEHOLDER_AWAY_MS,
      keepApartMs: KEEP_APART_MS,
    });
    const host = this.host;
    const socket: Socket = { send: (bytes) => server.send(bytes), close: (code, reason) => server.close(code, reason) };
    server.addEventListener('message', (event) => host.message(socket, event.data));
    server.addEventListener('close', () => host.closed(socket));
    server.addEventListener('error', () => host.closed(socket));
    host.open(socket, networkKey(addressOf(request)));
    return new Response(null, { status: 101, webSocket: client });
  }
}
