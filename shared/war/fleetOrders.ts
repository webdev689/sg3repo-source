// One route at a time per Foundry. Orders use the campaign clock and the same borders as the galaxy map.
import type { Foundry } from '../armory.ts';
import { COUNCIL_HOURS } from './council.ts';
import { CONTROL, type Fleet, type Orbit, type Order, victor, WATCH } from './fleet.ts';
import { hasGround, PLANETS, planetOf } from './galaxy.ts';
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

const threatened = (war: War, region: string) => war.fronts.some((front) => front.region === region);

function berth(war: War, faction: Foundry, from?: string, withdraw = false) {
  const home = GROUND.filter((region) => holderOf(war, region) === faction);
  const safe = home.filter((region) => !threatened(war, region));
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

const displaced = (war: War, ship: Fleet) => ship.front === null && holderOf(war, ship.region) !== ship.faction;
const repairHours = (ship: Fleet) => Math.ceil((100 - Math.min(...ship.hull)) / 25);

/** A captured dock cannot cancel unfinished repairs. A local berth starts its timer immediately. */
function returnHome(war: War, ship: Fleet, withdraw = false): Fleet {
  const recovery = ship.order === 'recovery' || damaged(ship);
  const region = berth(war, ship.faction, ship.at, withdraw || recovery);
  const home = send(war, ship, recovery ? 'recovery' : 'patrol', region, null);
  return home.route.length ? home : { ...home, until: war.hour + (recovery ? repairHours(home) : WATCH) };
}

/** The ETA counts jumps until arrival and then full docked hours. Re-reading this hour grants no repair. */
function service(war: War, ship: Fleet): Fleet {
  if (ship.order !== 'recovery' || displaced(war, ship)) return returnHome(war, ship);
  if (ship.route.length) return ship;
  const left = repairHours(ship);
  const arrived = war.fleets?.[ship.faction]?.route.length;
  if (arrived) return { ...ship, until: war.hour + left };
  if (ship.until - left >= war.hour) return ship;
  const hull = ship.hull.map((n) => Math.min(100, n + 25));
  return { ...ship, hull, order: left > 1 ? 'recovery' : 'patrol', until: war.hour + left - 1 };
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
  if (!war.fleets) return war;
  const ships = { ...war.fleets };
  let defeated: Foundry | undefined;
  const orbits = (war.orbits ?? []).filter((battle) => {
    if (battle.region !== front.region || battle.front !== front.opened) return true;
    if (battle.winner === undefined) {
      const { winner } = resolve(ships, battle);
      if (winner) defeated = winner === battle.attacker ? battle.defender : battle.attacker;
    }
    return false;
  });
  let changed = false;
  for (const faction of FACTIONS) {
    const ship = ships[faction];
    if (!targets(ship, front) && !displaced(war, ship)) continue;
    changed = true;
    ships[faction] = returnHome(war, ship, defeated === faction);
  }
  return changed || orbits.length !== war.orbits?.length ? { ...war, fleets: ships, orbits } : war;
}

function priority(war: War, front: Contest) {
  const round = war.councils?.[front.attacker];
  // Older saves only carry the most recent verdict. New fronts retain the launch after the ballot rotates.
  const voted =
    front.council ||
    [round?.previous, round?.reserve].some(
      (verdict) =>
        verdict?.status === 'launched' &&
        verdict.region === front.region &&
        verdict.opened + COUNCIL_HOURS <= front.opened,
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
  const duty = escort ? 'escort' : 'defense';
  const guard = targets(home, front) ? home : send(war, home, duty, region, opened);
  const arrival = war.hour + Math.max(raid.route.length, guard.route.length);
  const until = arrival + WATCH;
  const order = guard.route.length && !raid.route.length ? 'interception' : duty;
  ships[attacker] = { ...raid, order: 'invasion', until: raid.route.length ? raid.until : until };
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
  const choices = war.fronts.filter(
    (active): active is Contest =>
      !!active.attacker &&
      active.attacker !== 'Lattice' &&
      !!active.defender &&
      active.defender !== 'Lattice' &&
      active.attacker !== active.defender &&
      hasGround(active.region),
  );
  const ships = {} as Navy;
  for (const faction of FACTIONS) {
    const before = war.fleets?.[faction] ?? launch(war, faction);
    const retired =
      before.front !== null &&
      !choices.some((front) => targets(before, front) && (front.attacker === faction || front.defender === faction));
    if (retired || displaced(war, before)) {
      ships[faction] = returnHome(war, before);
      continue;
    }
    // Muster may have opened a new front at the berth chosen just before the hour turned.
    if (before.order === 'patrol' && threatened(war, before.region)) {
      const safe = returnHome(war, before);
      if (safe.region !== before.region) {
        ships[faction] = safe;
        continue;
      }
    }
    const [next, ...route] = before.route;
    const departed = before.until - before.route.length;
    ships[faction] = next && departed < hour ? { ...before, at: next, route } : before;
  }
  const busy = new Set<Foundry>();
  const orbits: Orbit[] = [];
  const released = new Set<string>();
  // A watch cannot survive a missing formation. Newly commissioned ships must travel from home.
  for (const old of war.orbits ?? []) {
    if (!war.fleets?.[old.attacker] || !war.fleets?.[old.defender]) continue;
    if (
      !choices.some(
        (front) =>
          old.region === front.region &&
          old.front === front.opened &&
          old.attacker === front.attacker &&
          old.defender === front.defender,
      )
    )
      continue;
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
        if (targets(ship, { region: battle.region, opened: battle.front }))
          ships[faction] = returnHome(war, ship, true);
        else if (damaged(ship) || ship.order === 'recovery') ships[faction] = service(war, ship);
        const back = ships[faction];
        if (back.order === 'patrol' && !back.route.length) ships[faction] = { ...back, until: battle.until };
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
    if (ship.order !== 'patrol' || (ship.until <= hour && !ship.route.length)) ships[faction] = returnHome(war, ship);
  }
  return { ...war, fleets: ships, orbits };
}
