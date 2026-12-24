// Whose vessels are round the planet with the player's, as the accounts have it: asked as the player comes on deck and
// each half minute they stay, which also keeps theirs in the others' windows. Vessels keep their places, so nothing
// needs to be heard sooner.

import { commanderLevel } from '../../../shared/crew/commanderCareer.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import type { AccountLink } from './accounts.ts';
import { READ_MS } from './socialLink.ts';

/** Another player's vessel, in its place of the orbit's, and who is aboard, its owner first. */
export interface OrbitShip {
  readonly place: number;
  readonly name: string;
  readonly livery: number;
  readonly modules: number;
  readonly pledge: RecruitFaction | null;
  /** Each by the username of their account, null for a guest, their callsign and their level. */
  readonly crew: readonly { readonly account: string | null; readonly name: string; readonly level: number }[];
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
  const aboard = crew.flatMap((each: { account?: unknown; name?: unknown; level?: unknown } | null) => {
    if (typeof each?.name !== 'string') return [];
    const { account, name, level } = each;
    // Accounts of an older build say no level.
    return [{ account: typeof account === 'string' ? account : null, name, level: commanderLevel(Number(level)) }];
  });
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

export class OrbitLink {
  /** As last heard, and kept while the player is off the deck, so it is there as they come back; null before that. */
  orbit: Orbit | null = null;
  private readonly accounts: Pick<AccountLink, 'orbit'>;
  private readonly slot: () => number;
  private readonly clock: Clock;
  /** Which commander is on deck and aboard whose vessel, as last asked, and when. */
  private asked: string | null = null;
  private askedAt = 0;

  constructor(accounts: Pick<AccountLink, 'orbit'>, slot: () => number, clock: Clock) {
    [this.accounts, this.slot, this.clock] = [accounts, slot, clock];
  }

  /** The vessel leaves for another planet: no one is round it, and who is round that one is asked anew. */
  leave(): void {
    [this.asked, this.orbit] = [null, null];
  }

  /** Each frame: whose vessel the player is on the deck of, by name, or null off it. A page out of sight draws no
   *  frames, so its vessel is gone from the others' windows a while after. */
  frame(aboard: string | null): void {
    if (aboard === null) {
      this.asked = null;
      return;
    }
    const slot = this.slot();
    const [now, asking] = [this.clock.now(), `${slot}/${aboard}`];
    if (asking === this.asked && now - this.askedAt < READ_MS) return;
    [this.asked, this.askedAt] = [asking, now];
    this.accounts.orbit(slot).then(
      (body) => {
        // One that comes after the player left the deck, or asked again, is no news.
        if (body && this.asked === asking && this.askedAt === now) this.orbit = orbitOf(body);
      },
      // One that fails is asked again in half a minute, and the sky stays as it was.
      () => undefined,
    );
  }
}
