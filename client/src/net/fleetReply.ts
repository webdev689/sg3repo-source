// Accept only complete formations and flights that still belong to the reported map. A pre-fleet war remains usable.
import type { Foundry } from '../../../shared/armory.ts';
import {
  CONTROL,
  type Fleet,
  type Fleets,
  MARKS,
  ORDERS,
  type Orbit,
  RUN_LIMIT,
  victor,
  WATCH,
} from '../../../shared/war/fleet.ts';
import { beside, hasGround, PLANETS, planetOf } from '../../../shared/war/galaxy.ts';
import { POST_LOADS } from '../../../shared/war/supply.ts';
import { FACTIONS, type Front, type War } from '../../../shared/war/war.ts';

const valid = (n: number) => Number.isSafeInteger(n) && n >= 0;
const ground = (region: string) => typeof region === 'string' && hasGround(region);

function formation(fleet: Fleet | undefined, side: Foundry, hour: number) {
  if (!fleet || fleet.faction !== side || !ORDERS.includes(fleet.order) || !ground(fleet.region)) return false;
  const { at, route, hull, since, until, front, council } = fleet;
  if (!valid(since) || since > hour || !valid(until) || until < since || typeof council !== 'boolean') return false;
  if (front !== null && (!valid(front) || front > hour)) return false;
  if (!Array.isArray(hull) || hull.length !== 3 || !hull.every((n: number) => valid(n) && n <= 100)) return false;
  if (!PLANETS.has(at) || !Array.isArray(route) || route.length >= PLANETS.size) return false;
  if (
    route.length &&
    (until !== hour + route.length || new Set([at, ...(route as string[])]).size !== route.length + 1)
  )
    return false;
  if ((front === null) !== (fleet.order === 'patrol' || fleet.order === 'recovery')) return false;
  let current = at;
  for (const next of route) {
    if (!PLANETS.get(current)?.borders.includes(next as string)) return false;
    current = next as string;
  }
  return current === planetOf(fleet.region)?.id;
}

function engagement(battle: Orbit, hour: number, fronts: readonly Front[], fleets: Fleets) {
  if (!battle || !ground(battle.region)) return false;
  const { attacker, defender, front, raid, guard, ends, until, winner } = battle;
  if (!FACTIONS.includes(attacker) || !FACTIONS.includes(defender) || attacker === defender) return false;
  if (!valid(raid) || !valid(guard) || raid > MARKS || guard > MARKS) return false;
  const runs = (n: number | undefined, marks: number) => n === undefined || (valid(n) && n >= marks && n <= RUN_LIMIT);
  if (!runs(battle.raidRuns, raid) || !runs(battle.guardRuns, guard)) return false;
  if (!valid(battle.hour) || battle.hour > hour || ends !== battle.hour + WATCH || until !== ends + CONTROL)
    return false;
  if (until <= hour || winner !== (hour < ends ? undefined : victor(battle))) return false;
  // A defeated fleet has already been released to withdraw. Everyone else must be on this exact field.
  for (const side of [attacker, defender]) {
    const ship = fleets[side];
    if (winner && winner !== side) {
      if (ship.front !== null) return false;
      continue;
    }
    if (ship.region !== battle.region || ship.front !== front || ship.route.length) return false;
    if (ship.until !== (winner === undefined ? ends : until)) return false;
    if (side === attacker) {
      if (ship.order !== (winner === side ? 'blockade' : 'invasion')) return false;
    } else if (!['defense', 'escort', 'interception'].includes(ship.order)) return false;
  }
  return fronts.some(
    (active) =>
      active.region === battle.region &&
      active.opened === front &&
      active.attacker === attacker &&
      active.defender === defender,
  );
}

export function fleetReply(
  body: Readonly<Record<string, unknown>>,
  hour: number,
  fronts: readonly Front[],
): Pick<War, 'posts' | 'fleets' | 'orbits'> {
  const { posts, fleets, orbits } = body as Partial<War>;
  const stores =
    posts &&
    typeof posts === 'object' &&
    !Array.isArray(posts) &&
    Object.entries(posts).every(
      ([region, post]) =>
        ground(region) &&
        post &&
        FACTIONS.includes(post.owner) &&
        valid(post.loads) &&
        post.loads > 0 &&
        post.loads <= POST_LOADS &&
        (post.source === null || (ground(post.source) && beside(region).includes(post.source))) &&
        (post.cut === undefined || (valid(post.cut) && post.cut <= hour)),
    );
  const supplied = stores ? { posts } : {};
  if (
    !fleets ||
    Object.keys(fleets).length !== FACTIONS.length ||
    !FACTIONS.every((name) => {
      const fleet = fleets[name];
      return (
        formation(fleet, name, hour) &&
        (fleet.front === null ||
          fronts.some(
            (active) =>
              active.region === fleet.region &&
              active.opened === fleet.front &&
              (active.attacker === name || active.defender === name),
          ))
      );
    })
  )
    return supplied;
  if (
    !Array.isArray(orbits) ||
    orbits.length > 2 ||
    !orbits.every((entry: Orbit) => engagement(entry, hour, fronts, fleets))
  )
    return supplied;
  if (new Set(orbits.flatMap((entry: Orbit) => [entry.attacker, entry.defender])).size !== 2 * orbits.length)
    return supplied;
  return { ...supplied, fleets, orbits };
}
