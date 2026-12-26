// One route at a time per Foundry. Orders use the campaign clock and the same borders as the galaxy map.
import type { Foundry } from '../armory.ts';
import { CONTROL, type Fleet, type Orbit, type Order, victor, WATCH } from './fleet.ts';
import { PLANETS, planetOf } from './galaxy.ts';
import { FACTIONS, GROUND, holderOf } from './territory.ts';
import type { Front, War } from './war.ts';

type Navy = Record<Foundry, Fleet>;
type Contest = Front & { attacker: Foundry; defender: Foundry };
const world = (region: string) => planetOf(region)!.id;
const paths = new Map<string, Map<string, readonly string[]>>();

/** A breadth-first walk in chart order. Gas worlds can be crossed but have no fleet operations. */
function routes(from: string) {
  let known = paths.get(from);
  if (known) return known;
  known = new Map([[from, []]]);
  for (const [planet, path] of known)
    for (const next of PLANETS.get(planet)!.borders) if (!known.has(next)) known.set(next, [...path, next]);
  paths.set(from, known);
  return known;
}

function berth(war: War, faction: Foundry, from?: string, withdraw = false) {
  const home = GROUND.filter((region) => holderOf(war, region) === faction);
  const safe = home.filter((region) => !war.fronts.some((front) => front.region === region));
  const remote = withdraw ? safe.filter((region) => world(region) !== from) : [];
  const options = remote.length ? remote : safe.length ? safe : home;
  if (from) {
    const jumps = routes(from);
    options.sort((a, b) => jumps.get(world(a))!.length - jumps.get(world(b))!.length);
  }
  return options[0] ?? GROUND[0]!;
}

function launch(war: War, faction: Foundry): Fleet {
  const region = berth(war, faction);
  return {
    faction,
    region,
    at: world(region),
    route: [],
    hull: [100, 100, 100],
    front: null,
    council: false,
    order: 'patrol',
    since: war.hour,
    until: war.hour,
  };
}

function send(war: War, ship: Fleet, order: Order, region: string, front: number | null, council = false): Fleet {
  const route = routes(ship.at).get(world(region))!;
  return { ...ship, region, route, front, order, council, since: war.hour, until: war.hour + route.length };
}

const damaged = (ship: Fleet) => ship.hull[0]! <= 50 || ship.hull.includes(0);

/** A disabled escort is absent until a repair berth is reached. Neither currency nor population shortens a repair. */
function service(war: War, ship: Fleet): Fleet {
  const docked = ship.order === 'recovery' && holderOf(war, ship.region) === ship.faction;
  const home = docked ? ship : send(war, ship, 'recovery', berth(war, ship.faction, ship.at, true), null);
  if (home.route.length) return home;
  const stayed = docked && ship.since < war.hour && !war.fleets?.[ship.faction].route.length;
  const restored = (n: number) => Math.min(100, n + (stayed ? 25 : 0));
  const hull = home.hull.map(restored);
  const left = Math.ceil((100 - Math.min(...hull)) / 25);
  return { ...home, hull, order: left ? 'recovery' : 'patrol', until: war.hour + left };
}

function hit(ship: Fleet, won: boolean | null, marks: number): Fleet {
  const [bow, port, starboard] = ship.hull;
  const loss = won === null ? 8 : won ? 5 : 20;
  const hurt = (health: number, amount: number) => Math.max(0, health - amount);
  return { ...ship, hull: [hurt(bow!, loss), hurt(port!, loss * 2 + marks * 5), hurt(starboard!, loss + marks * 5)] };
}

const targets = (fleet: Fleet, front: Pick<Front, 'region' | 'opened'>) =>
  fleet.region === front.region && fleet.front === front.opened;

function resolve(ships: Navy, orbit: Orbit): Orbit {
  const { attacker, defender, raid, guard, until } = orbit;
  const winner = victor(orbit);
  for (const side of [attacker, defender]) {
    const ship = hit(ships[side], winner && winner === side, side === attacker ? guard : raid);
    const order = winner === side ? (side === attacker ? 'blockade' : 'escort') : ship.order;
    ships[side] = { ...ship, order, until };
  }
  return { ...orbit, winner };
}

/** Close a naval action with the ground front. Nothing can carry a blockade into a later fight for that region. */
export function standDown(war: War, front: Front): War {
  if (!war.fleets || !war.orbits) return war;
  const ships = { ...war.fleets };
  const orbits = war.orbits.filter((battle) => {
    if (battle.region !== front.region || battle.front !== front.opened) return true;
    if (battle.winner === undefined) resolve(ships, battle);
    return false;
  });
  let changed = false;
  for (const faction of FACTIONS) {
    const ship = ships[faction];
    if (!targets(ship, front)) continue;
    changed = true;
    const order = damaged(ship) ? 'recovery' : 'patrol';
    ships[faction] = send(war, ship, order, berth(war, faction, ship.at, order === 'recovery'), null);
  }
  return changed || orbits.length !== war.orbits.length ? { ...war, fleets: ships, orbits } : war;
}

function priority(war: War, front: Contest) {
  const round = war.councils?.[front.attacker];
  const voted = [round?.previous, round?.reserve].some(
    (verdict) => verdict?.status === 'launched' && verdict.region === front.region && verdict.opened <= front.opened,
  );
  const depot = Object.values(war.posts ?? {}).some(
    (post) => post.source === front.region && post.owner === front.defender,
  );
  const escort = depot || !!war.posts?.[front.region];
  return { voted, escort };
}

function open(war: War, front: Contest, ships: Navy, orbits: Orbit[]) {
  const { attacker, defender, region, opened } = front;
  const invader = ships[attacker],
    home = ships[defender];
  const { voted, escort } = priority(war, front);
  const raid = targets(invader, front) ? invader : send(war, invader, 'invasion', region, opened, voted);
  const guard = targets(home, front) ? home : send(war, home, escort ? 'escort' : 'defense', region, opened);
  const arrival = war.hour + Math.max(raid.route.length, guard.route.length);
  const until = arrival + WATCH;
  const order = guard.route.length && !raid.route.length ? 'interception' : guard.order;
  ships[attacker] = { ...raid, until: raid.route.length ? raid.until : until };
  ships[defender] = { ...guard, order, until: guard.route.length ? guard.until : until };
  if (arrival > war.hour) return;
  orbits.push({
    region,
    front: opened,
    hour: war.hour,
    ends: until,
    until: until + CONTROL,
    attacker,
    defender,
    raid: 0,
    guard: 0,
  });
}

/** Move once per campaign hour. Both sides are reserved together even if one travels farther. */
export function dispatch(war: War): War {
  const { hour } = war;
  const ships = {} as Navy;
  for (const faction of FACTIONS) {
    const before = war.fleets?.[faction] ?? launch(war, faction);
    const [next, ...route] = before.route;
    ships[faction] = next && before.since < hour ? { ...before, at: next, route } : before;
  }
  const busy = new Set<Foundry>();
  const orbits: Orbit[] = [];
  const released = new Set<string>();
  for (const old of war.orbits ?? []) {
    if (!war.fronts.some((front) => old.region === front.region && old.front === front.opened)) continue;
    const battle = old.winner === undefined && old.ends <= hour ? resolve(ships, old) : old;
    if (battle.until <= hour) {
      released.add(battle.region);
      for (const side of [battle.attacker, battle.defender]) {
        const ship = ships[side];
        if (ship.front === battle.front && ship.region === battle.region)
          ships[side] = { ...ship, order: 'patrol', front: null, council: false };
      }
      continue;
    }
    // A beaten line withdraws. Keep both factions reserved through the same respite, even on a draw.
    for (const faction of [battle.attacker, battle.defender]) {
      const ship = ships[faction];
      if (battle.winner && battle.winner !== faction) {
        if (targets(ship, { region: battle.region, opened: battle.front })) {
          const back = send(war, ship, 'patrol', berth(war, faction, ship.at, true), null);
          ships[faction] = back.route.length ? back : { ...back, until: battle.until };
        }
        if (damaged(ships[faction]) || ships[faction].order === 'recovery')
          ships[faction] = service(war, ships[faction]);
        else if (!ships[faction].route.length) ships[faction] = { ...ships[faction], until: battle.until };
      }
      busy.add(faction);
    }
    orbits.push(battle);
  }
  for (const faction of FACTIONS) {
    const ship = ships[faction];
    if (busy.has(faction) || (!damaged(ship) && ship.order !== 'recovery')) continue;
    ships[faction] = service(war, ship);
    if (ships[faction].order === 'recovery') busy.add(faction);
  }
  const choices = war.fronts.filter(
    (active): active is Contest =>
      !!active.attacker &&
      active.attacker !== 'Lattice' &&
      !!active.defender &&
      active.defender !== 'Lattice' &&
      active.attacker !== active.defender,
  );
  const ranked = choices.map((front) => {
    const { voted, escort } = priority(war, front);
    const enRoute =
      !released.has(front.region) && targets(ships[front.attacker], front) && targets(ships[front.defender], front);
    return {
      front,
      value: (enRoute ? 16 : 0) + (voted ? 8 : 0) - (released.has(front.region) ? 4 : 0) + (escort ? 2 : 0),
    };
  });
  for (const { front } of ranked.sort((a, b) => b.value - a.value || a.front.opened - b.front.opened)) {
    const { attacker, defender, region, ends } = front;
    if (busy.has(attacker) || busy.has(defender)) continue;
    const travel = Math.max(...[attacker, defender].map((side) => routes(ships[side].at).get(world(region))!.length));
    if (ends !== null && hour + travel + WATCH >= ends) continue;
    open(war, front, ships, orbits);
    busy.add(attacker);
    busy.add(defender);
  }
  for (const faction of FACTIONS) {
    if (busy.has(faction)) continue;
    const ship = ships[faction];
    if (
      ship.order !== 'patrol' ||
      holderOf(war, ship.region) !== faction ||
      (ship.until <= hour && !ship.route.length)
    ) {
      const patrol = send(war, ship, 'patrol', berth(war, faction, ship.at), null);
      ships[faction] = patrol.route.length ? patrol : { ...patrol, until: patrol.until + WATCH };
    }
  }
  return { ...war, fleets: ships, orbits };
}
