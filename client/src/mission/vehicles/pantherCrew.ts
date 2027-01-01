// The seat mask belongs to the room. A commander's Company seat and their current
// Starfarer's pad can differ, and neither one is a seat in the Panther.
import { fieldLook, factions } from '../../../../shared/crew/portrait.ts';
import { fieldIdentity, memberIdentity } from '../../platform/uniformIdentity.ts';
import type { Chair, VehicleState } from '../../rules/vehicles.ts';
import { soldierSeed } from '../hostiles/soldierLooks.ts';
import type { Look, Profile, Run } from '../run.ts';
import { SEATS } from './pantherSeat.ts';

export type Occupants = Partial<Record<Chair, Look>>;

/** The army assigns an anonymous crew, not a copy of the nearest player's squad.
 * Use the infantry's stable appearance stream and the uniform of the owning army. */
export function armySeat(car: VehicleState, index: number, side = car.side) {
  const faction = factions.find((name) => name === side);
  return faction ? fieldLook(soldierSeed(4 * car.id + index), faction) : undefined;
}

export function pantherCrew(
  run: Pick<Run, 'squad' | 'ride' | 'members' | 'conquest' | 'front'>,
  profile: Profile,
  car: VehicleState,
): Occupants {
  const seats: Occupants = {};
  const mask = car.roam?.crew ?? 0;
  if (!mask) return seats;
  const { ride, members, squad, conquest, front } = run;
  const army = conquest?.armour.crews.find(({ id }) => id === car.id);
  const relief = front?.crews?.find(({ id }) => id === car.id);
  const me = squad?.me ?? 0;
  const here = ride?.id === car.id;
  const pads = new Map<Chair, number>();
  // A commandeered roof gun in Conquest sends the sights alone. On a
  // deserted hull the commander works both controls from the only seat.
  const station = mask & 2 && car.roam?.arms === 'roof' ? 'gun' : 'wheel';
  const commander = army?.gear ? army.pad : undefined;
  if (commander !== null && commander !== undefined) pads.set(station, commander);
  if (here) pads.set('chair' in ride ? ride.chair : station, me);
  const unplaced: number[] = [];
  for (const mate of squad?.mates ?? []) {
    if (mate.aboard !== car.id || mate.slot === commander) continue;
    if (mate.chair) pads.set(mate.chair, mate.slot);
    else unplaced.push(mate.slot);
  }
  // Old recordings know the hull but not the passenger chair. Resolve only
  // the unambiguous case. Never assign an identity by squad array order.
  const free = SEATS.filter(([chair], index) => mask & (1 << index) && !pads.has(chair));
  if (unplaced.length === 1 && free.length === 1 && ![...pads.values()].includes(unplaced[0]!))
    pads.set(free[0]![0], unplaced[0]!);
  for (const [index, [chair]] of SEATS.entries()) {
    if (!(mask & (1 << index))) continue;
    const slot = pads.get(chair);
    if (slot !== undefined) {
      const member = members?.[slot];
      if (member) seats[chair] = memberIdentity(member).look;
      else if (slot === me && here) seats[chair] = fieldIdentity(profile).look;
    } else if (index < 2 && (army?.gear || relief?.order)) {
      const look = armySeat(car, index, army ? conquest?.[army.side] : (car.side ?? front?.ours));
      if (look) seats[chair] = look;
    }
  }
  return seats;
}
