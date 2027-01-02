// Interpolate only what the accounts placed here. These names never enter human attendance, Company tickets,
// mission ownership or the presence messages sent by this page.
import { unionLink } from '../net/unionLink.ts';
import { validSigil } from '../../../shared/union/catalog.ts';
import type { UnionView } from '../../../shared/union/types.ts';
import { titleOf } from '../../../shared/crew/titles.ts';
import { style } from '../../../shared/crew/look.ts';
import type { Pilot, Watch } from '../../../shared/commanders.ts';
import { commanderLook } from '../../../shared/crew/portrait.ts';
import { commanderPaint } from '../../../shared/crew/vesselPaint.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import type { CommanderDisplay } from '../../../shared/rooms/departures.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import type { Visitor } from '../net/courtLink.ts';
import type { Orbit, OrbitShip } from '../net/orbitLink.ts';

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

// A Company may still have assigned pilots down on a mission when a friend comes aboard late.
// Index their absence and the block list once per immutable Social snapshot.
const hidden = new WeakMap<Watch, { registry: UnionView | undefined; absent: ReadonlySet<string> }>();
export function absentPilots(watch: Watch) {
  const prior = hidden.get(watch);
  const registry = unionLink.current();
  if (prior && prior.registry === registry) return prior.absent;
  const absent = new Set(watch.contacts.filter((entry) => entry.bond === 'blocked').map((entry) => entry.id));
  for (const person of watch.deployed ?? []) absent.add(person.id);
  // The Union snapshot and Social watch refresh independently. Suppress
  // stale departures until the next assignment list arrives.
  for (const group of registry?.formations ?? [])
    for (const person of group.aboard)
      if (person.ai && !watch.party.some((pilot) => pilot.id === person.id)) absent.add(person.id);
  hidden.set(watch, { registry, absent });
  return absent;
}

/** A commander walking out has already given up their place in Social. */
export function assignedPilots(people: readonly Pick<Visitor, 'id'>[]): string[] {
  return people.flatMap(({ id }) => (id.startsWith('ai:') ? [id.slice(3)] : []));
}

function pilotLook(pilot: Pilot) {
  const look = commanderLook(pilot.seed);
  return pilot.outfit === undefined ? look : style({ ...look, outfit: pilot.outfit });
}

export function visiting(
  pilot: Pilot,
): Pick<Visitor, 'id' | 'name' | 'level' | 'look' | 'account' | 'title' | 'glyph'> & { readonly ai: true } {
  const title = titleOf(pilot.title);
  return {
    id: 'ai:' + pilot.id,
    ai: true,
    account: null,
    name: pilot.name,
    level: pilot.level,
    look: pilotLook(pilot),
    ...(title && { title: title.name }),
    ...(pilot.glyph && { glyph: pilot.glyph }),
  };
}

export interface CrewedShip extends OrbitShip {
  readonly pilot?: string;
}

function shipOf(pilot: Pilot, place: number): CrewedShip {
  return {
    pilot: pilot.id,
    place,
    name: pilot.vessel,
    pledge: pilot.pledge,
    livery: commanderPaint(pilot.seed, pilot.pledge),
    modules: pilot.modules,
    crew: [{ account: null, name: pilot.name, level: pilot.level }],
  };
}

type Displays = Readonly<Record<string, CommanderDisplay>>;
const profiles = new WeakMap<Watch, { registry: UnionView | undefined; displays: Displays }>();

/** Social and the Union register refresh separately. Only the pilot's public ID identifies
 * their membership. A missing register entry leaves it unknown, an empty tag confirms none. */
export function pilotDisplays(watch: Watch): Displays {
  const prior = profiles.get(watch);
  const registry = unionLink.current();
  if (prior && prior.registry === registry) return prior.displays;
  const people = new Map(registry?.people?.filter((row) => row.ai).map((row) => [row.id, row]));
  const houses = new Map(registry?.directory?.map((row) => [row.tag, row]));
  function membership(id: string): CommanderDisplay['union'] {
    const person = people.get(id);
    if (!person) return;
    if (person.tag === '') return null;
    const house = houses.get(person.tag);
    if (!house || !validSigil(house.sigil)) return;
    return {
      name: house.name,
      tag: house.tag,
      sigil: house.sigil,
      rank: person.rank,
      outfit: !!person.equipped?.includes('outfit'),
      insignia: !!person.equipped?.includes('insignia'),
    };
  }
  const next: Record<string, CommanderDisplay> = {};
  let changed = false;
  for (const pilot of watch.contacts) {
    if (pilot.bond === 'blocked') continue;
    const union = membership(pilot.id);
    const before = prior?.displays[pilot.id];
    if (before && JSON.stringify(before.union) === JSON.stringify(union)) {
      next[pilot.id] = before;
      continue;
    }
    changed = true;
    next[pilot.id] = {
      alias: pilot.name,
      look: pilotLook(pilot),
      foundry: pilot.pledge,
      vessel: pilot.vessel,
      modules: pilot.modules,
      livery: commanderPaint(pilot.seed, pilot.pledge),
      ...(union !== undefined && { union }),
    };
  }
  const displays = prior && !changed ? prior.displays : next;
  profiles.set(watch, { registry, displays });
  return displays;
}

// A pilot prefers the same berth for everyone in the orbit, including a second viewer joining
// after someone else has moved. Resolve conflicts in a stable order and always seat humans first.
export class PilotBerths {
  private prior: Orbit | null = null;
  private visitors: Watch | undefined;
  private absent: ReadonlySet<string> | undefined;
  private ships: readonly CrewedShip[] = [];

  get current(): boolean {
    return !!this.visitors;
  }

  around(orbit: Orbit | null, traffic?: ReturnType<Traffic>, planet?: string): readonly CrewedShip[] {
    const watch = traffic?.watch;
    const local = !planet || watch?.planet.trim().toLowerCase() === planet.trim().toLowerCase();
    const visitors = local ? watch : undefined;
    const absent = visitors && absentPilots(visitors);
    if (orbit === this.prior && visitors === this.visitors && absent === this.absent) return this.ships;
    this.absent = absent;
    this.prior = orbit;
    this.visitors = visitors;
    if (!orbit || !visitors?.orbit.length || !absent) return (this.ships = orbit?.ships ?? []);
    const ships: CrewedShip[] = [...orbit.ships];
    const held = new Set([orbit.place, ...ships.map((ship) => ship.place)]);
    const pilots = visitors.orbit.filter((pilot) => pilot.online && !absent.has(pilot.id));
    const remaining = pilots.slice(0, ORBIT_PLACES - held.size).sort((a, b) => a.seed - b.seed);
    for (const pilot of remaining) {
      const preferred = (pilot.seed >>> 0) % ORBIT_PLACES;
      for (let step = 0; step < ORBIT_PLACES; step++) {
        const side = step % 2 ? 1 : -1;
        const place = (preferred + side * Math.ceil(step / 2) + ORBIT_PLACES) % ORBIT_PLACES;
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
