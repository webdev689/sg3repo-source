import { unionName, unionTag } from '../platform/unionTags.ts';
import { hullFor } from '../platform/unionWear.ts';
// The other players' vessels in the deck's windows, and over a mission: each in formation ahead of the player's, or
// round the sky from the one the squad came down from, coming in from afar as its player arrives and gone the way it
// came as they leave, under its commander's name.

import { unionLink } from '../net/unionLink.ts';
import { unionFlight, type UnionContact } from './unionOrbit.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import { Keel } from '../mission/keel/keel.ts';
import type { Neighbour } from '../mission/keel/hullPictures.ts';
import { MIDDLE } from '../mission/keel/neighbours.ts';
import type { Camera, FieldG } from '../mission/render/g.ts';
import { gaze } from '../mission/render/geometry.ts';
import { skyClear } from '../mission/scene/cameraClearance.ts';
import type { Field } from '../mission/scene/frame.ts';
import { OrbitLink, type OrbitAccounts } from '../net/orbitLink.ts';
import { absentPilots, PilotBerths, type CrewedShip, type Traffic } from './pilotTraffic.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { dot } from '../gpu/raumPath.ts';
import type { SocialPlayer } from '../platform/social.ts';
import { vesselName } from '../platform/vesselName.ts';
import { FleetShips, type FleetView } from './fleetShips.ts';
import { approach, distanceScale } from './orbitFlight.ts';
import { CommanderPlates, type CommanderPresence, viewOf } from './commanderPlates.ts';

type Point = readonly [number, number, number];

// Preserve the tag separately for fitting a single name on a narrow HUD.
// A ship carrying several commanders can represent several Unions.
function companyLabel({ crew, pilot }: CrewedShip) {
  if (crew.length === 1) {
    const { name, tag } = crew[0]!;
    return { name, ...(tag && { tag }), ...(pilot && { ai: true }) };
  }
  return { name: crew.map(({ name, tag }) => (tag ? name + ' [' + tag + ']' : unionName(name))).join(', ') };
}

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
 *  `facing`: all round, over most ground and under the top of a level view, the farther the later. They go round the
 *  planet the same way, so each shows its side, and none is before another, nor before the squad's own, which hangs
 *  high over them all (`ordnance/sky.ts`), where its strikes come from. */
export function overhead(ahead: number, facing: number): Pick<Neighbour, 'at' | 'heading'> {
  const round = facing + part(ahead, 0.6913, 0.13) * 2 * Math.PI;
  const up = 0.22 + part(ahead, 0.8921, 0) * 0.56;
  const far = 84 + ahead * 2.6;
  return {
    at: [Math.sin(round) * Math.cos(up) * far, Math.sin(up) * far, -Math.cos(round) * Math.cos(up) * far],
    heading: round + Math.PI / 2 - 0.3 + part(ahead, 0.4142, 0) * 0.5,
  };
}

/** The mission the player is on: what draws it, and the way they faced as they landed. */
export interface Below {
  readonly pen: Pick<FieldG, 'overhead'>;
  readonly facing: number;
}

/** A vessel in the sky: how much of its flight in it has made, 1 once in place, and whether it is leaving. */
interface Flying {
  ship: CrewedShip;
  arrived: number;
  leaving: boolean;
}

export class OrbitShips {
  private readonly link: OrbitLink;
  private readonly traffic: Traffic | undefined;
  private readonly berths = new PilotBerths();
  private readonly clock: Clock;
  private readonly busy: () => boolean;
  private readonly flying = new Map<number, Flying>();
  /** The player's own place as the sky was last laid out, and none while it is not. */
  private own: number | null = null;
  private drawnAt = 0;
  private readonly fleets = new FleetShips();
  private convoys: UnionContact[] = [];
  private hung: readonly Neighbour[] = [];
  /** Those the last picture showed, by id. */
  private seen: ReadonlySet<string> = new Set();
  private readonly plates = new CommanderPlates();

  /** With no `accounts`, played alone: no vessel but the player's own. */
  constructor(
    accounts: OrbitAccounts | null,
    slot: () => number,
    clock: Clock,
    busy = () => false,
    traffic?: Traffic,
    arrived?: () => void,
  ) {
    this.busy = busy;
    this.traffic = traffic;
    this.link = new OrbitLink(accounts ?? { orbit: () => Promise.resolve(null) }, slot, clock, arrived);
    this.clock = clock;
  }

  /** Each frame: aboard whose vessel the player is, on its deck or on the mission `below` it, or null off both, and
   *  whether their view is `steady`, in which nothing drifts and each vessel is there or gone at once. None is round a
   *  vessel `away` between planets. */
  frame(
    aboard: string | null,
    steady: boolean,
    away = false,
    below: Below | null = null,
    view?: { readonly planet: string; readonly fleets?: FleetView['fleets'] },
  ): void {
    if (away) this.link.leave();
    else this.link.frame(aboard, this.busy());
    const now = this.clock.now();
    const elapsed = now - this.drawnAt;
    this.drawnAt = now;
    this.follow(steady, view?.planet);
    for (const [place, each] of this.flying) {
      each.arrived = approach(each.arrived, each.leaving, elapsed, steady);
      if (each.arrived <= 0 && each.leaving) this.flying.delete(place);
    }
    this.hung = [...this.flying].map(([place, { ship, arrived }]): Neighbour => {
      const ahead = (place - (this.own ?? 0) + ORBIT_PLACES) % ORBIT_PLACES;
      const { at, heading } = below ? overhead(ahead, below.facing) : formation(ahead);
      const drift = below ? Math.hypot(...at) * 0.012 : DRIFT;
      const scale = distanceScale(arrived);
      const [x, y, z] = at.map((metres) => metres * scale) as [number, number, number];
      const turn = steady ? 0 : (now / DRIFT_MS + part(place, 0.618, 0)) * 2 * Math.PI;
      const drifted: Point = [x + (steady ? 0 : Math.cos(turn) * drift), y + Math.sin(turn) * drift, z];
      const { name: vessel, livery, modules, pledge } = ship;
      const [first] = ship.crew;
      const stamp = first && hullFor(first.name, ship.pilot ? unionTag(first.name) : first.tag);
      return {
        id: (below ? SKY : SHIP) + ahead,
        at: drifted,
        heading,
        vessel,
        livery,
        modules,
        pledge,
        ...(stamp && { unionSigil: stamp }),
      };
    });
    // Only crewed vessels can have a name over them or be inspected in Social.
    const fleet = !away && view?.fleets ? { planet: view.planet, fleets: view.fleets } : undefined;
    const navy = this.fleets.frame(fleet, now, steady, below?.facing);
    const snapshot = !away && !below && view ? unionLink.current() : undefined;
    this.convoys = snapshot
      ? unionFlight(snapshot.formations, view!.planet, snapshot.me.tag, now, steady, snapshot.directory)
      : [];
    const ships = navy.length || this.convoys.length ? [...this.hung, ...navy, ...this.convoys] : this.hung;
    if (below) below.pen.overhead(Keel.overhead(ships));
    else this.seen = Keel.around(ships);
  }

  /** Has the sky hold those the accounts last told of: at once where it held none of them before. */
  private follow(steady: boolean, planet?: string): void {
    const { orbit } = this.link;
    const fresh = orbit?.place !== this.own;
    if (!orbit || fresh) this.flying.clear();
    this.own = orbit?.place ?? null;
    const traffic = this.traffic?.();
    const absent = traffic && absentPilots(traffic.watch);
    const ships = this.berths.around(orbit, traffic, planet);
    if (!orbit) return;
    const there = new Map(ships.map((ship) => [ship.place, ship]));
    // A human's verified berth always wins, even during an AI departure. Never keep a second
    // hull in the old sky when its pilot has moved to another berth, planet or our deck.
    for (const [place, each] of this.flying) {
      const incoming = there.get(place);
      const { pilot } = each.ship;
      if (pilot && pilot !== incoming?.pilot) {
        if (
          !this.berths.current ||
          absent?.has(pilot) ||
          (incoming && !incoming.pilot) ||
          traffic?.watch.party.some(({ id }) => id === pilot) ||
          ships.some((ship) => ship.pilot === pilot)
        ) {
          this.flying.delete(place);
          continue;
        }
      }
      each.leaving = !sameCrew(each.ship, incoming);
    }
    for (const [place, ship] of there) {
      const known = this.flying.get(place);
      if (known?.leaving) continue;
      if (known) known.ship = ship;
      else this.flying.set(place, { ship, arrived: fresh || steady ? 1 : 0, leaving: false });
    }
  }

  /** The chart follows the very same arrivals, departures and occupied places as the bridge windows. */
  get chartShips(): ReadonlyMap<number, Pick<Flying, 'arrived' | 'leaving'>> {
    return this.flying;
  }

  /** The names over the vessels the last picture showed, from `eye`: near enough to it for a name to be read. */
  names([eyeX, eyeY, eyeZ]: Point): CommanderPresence[] {
    return [...this.hung, ...this.convoys].flatMap(({ id, at: [x, y, z] }) => {
      if (!this.seen.has(id)) return [];
      const convoy = this.convoys.find((member) => member.id === id);
      const ship = convoy ? undefined : this.shipOf(id);
      if (!ship && !convoy) return [];
      const way = [MIDDLE[0] + x - eyeX, MIDDLE[1] + y + OVER - eyeY, MIDDLE[2] + z - eyeZ] as const;
      const far = Math.hypot(...way);
      // Behind all who stand on the deck. A name fades from 38 metres on, which is a vessel at 190.
      const near = (8 + far * 0.16) / far;
      const label = convoy
        ? { name: convoy.label, ...(convoy.tag && { tag: convoy.tag }), ...(convoy.ai && { ai: true }) }
        : companyLabel(ship!);
      return {
        ...{
          id,
          ...label,
          vessel: convoy?.vessel ?? vesselName({ vessel: ship!.name }),
          level: convoy?.level ?? ship!.crew[0]!.level,
        },
        ...(ship?.crew[0]!.busy && { busy: true }),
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
    steady = false,
  ): void {
    if (!camera || !field) return;
    const [view, ahead] = [viewOf(camera), gaze(camera)];
    const off = ({ at }: Neighbour) => Math.acos(dot([...at], [...ahead]) / Math.hypot(...at));
    const [nearest] = [...this.hung].sort((one, other) => off(one) - off(other));
    const people: CommanderPresence[] = [];
    const ship = nearest && this.shipOf(nearest.id);
    if (ship && off(nearest) < LOOKED_AT && skyClear(field, camera, nearest.at)) {
      const { id, at, vessel } = nearest;
      const near = 12 / Math.hypot(...at);
      people.push({
        ...{ id, ...companyLabel(ship), vessel: vesselName({ vessel }) },
        level: ship.crew[0]!.level,
        ...(ship?.crew[0]!.busy && { busy: true }),
        ...{ x: camera.x + at[0] * near, y: camera.y + (at[1] + OVER) * near, z: camera.z + at[2] * near },
      });
    }
    const time = this.clock.now() / 1000;
    this.plates.draw(ctx, screen.width, screen.height, view, [], people, '', time, {
      safe: screen.safe,
      touch,
      steady,
    });
  }

  /** The other player's vessel drawn as `id`. */
  private shipOf(id: string): CrewedShip | undefined {
    return this.flying.get((Number(id.split('-')[1]) + (this.own ?? 0)) % ORBIT_PLACES)?.ship;
  }

  /** Pilots with an actual berth, regardless of camera direction or duplicate vessel names. */
  pilots(): string[] {
    const ids: string[] = [];
    for (const { ship, leaving } of this.flying.values()) {
      if (!leaving && ship.pilot) ids.push(ship.pilot);
    }
    return ids;
  }

  /** Who is aboard the other vessels, for the menu's list of those in the same place, each under their vessel's
   *  name. */
  crews(): SocialPlayer[] {
    return (this.link.orbit?.ships ?? []).flatMap(({ place, name: vessel, crew }) =>
      crew.map(({ account, name, tag, level, busy }, index) => ({
        ...(tag && { tag }),
        ...(busy && { busy }),
        ...{ name, level, vessel: vesselName({ vessel }), online: true },
        ...(account ? { id: `@${account}` } : { id: `#${SHIP}${place}-${index}`, guest: true }),
      })),
    );
  }
}

/** Whether a vessel seen before is the one now in its place: someone who was aboard it still is. */
const sameCrew = (was: CrewedShip, now: CrewedShip | undefined) =>
  was.pilot === now?.pilot &&
  now?.crew.some((each) =>
    was.crew.some(({ account, name }) => account === each.account && (account ?? name === each.name)),
  );

/** A vessel is known by how many places it is after the player's own, in the deck's windows and over a mission. It
 *  shows the player one side from there, so one seen from another place is another to whatever draws it. */
const SHIP = 'ship-';
const SKY = 'sky-';
/** How far from where the player looks a vessel is still the one looked at, radians. */
const LOOKED_AT = 0.13;
