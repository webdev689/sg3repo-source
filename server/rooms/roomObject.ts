import { DurableObject } from 'cloudflare:workers';
import room from '../../generated/wasm/room.wasm';
import { realClock } from '../../shared/rooms/clock.ts';
import { openRoomDoor } from '../../shared/rooms/roomDoor.ts';
import { PLACEHOLDER_AWAY_MS, RoomHost, type Socket } from '../../shared/rooms/roomHost.ts';
import { addressKey, addressOf } from '../accounts/address.ts';
import { roomOf } from './front.ts';
import type { Env } from './worker.ts';

/**
 * One room online: a Durable Object for each room's name, holding the room in its memory alone and its players'
 * sockets beside it. Sockets are accepted the standard way, not to hibernate: a room ticks 60 times a second while
 * anyone plays, which keeps it awake, and with no one in there is no socket to keep. The Worker has already turned
 * away every join no room would take.
 */
export class RoomObject extends DurableObject<Env> {
  /** Made at the first join, so an object asked for without one holds no WebAssembly. */
  private host: RoomHost | null = null;

  override fetch(request: Request): Response {
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    server.accept();
    server.binaryType = 'arraybuffer';
    const name = roomOf(request.url) ?? '';
    this.host ??= new RoomHost(openRoomDoor(room), {
      clock: realClock,
      signIn: (ticket) => this.env.ACCOUNTS.redeem(ticket, name),
      failed: () => this.ctx.abort('the room failed'),
      awayMs: PLACEHOLDER_AWAY_MS,
    });
    const host = this.host;
    const socket: Socket = { send: (bytes) => server.send(bytes), close: (code, reason) => server.close(code, reason) };
    server.addEventListener('message', (event) => host.message(socket, event.data));
    server.addEventListener('close', () => host.closed(socket));
    server.addEventListener('error', () => host.closed(socket));
    host.open(socket, addressKey(addressOf(request)));
    return new Response(null, { status: 101, webSocket: client });
  }
}
