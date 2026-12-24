// The other players' vessels in the deck's windows: each in formation ahead of the player's, coming in from afar as its
// player arrives and gone the way it came as they leave, under its commander's name.

import type { Clock } from '../../../shared/rooms/clock.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import { Keel } from '../mission/keel/keel.ts';
import { MIDDLE, type Neighbour } from '../mission/keel/neighbours.ts';
import type { AccountLink } from '../net/accounts.ts';
import { OrbitLink, type OrbitShip } from '../net/orbitLink.ts';
import { firstCommanderLevel } from '../platform/commanderCareer.ts';
import type { SocialPlayer } from '../platform/social.ts';
import { vesselName } from '../platform/vesselName.ts';
import type { CommanderPresence } from './commanderPlates.ts';

type Point = readonly [number, number, number];

/** How long a vessel takes to come in, or to go, milliseconds, and how many times farther off it starts. */
const FLIGHT_MS = 5000;
const AFAR = 9;
/** How far a vessel drifts as it keeps station, metres, and how long one drift takes, milliseconds. */
const DRIFT = 0.3;
const DRIFT_MS = 17_000;
/** How high over a vessel's middle its name hangs, metres. */
const OVER = 3.2;

const part = (step: number, each: number, from: number) => (from + step * each) % 1;

/** Where the vessel `ahead` places after the player's own is, from the middle of the bridge, and how its bow is turned.
 *  The first is near and to the right, and each after it farther, spread so few hide another; those past half the
 *  places are the same on the left. So of two players each sees the other as far off, on the other side. */
export function formation(ahead: number): Pick<Neighbour, 'at' | 'heading'> {
  const step = Math.min(ahead, ORBIT_PLACES - ahead) - 1;
  const side = Math.sign(ORBIT_PLACES / 2 - ahead);
  const round = side * (0.14 + part(step, 0.2858, 0.1312) * 1.3);
  const up = 0.015 + part(step, 0.1107, 0.1146) * 0.27;
  const far = 56 * 1.09 ** step;
  return {
    at: [Math.sin(round) * Math.cos(up) * far, Math.sin(up) * far, -Math.cos(round) * Math.cos(up) * far],
    heading: side * -0.5,
  };
}

/** A vessel in the sky: how much of its flight in it has made, 1 once in place, and whether it is leaving. */
interface Flying {
  ship: OrbitShip;
  arrived: number;
  leaving: boolean;
}

export class OrbitShips {
  private readonly link: OrbitLink;
  private readonly clock: Clock;
  private readonly flying = new Map<number, Flying>();
  /** The player's own place as the sky was last laid out, and none while it is not. */
  private own: number | null = null;
  private drawnAt = 0;
  private hung: readonly Neighbour[] = [];
  /** Those the last picture showed, by id. */
  private seen: ReadonlySet<string> = new Set();

  constructor(accounts: Pick<AccountLink, 'orbit'>, slot: () => number, clock: Clock) {
    [this.link, this.clock] = [new OrbitLink(accounts, slot, clock), clock];
  }

  /** Each frame: aboard whose vessel the player is on deck, or null off it, and whether their view is `steady`, in
   *  which nothing drifts and each vessel is there or gone at once. None is round a vessel `away` between planets. */
  frame(aboard: string | null, steady: boolean, away = false): void {
    if (away) this.link.leave();
    else this.link.frame(aboard);
    const now = this.clock.now();
    const flown = (now - this.drawnAt) / FLIGHT_MS;
    this.drawnAt = now;
    this.follow(steady);
    for (const [place, each] of this.flying) {
      each.arrived = steady ? Number(!each.leaving) : Math.min(1, each.arrived + (each.leaving ? -flown : flown));
      if (each.arrived <= 0 && each.leaving) this.flying.delete(place);
    }
    this.hung = [...this.flying].map(([place, { ship, arrived }]) => {
      const ahead = (place - this.own! + ORBIT_PLACES) % ORBIT_PLACES;
      const { at, heading } = formation(ahead);
      const [x, y, z] = at.map((metres) => metres * (1 + (AFAR - 1) * (1 - arrived) ** 3)) as [number, number, number];
      const turn = steady ? 0 : (now / DRIFT_MS + part(place, 0.618, 0)) * 2 * Math.PI;
      const drifted: Point = [x + (steady ? 0 : Math.cos(turn) * DRIFT), y + Math.sin(turn) * DRIFT, z];
      const { name: vessel, livery, modules, pledge } = ship;
      return { id: idOf(ahead), at: drifted, heading, vessel, livery, modules, pledge };
    });
    this.seen = Keel.around(this.hung);
  }

  /** Has the sky hold those the accounts last told of: at once where it held none of them before. */
  private follow(steady: boolean): void {
    const { orbit } = this.link;
    const fresh = orbit?.place !== this.own;
    if (!orbit || fresh) this.flying.clear();
    this.own = orbit?.place ?? null;
    if (!orbit) return;
    const there = new Map(orbit.ships.map((ship) => [ship.place, ship]));
    // One in the place of another waits until that one has flown off.
    for (const [place, each] of this.flying) each.leaving = !sameCrew(each.ship, there.get(place));
    for (const [place, ship] of there) {
      const known = this.flying.get(place);
      if (known?.leaving) continue;
      if (known) known.ship = ship;
      else this.flying.set(place, { ship, arrived: fresh || steady ? 1 : 0, leaving: false });
    }
  }

  /** The names over the vessels the last picture showed, from `eye`: near enough to it for a name to be read. */
  names([eyeX, eyeY, eyeZ]: Point): CommanderPresence[] {
    return this.hung.flatMap(({ id, at: [x, y, z] }) => {
      const ship = this.flying.get((Number(id.slice(SHIP.length)) + this.own!) % ORBIT_PLACES)?.ship;
      if (!ship || !this.seen.has(id)) return [];
      const way = [MIDDLE[0] + x - eyeX, MIDDLE[1] + y + OVER - eyeY, MIDDLE[2] + z - eyeZ] as const;
      const far = Math.hypot(...way);
      // Behind all who stand on the deck. A name fades from 38 metres on, which is a vessel at 190.
      const near = (8 + far * 0.16) / far;
      const name = ship.crew.map((each) => each.name).join(', ');
      return {
        ...{ id, name, title: vesselName({ vessel: ship.name }), level: firstCommanderLevel },
        ...{ x: eyeX + way[0] * near, y: eyeY + way[1] * near, z: eyeZ + way[2] * near },
      };
    });
  }

  /** Who is aboard the other vessels, for the menu's list of those in the same place, each under their vessel's
   *  name. */
  crews(): SocialPlayer[] {
    return (this.link.orbit?.ships ?? []).flatMap(({ place, name: vessel, crew }) =>
      crew.map(({ account, name }, index) => ({
        ...{ name, level: firstCommanderLevel, title: vesselName({ vessel }), online: true },
        ...(account ? { id: `@${account}` } : { id: `#${SHIP}${place}-${index}`, guest: true }),
      })),
    );
  }
}

/** Whether a vessel seen before is the one now in its place: someone who was aboard it still is. */
const sameCrew = (was: OrbitShip, now: OrbitShip | undefined) =>
  now?.crew.some((each) =>
    was.crew.some(({ account, name }) => account === each.account && (account ?? name === each.name)),
  );

const SHIP = 'ship-';
/** A vessel by how many places it is after the player's own. It shows the player one side from there, so one seen from
 *  another place is another to whatever draws it. */
const idOf = (ahead: number) => `${SHIP}${ahead}`;
