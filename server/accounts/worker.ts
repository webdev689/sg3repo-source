import { WorkerEntrypoint } from 'cloudflare:workers';
import { handle } from './api.ts';
import { sweep } from './housekeeping.ts';
import { type Redeemed, redeem } from './tickets.ts';

/** The bindings `wrangler.jsonc` declares. */
interface Env {
  readonly DB: D1Database;
  readonly SIGN_INS: RateLimit;
  readonly TOKENS: RateLimit;
  readonly COMMIT: string;
}

/**
 * For the rooms alone, reached through their service binding and never from the web: whose a join ticket is. The
 * rooms trust its answer, and it trusts the rooms, as the binding is the only way in.
 */
export class Tickets extends WorkerEntrypoint<Env> {
  redeem(ticket: string, room: string): Promise<Redeemed | null> {
    return redeem(this.env.DB, ticket, room, Date.now());
  }
}

export default {
  fetch(request, env) {
    const deps = { database: env.DB, now: Date.now, signIns: env.SIGN_INS, tokens: env.TOKENS, commit: env.COMMIT };
    return handle(request, deps);
  },
  async scheduled(_controller, env) {
    await sweep(env.DB, Date.now());
  },
} satisfies ExportedHandler<Env>;
