import type { ForRooms } from '../accounts/worker.ts';
import { front } from './front.ts';
import { RoomObject } from './roomObject.ts';

export { RoomObject };

/** The bindings `wrangler.jsonc` declares. */
export interface Env {
  readonly ROOMS: DurableObjectNamespace<RoomObject>;
  /** The accounts' `ForRooms`, which say whose a join ticket is and keep each account's saves. */
  readonly ACCOUNTS: Service<ForRooms>;
  /** Joins counted by address at Cloudflare. */
  readonly JOINS: RateLimit;
  /** Joins counted by network at Cloudflare. */
  readonly NETWORK_JOINS: RateLimit;
  readonly PAGES: string;
  readonly COMMIT: string;
}

/** Answers `/health`, and sends each join of `/room/<name>` the Worker does not turn away to that room's object. */
export default {
  async fetch(request, env) {
    const decided = await front(request, env);
    if ('room' in decided) return env.ROOMS.getByName(decided.room).fetch(request);
    if ('answer' in decided) return decided.answer;
    // Taken to be closed at once, with a code and words the page reads.
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    server.accept();
    server.close(decided.refuse.code, decided.refuse.reason);
    return new Response(null, { status: 101, webSocket: client });
  },
} satisfies ExportedHandler<Env>;
