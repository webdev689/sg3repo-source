import { WorkerEntrypoint } from 'cloudflare:workers';
import { handle } from './api.ts';
import { sweep } from './housekeeping.ts';
import { keepSave, loadSave } from './saves.ts';
import { type Redeemed, redeem } from './tickets.ts';

/** The bindings `wrangler.jsonc` declares. */
interface Env {
  readonly DB: D1Database;
  readonly SIGN_INS: RateLimit;
  readonly TOKENS: RateLimit;
  readonly NETWORKS: RateLimit;
  readonly PAGES: string;
  readonly COMMIT: string;
}

/**
 * For the rooms alone, reached through their service binding and never from the web: whose a join ticket is, and
 * each account's saves. The rooms trust its answers, and it trusts the rooms, as the binding is the only way in.
 */
export class ForRooms extends WorkerEntrypoint<Env> {
  redeem(ticket: string, room: string): Promise<Redeemed | null> {
    return redeem(this.env.DB, ticket, room, Date.now());
  }

  loadSave(account: string, game: string): Promise<string | null> {
    return loadSave(this.env.DB, account, game);
  }

  keepSave(account: string, game: string, body: string): Promise<boolean> {
    return keepSave(this.env.DB, account, game, body, Date.now());
  }
}

/** `ForRooms` under the name the rooms bound before it, so the rooms deployed before the rename still join while the
 *  accounts deploy first. shortcut: drop it once the rooms bound to `ForRooms` are live. */
export class Tickets extends ForRooms {}

export default {
  fetch(request, env) {
    const counts = { signIns: env.SIGN_INS, tokens: env.TOKENS, networks: env.NETWORKS };
    return handle(request, { database: env.DB, now: Date.now, ...counts, pages: env.PAGES, commit: env.COMMIT });
  },
  async scheduled(_controller, env) {
    await sweep(env.DB, Date.now());
  },
} satisfies ExportedHandler<Env>;
