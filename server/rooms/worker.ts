import { CLOSES, type Close } from '../../shared/rooms/closes.ts';
import { COURT } from '../../shared/rooms/roomNames.ts';
import type { ForRooms } from '../accounts/worker.ts';
import { front, joinCopy } from './front.ts';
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

/** Takes a join to close it at once, with a code and words the page reads. */
function refused(why: Close): Response {
  const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
  server.accept();
  server.close(why.code, why.reason);
  return new Response(null, { status: 101, webSocket: client });
}

/** Answers `/health`, and sends each join of `/room/<name>` the Worker does not turn away to that room's object: the
 *  city's to its first copy with a place. */
export default {
  async fetch(request, env) {
    const decided = await front(request, env);
    if ('answer' in decided) return decided.answer;
    if ('refuse' in decided) return refused(decided.refuse);
    const join = (name: string) => env.ROOMS.getByName(name).fetch(request);
    if (decided.room !== COURT) return join(decided.room);
    return (await joinCopy(join)) ?? refused(CLOSES.full);
  },
} satisfies ExportedHandler<Env>;
