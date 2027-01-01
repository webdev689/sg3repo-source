// Whose vessels are round the planet with the player's, as the accounts have it: asked as the player comes on deck and
// each half minute they stay, which also keeps theirs in the others' windows. Menu changes are sent sooner.

import { commanderLevel } from '../../../shared/crew/commanderCareer.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import type { AccountLink } from './accounts.ts';
import { READ_MS } from './socialLink.ts';

// Bound menu-only refreshes, even for a key that rapidly opens and closes inventory.
const STATUS_MS = 1000;
// One early retry after a failed badge change. A continued outage follows the ordinary read interval.
const RETRY_MS = 3000;

/** Another player's vessel, in its place of the orbit's, and who is aboard, its owner first. */
export interface OrbitShip {
  readonly place: number;
  readonly name: string;
  readonly livery: number;
  readonly modules: number;
  readonly pledge: RecruitFaction | null;
  /** Each by the username of their account, null for a guest, their callsign and their level. */
  readonly crew: readonly {
    readonly account: string | null;
    readonly name: string;
    readonly tag?: string;
    readonly level: number;
    readonly busy?: boolean;
  }[];
}

/** The place the player's own vessel has, and the others. */
export interface Orbit {
  readonly place: number;
  readonly ships: readonly OrbitShip[];
}

const isPlace = (raw: unknown): raw is number =>
  typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < ORBIT_PLACES;

function shipOf(raw: unknown): OrbitShip | null {
  const { place, name, livery, modules, pledge, crew } = (raw ?? {}) as Record<string, unknown>;
  if (!isPlace(place) || typeof name !== 'string' || typeof livery !== 'number' || !Array.isArray(crew)) return null;
  if (typeof modules !== 'number') return null;
  const aboard = crew.flatMap(
    (each: { account?: unknown; name?: unknown; tag?: unknown; level?: unknown; busy?: unknown } | null) => {
      if (typeof each?.name !== 'string') return [];
      const { account, name, tag, level, busy } = each;
      // Accounts of an older build say no level.
      return [
        {
          account: typeof account === 'string' ? account : null,
          name,
          level: commanderLevel(Number(level)),
          ...(typeof tag === 'string' && /^[A-Z]{4}$/u.test(tag) && { tag }),
          ...(busy === true && { busy }),
        },
      ];
    },
  );
  if (!aboard.length) return null;
  return { place, name, livery, modules, pledge: factions.find((each) => each === pledge) ?? null, crew: aboard };
}

/** The accounts' answer, with nothing of another shape in it, and no two vessels in one place. */
export function orbitOf({ place, ships }: Readonly<Record<string, unknown>>): Orbit {
  const own = isPlace(place) ? place : 0;
  const held = new Map<number, OrbitShip>();
  for (const raw of Array.isArray(ships) ? ships : []) {
    const ship = shipOf(raw);
    if (ship && ship.place !== own) held.set(ship.place, ship);
  }
  return { place: own, ships: [...held.values()] };
}

export type OrbitAccounts = Pick<AccountLink, 'orbit'> & Partial<Pick<AccountLink, 'revision'>>;

export class OrbitLink {
  private last: Orbit | null = null;
  private readonly accounts: OrbitAccounts;
  private readonly slot: () => number;
  private readonly clock: Clock;
  private revision: number | undefined;
  private commander = -1;
  private vessel: string | null = null;
  private asked: { at: number; busy: boolean; pending: boolean; retry: boolean } | null = null;
  private badgesUntil = Infinity;
  private readonly arrived: (() => void) | undefined;
  private registering = true;

  constructor(accounts: OrbitAccounts, slot: () => number, clock: Clock, arrived?: () => void) {
    this.arrived = arrived;
    [this.accounts, this.slot, this.clock] = [accounts, slot, clock];
  }

  /** Keep the sky off deck for the trip back, but never show it to a different account or commander. */
  get orbit(): Orbit | null {
    return this.revision === this.accounts.revision && this.commander === this.slot() ? this.last : null;
  }

  /** The vessel leaves for another planet: no one is round it, and who is round that one is asked anew. */
  leave(): void {
    this.registering = true;
    [this.asked, this.last] = [null, null];
  }

  /** Each frame: whose vessel the player is on the deck of, by name, or null off it. A page out of sight draws no
   *  frames, so its vessel is gone from the others' windows a while after. */
  frame(aboard: string | null, busy = false): void {
    const now = this.clock.now();
    const [slot, revision] = [this.slot(), this.accounts.revision];
    if (this.revision !== revision || this.commander !== slot || (aboard !== null && aboard !== this.vessel)) {
      this.leave();
      [this.commander, this.revision, this.vessel] = [slot, revision, aboard];
    }
    if (this.last && now >= this.badgesUntil) {
      // Keep the sky through a lost connection, but don't leave a stale menu over a level indefinitely.
      this.badgesUntil = Infinity;
      this.last = {
        place: this.last.place,
        ships: this.last.ships.map((ship) => ({
          ...ship,
          crew: ship.crew.map(({ busy: _busy, ...person }) => person),
        })),
      };
    }
    if (aboard === null) {
      this.registering = true;
      this.asked = null;
      return;
    }
    const before = this.asked;
    const changed = (before?.busy ?? false) !== busy;
    // Coalesce toggles while a write is pending, so a slow pause cannot land after a fast resume.
    if (before) {
      const interval = before.pending ? READ_MS : changed ? STATUS_MS : before.retry ? RETRY_MS : READ_MS;
      if (now - before.at < interval) return;
    }
    const request = { at: now, busy, pending: true, retry: false };
    this.asked = request;
    void this.accounts
      .orbit(slot, busy)
      .catch(() => null)
      .then((body) => {
        // One that comes after the player left the deck, or asked again, is no news.
        if (this.asked !== request || this.accounts.revision !== revision) return;
        request.pending = false;
        if (!body) {
          request.retry = changed;
          return;
        }
        const orbit = orbitOf(body);
        const entered = this.registering || orbit.place !== this.last?.place;
        this.last = orbit;
        this.registering = false;
        this.badgesUntil = this.clock.now() + 2 * READ_MS;
        // The watch can only identify this copy after registration. Routine badge polls need no second read.
        if (entered) this.arrived?.();
      });
  }
}
