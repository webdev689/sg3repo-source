import { unionTags } from './unionTags.ts';
import { activate } from './unionStore.ts';
import type { RoomObject } from '../rooms/roomObject.ts';
import { WorkerEntrypoint } from 'cloudflare:workers';
import { muster, seated, standDown } from './commandFlights.ts';
import { population } from './commandPopulation.ts';
import { relief } from './commandWatch.ts';
import { handle } from './api.ts';
import { crewOf } from './crews.ts';
import { deliver, type Recipient } from './deliveries.ts';
import type { Parcel } from '../../shared/crew/deliveries.ts';
import { pay } from './earnings.ts';
import { glyphsOf } from './glyphs.ts';
import { sweep } from './housekeeping.ts';
import { type LinkedCommander, linkedCommander, linkedPledges } from './linked.ts';
import { type Present, stay } from './places.ts';
import { keepSave, loadSave } from './saves.ts';
import { type Redeemed, redeem } from './tickets.ts';
import { aboard } from './vessels.ts';
import type { Fought } from './ballots.ts';
import type { War } from '../../shared/war/war.ts';
import { count, type Counted, roomWar, theWar } from './war.ts';
import mind from '../../generated/wasm/mind.wasm';
import { useMinds } from '../../shared/minds/door.ts';
import { mindsTurn } from './minds/turn.ts';

useMinds(mind);

/** The bindings `wrangler.jsonc` declares. */
interface Env {
  readonly MISSION_ROOMS?: DurableObjectNamespace<RoomObject>;
  readonly DB: D1Database;
  readonly SIGN_INS: RateLimit;
  readonly TOKENS: RateLimit;
  readonly NETWORKS: RateLimit;
  readonly CHATS: RateLimit;
  readonly PAGES: string;
  readonly COMMIT: string;
  readonly DISCORD_CLIENT_ID: string;
  readonly DISCORD_CLIENT_SECRET?: string;
}

/**
 * For the rooms alone, reached through their service binding and never from the web: whose a join ticket is, each
 * account's saves and crews, what a mission paid, who is in which copy of the city, and who may be aboard a Company's
 * vessel. The rooms trust its answers, and it trusts the rooms, as the binding is the only way in.
 */
export class ForRooms extends WorkerEntrypoint<Env> {
  redeem(ticket: string, room: string): Promise<Redeemed | null> {
    return redeem(this.env.DB, ticket, room, Date.now());
  }

  unionTags(people: Pick<Present, 'account' | 'slot'>[]) {
    return unionTags(this.env.DB, people);
  }

  /** A visitor may buy a glyph in Sol Court after redeeming their ticket. */
  glyphs(account: string, slot: number): Promise<number[]> {
    return glyphsOf(this.env.DB, account, slot);
  }

  loadSave(account: string, game: string, played?: boolean): Promise<string | null> {
    return loadSave(this.env.DB, account, game, Date.now(), played);
  }

  keepSave(account: string, game: string, body: string, first?: boolean): Promise<boolean> {
    return keepSave(this.env.DB, account, game, body, Date.now(), first ?? true);
  }

  /** The crew of the commander in `slot`, its JSON, with their last missions settled; null for one who has none. */
  async crew(account: string, slot: number): Promise<string | null> {
    const { crew, refused } = await crewOf(this.env.DB, account, slot, Date.now());
    // Missing crew data after a failed read is not an unissued starter.
    if (refused) throw Error(refused);
    return crew;
  }

  reserve(receipt: string, account: string, slot: number, pilots: string[], company: string | null) {
    return muster(this.env.DB, receipt, account, slot, pilots, Date.now(), company);
  }

  seated(receipt: string, inactive: string[], revision: number) {
    return seated(this.env.DB, receipt, inactive, revision);
  }

  release(receipt: string) {
    return standDown(this.env.DB, receipt);
  }

  relief(account: string) {
    return relief(this.env.DB, account, Date.now());
  }

  pay(account: string, game: string, paid: string): Promise<boolean> {
    return pay(this.env.DB, account, game, paid);
  }

  stay(copy: number, people: Present[], landed: string[]): Promise<string[]> {
    return stay(this.env.DB, copy, people, landed, Date.now());
  }

  aboard(company: string, people: Present[]): ReturnType<typeof aboard> {
    return aboard(this.env.DB, company, people);
  }

  war(): Promise<War> {
    return roomWar(this.env.DB, Date.now);
  }

  /** Counts a mission one of the rooms ran for the war, once however often it is told. */
  count(result: Fought): Promise<Counted> {
    return count(this.env.DB, result, Date.now);
  }
}

/** For the Discord bot alone, through its service binding as the rooms' is: what it may know of a linked member. */
export class ForBot extends WorkerEntrypoint<Env> {
  linked(discordId: string): Promise<LinkedCommander | null> {
    return linkedCommander(this.env.DB, String(discordId));
  }

  pledges(discordIds: string[]): ReturnType<typeof linkedPledges> {
    return linkedPledges(this.env.DB, discordIds);
  }
}

// Only an operator's separate service binding may address this entrypoint. No HTTP route or room can grant mail.
export class ForDeliveries extends WorkerEntrypoint<Env> {
  deliver(recipient: Recipient, parcel: Parcel) {
    return deliver(this.env.DB, recipient, parcel, Date.now());
  }
}

export default {
  fetch(request, env) {
    const { SIGN_INS: signIns, TOKENS: tokens, NETWORKS: networks, CHATS: chats } = env;
    const counts = { signIns, tokens, networks, chats };
    const { DISCORD_CLIENT_ID: id, DISCORD_CLIENT_SECRET: secret } = env;
    const discord = id && secret ? { id, secret, fetch: fetch.bind(globalThis) } : null;
    const said = { pages: env.PAGES, commit: env.COMMIT, discord };
    const rooms = env.MISSION_ROOMS;
    return handle(request, {
      database: env.DB,
      now: Date.now,
      ...counts,
      ...said,
      ...(rooms && { readMission: (room: string, account: string) => rooms.getByName(room).radioMission(account) }),
    });
  },
  async scheduled(_controller, env) {
    await sweep(env.DB, Date.now());
    // An hour nobody asks after it goes by all the same.
    await theWar(env.DB, Date.now);
    await activate(env.DB);
    await population(env.DB, Date.now());
    // What goes wrong in a mind costs the minds their turn, which the next one makes up for, and nobody else anything.
    try {
      await mindsTurn(env.DB, Date.now());
    } catch (error) {
      console.error('The AI commanders’ minds missed their turn:', error);
    }
  },
} satisfies ExportedHandler<Env>;
