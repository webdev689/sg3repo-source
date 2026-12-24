// The other players' vessels in the deck's windows, and over a mission: each in formation ahead of the player's, or
// round the sky the squad came down from, coming in from afar as its player arrives and gone the way it came as they
// leave, under its commander's name.

import type { Clock } from '../../../shared/rooms/clock.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import { Keel } from '../mission/keel/keel.ts';
import type { Neighbour } from '../mission/keel/hullPictures.ts';
import { MIDDLE } from '../mission/keel/neighbours.ts';
import type { Camera, FieldG } from '../mission/render/g.ts';
import { skyClear } from '../mission/scene/cameraClearance.ts';
import type { Field } from '../mission/scene/frame.ts';
import type { AccountLink } from '../net/accounts.ts';
import { OrbitLink, type OrbitShip } from '../net/orbitLink.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { dot } from '../gpu/raumPath.ts';
import type { SocialPlayer } from '../platform/social.ts';
import { vesselName } from '../platform/vesselName.ts';
import { CommanderPlates, type CommanderPresence, viewOf } from './commanderPlates.ts';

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

/** Where the vessel `ahead` places after the squad's own hangs over a mission, from the eye, as they landed facing
 *  `facing`: all round, over most ground and under the top of a level view, the farther the later. The squad's own, 0,
 *  is the largest, in view as they land. They go round the planet the same way, so each shows its side, and none is
 *  before another. */
export function overhead(ahead: number, facing: number): Pick<Neighbour, 'at' | 'heading'> {
  const round = facing + (ahead ? part(ahead, 0.6913, 0.13) * 2 * Math.PI : 0.36);
  const up = ahead ? 0.22 + part(ahead, 0.8921, 0) * 0.56 : 0.36;
  const far = ahead ? 84 + ahead * 2.6 : 54;
  return {
    at: [Math.sin(round) * Math.cos(up) * far, Math.sin(up) * far, -Math.cos(round) * Math.cos(up) * far],
    heading: round + Math.PI / 2 - 0.3 + part(ahead, 0.4142, 0) * 0.5,
  };
}

/** The mission the player is on: what draws it, the way they faced as they landed, the vessel they left and their own
 *  level. */
export interface Below {
  readonly pen: Pick<FieldG, 'overhead'>;
  readonly facing: number;
  readonly ship: Pick<Neighbour, 'vessel' | 'livery' | 'modules' | 'pledge'>;
  readonly level: number;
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
  /** The player's own level, over a mission. */
  private level = 1;
  /** Those the last picture showed, by id. */
  private seen: ReadonlySet<string> = new Set();
  private readonly plates = new CommanderPlates();

  /** With no `accounts`, played alone: no vessel but the player's own. */
  constructor(accounts: Pick<AccountLink, 'orbit'> | null, slot: () => number, clock: Clock) {
    [this.link, this.clock] = [new OrbitLink(accounts ?? { orbit: () => Promise.resolve(null) }, slot, clock), clock];
  }

  /** Each frame: aboard whose vessel the player is, on its deck or on the mission `below` it, or null off both, and
   *  whether their view is `steady`, in which nothing drifts and each vessel is there or gone at once. None is round a
   *  vessel `away` between planets. */
  frame(aboard: string | null, steady: boolean, away = false, below: Below | null = null): void {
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
    const hang = (place: number, ship: Omit<OrbitShip, 'place' | 'crew'>, arrived: number): Neighbour => {
      const ahead = (place - (this.own ?? 0) + ORBIT_PLACES) % ORBIT_PLACES;
      const { at, heading } = below ? overhead(ahead, below.facing) : formation(ahead);
      const drift = below ? Math.hypot(...at) * 0.012 : DRIFT;
      const [x, y, z] = at.map((metres) => metres * (1 + (AFAR - 1) * (1 - arrived) ** 3)) as [number, number, number];
      const turn = steady ? 0 : (now / DRIFT_MS + part(place, 0.618, 0)) * 2 * Math.PI;
      const drifted: Point = [x + (steady ? 0 : Math.cos(turn) * drift), y + Math.sin(turn) * drift, z];
      const { name: vessel, livery, modules, pledge } = ship;
      return { id: (below ? SKY : SHIP) + ahead, at: drifted, heading, vessel, livery, modules, pledge };
    };
    this.hung = [...this.flying].map(([place, { ship, arrived }]) => hang(place, ship, arrived));
    if (!below) {
      this.seen = Keel.around(this.hung);
      return;
    }
    const { vessel: name, ...fit } = below.ship;
    this.level = below.level;
    this.hung = [hang(this.own ?? 0, { name, ...fit }, 1), ...this.hung];
    below.pen.overhead(Keel.aloft(this.hung));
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
      const ship = this.shipOf(id);
      if (!ship || !this.seen.has(id)) return [];
      const way = [MIDDLE[0] + x - eyeX, MIDDLE[1] + y + OVER - eyeY, MIDDLE[2] + z - eyeZ] as const;
      const far = Math.hypot(...way);
      // Behind all who stand on the deck. A name fades from 38 metres on, which is a vessel at 190.
      const near = (8 + far * 0.16) / far;
      const name = ship.crew.map((each) => each.name).join(', ');
      return {
        ...{ id, name, title: vesselName({ vessel: ship.name }), level: ship.crew[0]!.level },
        ...{ x: eyeX + way[0] * near, y: eyeY + way[1] * near, z: eyeZ + way[2] * near },
      };
    });
  }

  /** On a mission's `field`, seen through `camera`: the name of the vessel the player looks toward, where nothing on
   *  the ground hides it. All of them at once would cover the fight. */
  nameOver(
    ctx: OffscreenCanvasRenderingContext2D,
    screen: Screen,
    touch: boolean,
    camera: Camera | undefined,
    field: Field | undefined,
  ): void {
    if (!camera || !field) return;
    const view = viewOf(camera);
    const off = ({ at }: Neighbour) => Math.acos(dot([...at], view.front) / Math.hypot(...at));
    const [nearest] = [...this.hung].sort((one, other) => off(one) - off(other));
    const people: CommanderPresence[] = [];
    if (nearest && off(nearest) < LOOKED_AT && skyClear(field, camera, nearest.at)) {
      const { id, at, vessel } = nearest;
      const { crew } = this.shipOf(id) ?? {},
        [title, near] = [vesselName({ vessel }), 12 / Math.hypot(...at)];
      people.push({
        ...{ id, name: crew?.map((each) => each.name).join(', ') ?? title, title: crew ? title : 'YOUR VESSEL' },
        level: crew?.[0]?.level ?? this.level,
        ...{ x: camera.x + at[0] * near, y: camera.y + (at[1] + OVER) * near, z: camera.z + at[2] * near },
      });
    }
    const time = this.clock.now() / 1000;
    this.plates.draw(ctx, screen.width, screen.height, view, [], people, '', time, { safe: screen.safe, touch });
  }

  /** The other player's vessel drawn as `id`, and none for the player's own. */
  private shipOf(id: string): OrbitShip | undefined {
    return this.flying.get((Number(id.split('-')[1]) + (this.own ?? 0)) % ORBIT_PLACES)?.ship;
  }

  /** Who is aboard the other vessels, for the menu's list of those in the same place, each under their vessel's
   *  name. */
  crews(): SocialPlayer[] {
    return (this.link.orbit?.ships ?? []).flatMap(({ place, name: vessel, crew }) =>
      crew.map(({ account, name, level }, index) => ({
        ...{ name, level, title: vesselName({ vessel }), online: true },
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

/** A vessel is known by how many places it is after the player's own, in the deck's windows and over a mission. It
 *  shows the player one side from there, so one seen from another place is another to whatever draws it. */
const SHIP = 'ship-';
const SKY = 'sky-';
/** How far from the middle of the view a vessel is still the one looked at, radians. */
const LOOKED_AT = 0.13;
