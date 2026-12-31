// Interpolate only what the accounts placed here. These names never enter human attendance, Company tickets,
// mission ownership or the presence messages sent by this page.
import type { Pilot, Watch } from '../../../shared/commanders.ts';
import { factions, fieldLook } from '../../../shared/crew/portrait.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import type { Visitor } from '../net/courtLink.ts';
import type { Orbit, OrbitShip } from '../net/orbitLink.ts';
import { liveries, liveryCode, patterns } from '../platform/liveries.ts';

export type Traffic = () => { watch: Watch; seconds: number } | undefined;

// A server clock shared by the city, the deck and the orbit. Don't reset a walk on every Social poll.
// Let old assignments lapse when the accounts stop answering.
export function pilotTraffic(read: () => Watch | undefined, clock: Pick<Clock, 'now'>): Traffic {
  let stamp = -Infinity;
  let offset = -Infinity;
  return () => {
    const watch = read();
    if (!watch || !Number.isFinite(watch.now)) {
      stamp = offset = -Infinity;
      return;
    }
    const now = clock.now();
    if (stamp !== watch.now) {
      stamp = watch.now;
      if (Math.abs(now + offset - stamp) > 1500) offset = stamp - now;
    }
    const elapsed = now + offset;
    if (elapsed - stamp > 100_000) return;
    return { watch, seconds: elapsed / 1000 };
  };
}

// Social snapshots are immutable between reads. Index the block list once, even in a full city.
const hidden = new WeakMap<Watch, ReadonlySet<string>>();
export function blockedPilots(watch: Watch) {
  let blocked = hidden.get(watch);
  if (!blocked) {
    blocked = new Set(watch.contacts.filter((entry) => entry.bond === 'blocked').map((entry) => entry.id));
    hidden.set(watch, blocked);
  }
  return blocked;
}

/** A commander walking out has already given up their place in Social. */
export function assignedPilots(people: readonly Pick<Visitor, 'id'>[]): string[] {
  return people.flatMap(({ id }) => (id.startsWith('ai:') ? [id.slice(3)] : []));
}

const label = (pilot: Pilot) => '[AI] ' + pilot.name;

export function visiting(pilot: Pilot): Pick<Visitor, 'id' | 'name' | 'level' | 'look' | 'account'> {
  return {
    id: 'ai:' + pilot.id,
    account: null,
    name: label(pilot),
    level: pilot.level,
    look: fieldLook(pilot.seed, pilot.pledge),
  };
}

export interface CrewedShip extends OrbitShip {
  readonly pilot?: string;
}

function shipOf(pilot: Pilot, place: number): CrewedShip {
  const seed = pilot.seed >>> 0;
  const color = seed % 3 ? factions.indexOf(pilot.pledge) : (seed >>> 8) % liveries.length;
  return {
    pilot: pilot.id,
    place,
    name: pilot.vessel,
    pledge: pilot.pledge,
    livery: liveryCode(color, (seed >>> 16) % patterns.length),
    modules: pilot.modules,
    crew: [{ account: null, name: label(pilot), level: pilot.level }],
  };
}

// Fill the closest empty berths on alternating sides. Keep prior positions while occupied, even if the
// results change order. A human always gets their assigned place, including the current player's ship.
export class PilotBerths {
  private prior: Orbit | null = null;
  private visitors: Watch | undefined;
  private ships: readonly CrewedShip[] = [];

  around(orbit: Orbit | null, traffic?: ReturnType<Traffic>, planet?: string): readonly CrewedShip[] {
    const watch = traffic?.watch;
    const local = !planet || watch?.planet.trim().toLowerCase() === planet.trim().toLowerCase();
    const visitors = local ? watch : undefined;
    if (orbit === this.prior && visitors === this.visitors) return this.ships;
    const continuing = !!orbit && orbit.place === this.prior?.place;
    this.prior = orbit;
    this.visitors = visitors;
    if (!orbit || !visitors?.orbit.length) return (this.ships = orbit?.ships ?? []);
    const ships: CrewedShip[] = [...orbit.ships];
    const held = new Set([orbit.place, ...ships.map((ship) => ship.place)]);
    const blocked = blockedPilots(visitors);
    const pilots = visitors.orbit.filter((pilot) => !blocked.has(pilot.id));
    const remaining = new Map(pilots.slice(0, ORBIT_PLACES - held.size).map((pilot) => [pilot.id, pilot]));
    if (continuing) {
      for (const { pilot, place } of this.ships) {
        const kept = pilot && remaining.get(pilot);
        if (!kept || held.has(place)) continue;
        ships.push(shipOf(kept, place));
        remaining.delete(kept.id);
        held.add(place);
      }
    }
    let step = 0;
    for (const pilot of remaining.values()) {
      while (++step < ORBIT_PLACES) {
        const side = step % 2 ? 1 : -1;
        const place = (orbit.place + side * Math.ceil(step / 2) + ORBIT_PLACES) % ORBIT_PLACES;
        if (held.has(place)) continue;
        ships.push(shipOf(pilot, place));
        held.add(place);
        break;
      }
    }
    this.ships = ships;
    return ships;
  }
}
