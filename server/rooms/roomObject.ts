import { makeGround } from '#ground';
import { DurableObject } from 'cloudflare:workers';
import mind from '../../generated/wasm/mind.wasm';
import room from '../../generated/wasm/room.wasm';
import { useMinds } from '../../shared/minds/door.ts';
import { realClock } from '../../shared/rooms/clock.ts';
import { openCompanyDoor } from '../../shared/rooms/companyDoor.ts';
import type { RadioMission } from '../../shared/rooms/radioMission.ts';
import { openRoomDoor } from '../../shared/rooms/roomDoor.ts';
import {
  KEEP_APART_MS,
  PLACEHOLDER_AWAY_MS,
  RoomHost,
  type Saves,
  type Signed,
  type Socket,
} from '../../shared/rooms/roomHost.ts';
import { COURT, COURT_PLACES, savedGame } from '../../shared/rooms/roomNames.ts';
import { CLOSES } from '../../shared/rooms/closes.ts';
import { addressOf, networkKey } from '../accounts/address.ts';
import { COMPANY_MOST } from '../accounts/companies.ts';
import type { Present } from '../accounts/places.ts';
import type { Flown } from '../accounts/vessels.ts';
import { attendance } from './attendance.ts';
import { openCourtDoor } from './court.ts';
import { COPY_FULL, companyIn, copyAsked, roomOf, soloIn } from './front.ts';
import { type MissionDoor, openMissionDoor } from './mission.ts';
import { accountReply, MissionOrders } from './missionOrders.ts';
import type { Arrived } from './missionWords.ts';
import type { Env } from './worker.ts';

useMinds(mind);

/** How long a player may be away from a mission of their own, milliseconds. */
const SOLO_AWAY_MS = 600_000;

/**
 * One room online: a Durable Object for each room's name, holding the room in its memory alone and its players'
 * sockets beside it. Sockets are accepted the standard way, not to hibernate: a room ticks while anyone plays, which
 * keeps it awake, and with no one in there is no socket to keep. The Worker has already turned away every join no room
 * would take; a copy of the city with no place left says so, for the Worker to ask the next. A shared place tells the
 * accounts who is in it, and a Company's own hears whose vessel it is and who leads. Each player's file comes from the
 * accounts, and each file their run saves is kept there; where missions are flown their crew comes with it, and what a
 * mission pays is kept.
 */
export class RoomObject extends DurableObject<Env> {
  /** Made at the first join, so an object asked for without one holds no WebAssembly. */
  private host: RoomHost | null = null;
  /** The vessel a Company is aboard here, and the account that leads them, once the accounts have said. */
  private vessel: Flown | null = null;
  private leader: string | null = null;
  private missions: MissionDoor | null = null;

  /** Internal accounts RPC. Reading orders never joins or wakes the simulation. */
  radioMission(account: string): Promise<RadioMission | null> {
    return Promise.resolve(this.missions?.radioMission(account) ?? null);
  }

  override fetch(request: Request): Response {
    const name = roomOf(request.url) ?? '';
    const network = networkKey(addressOf(request));
    const { copy, back } = copyAsked(request.url);
    // One whose own place is kept here takes it back, though their lost socket still fills it.
    if (name === COURT && !back && this.host?.takes(network, COURT_PLACES) === false)
      return new Response(null, { status: COPY_FULL });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    server.accept();
    server.binaryType = 'arraybuffer';
    const accounts = this.env.ACCOUNTS;
    const own = companyIn(name),
      solo = soloIn(name),
      flies = solo !== null || own?.place === 'mission';
    const load = ({ account, slot }: Signed, played?: boolean) => accounts.loadSave(account, savedGame(slot), played);
    // An unavailable attachment service must not prevent a human pilot from boarding.
    const assigned = async (account: string) => {
      try {
        const pilots = await accountReply(() => accounts.relief(account), undefined, 2000);
        return pilots.filter((pilot) => 'issued' in pilot && !!pilot.issued);
      } catch (error) {
        console.error('Could not load AI commanders', error);
        return [];
      }
    };
    // One bounded read per attendance list. An unavailable roster must never strand a player at the Court entrance, on
    // the deck, or at launch: whoever arrives goes without a tag, and those already there keep theirs.
    const colours = (people: Pick<Present, 'account' | 'slot'>[]) =>
      accountReply(() => accounts.unionTags(people.map(({ account, slot }) => ({ account, slot }))), undefined, 2000);
    const tags = new Map<string, string>();
    const tagOf = (account: string) => tags.get(account);
    const arrived = async (whose: Signed, played?: boolean): Promise<string> => {
      const [file, crew, relief, badges] = await Promise.all([
        load(whose, played),
        accounts.crew(whose.account, whose.slot),
        assigned(whose.account),
        colours([whose]).catch(() => []),
      ]);
      const tag = badges[0]?.tag;
      return JSON.stringify({
        slot: whose.slot,
        file,
        crew,
        ...(tag && { tag }),
        ...(relief.length && { relief }),
      } satisfies Arrived);
    };
    const saves: Saves = flies
      ? {
          load: arrived,
          keep: ({ account, slot }, paid) => accountReply(() => accounts.pay(account, savedGame(slot), paid)),
        }
      : { load, keep: ({ account, slot }, file, first) => accounts.keepSave(account, savedGame(slot), file, first) };
    // A final membership check may finish before an older attendance poll. Never let the poll restore
    // a leader or remove a pilot on the strength of the older roster.
    let checked = 0,
      applied = 0;
    const boarded = async (people: Present[], whose: string) => {
      const order = ++checked;
      const { gone, vessel, leader } = await accountReply(() => accounts.aboard(whose, people));
      return () => {
        if (order <= applied) return [];
        [applied, this.vessel, this.leader] = [order, vessel, leader];
        // A commander in the field stays to the end even after leaving the Company.
        return gone.filter((account) => !this.missions?.flying(account));
      };
    };
    const roster =
      own?.place === 'mission'
        ? async () => {
            const publish = await boarded(this.host!.playing(), own.company);
            return () => this.host!.letGo(publish(), CLOSES.elsewhere);
          }
        : undefined;
    const orders = new MissionOrders(() => accounts.war(), undefined, roster);
    /** Tells the accounts who is here, and hears of the war where missions are flown. Answers whom to let go. What one
     *  of the two answers is gone by though the other fails, which has both asked again. */
    const tell = async (people: Present[], landed: string[]): Promise<string[]> => {
      const [said, heard, badges] = await Promise.allSettled([
        own ? boarded(people, own.company) : flies ? [] : accounts.stay(copy, people, landed),
        flies && orders.refresh(),
        flies ? [] : colours(people),
      ]);
      if (!flies && badges.status === 'fulfilled') {
        const present = new Map(this.host?.playing().map(({ account, slot }) => [account, slot]));
        tags.clear();
        for (const { account, slot, tag } of badges.value) if (present.get(account) === slot) tags.set(account, tag);
      }
      if (said.status === 'rejected') throw said.reason;
      const gone = typeof said.value === 'function' ? said.value() : said.value;
      if (heard.status === 'rejected') throw heard.reason;
      return gone;
    };
    const door = () => {
      if (own?.place === 'vessel') return openCourtDoor(COMPANY_MOST, () => this.vessel, undefined, tagOf);
      if (flies) {
        let revision = 0;
        const missions = openMissionDoor({
          ...{ open: openCompanyDoor.bind(null, room), ground: makeGround, orders },
          count: (result) => accounts.count(result),
          reserve: (receipt, owner, pilots) =>
            accounts.reserve(receipt, owner.account, owner.slot, [...pilots], own?.company ?? null),
          seated: (receipt, inactive) => accounts.seated(receipt, inactive, ++revision),
          release: (receipt) => accounts.release(receipt),
          ...(own && {
            reinforce: async ({ account, slot }: Signed) => {
              const person = this.host?.playing().find((row) => row.account === account && row.slot === slot);
              if (!person) return false;
              const latest = await accounts.aboard(own.company, [person]);
              return (
                !!latest.leader &&
                !latest.gone.includes(account) &&
                !!this.host?.playing().some((row) => row.account === account && row.slot === slot)
              );
            },
          }),
          // Whoever is settled may have left, and be playing another of their commanders.
          load: (whose) => arrived(whose, false),
          // Nothing can be chosen before the war is known, so a Company's leader is not named until it is: their page
          // would ask them for a mission they may have locked in.
          leader: () => solo ?? (orders.war && this.leader),
          pay: (whose, paid) => this.host!.keep(whose, JSON.stringify(paid)),
        });
        this.missions = missions;
        return missions;
      }
      if (name !== COURT) return openRoomDoor(room);
      // A purchase in this copy belongs to the commander's authenticated slot, never one named in a walk.
      return openCourtDoor(
        COURT_PLACES,
        () => null,
        async (account) => {
          const who = this.host?.playing().find((player) => player.account === account);
          return who ? accounts.glyphs(who.account, who.slot) : [];
        },
        tagOf,
      );
    };
    const update = attendance({
      clock: realClock,
      there: () => this.host?.playing() ?? [],
      tell,
      // A close the page does not join again after, as it would only be let go again.
      letGo: (gone) => this.host?.letGo(gone, CLOSES.elsewhere),
    });
    this.host ??= new RoomHost(door(), {
      clock: realClock,
      ...((own || flies || name === COURT) && {
        changed: (came: string | null) => {
          // A new connection might be a different slot of the same account.
          if (came) tags.delete(came);
          update(came);
        },
      }),
      signIn: (ticket) => accounts.redeem(ticket, name),
      saves,
      failed: () => this.ctx.abort('the room failed'),
      // A mission of one's own waits for whoever looks away from it.
      awayMs: solo === null ? PLACEHOLDER_AWAY_MS : SOLO_AWAY_MS,
      ...(!flies && { keepApartMs: KEEP_APART_MS }),
    });
    const host = this.host;
    const socket: Socket = { send: (bytes) => server.send(bytes), close: (code, reason) => server.close(code, reason) };
    server.addEventListener('message', (event) => host.message(socket, event.data));
    server.addEventListener('close', () => host.closed(socket));
    server.addEventListener('error', () => host.closed(socket));
    host.open(socket, network);
    return new Response(null, { status: 101, webSocket: client });
  }
}
