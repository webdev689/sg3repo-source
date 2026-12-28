// Fleet orders, their regional contest and the task a Company takes into a mission.
import type { Foundry } from '../armory.ts';
import type { Result, War } from './war.ts';

export const WATCH = 6;
export const CONTROL = 3;
export const MARKS = 2;
export const RUN_LIMIT = 6;
export const ORDERS = ['invasion', 'defense', 'escort', 'blockade', 'interception', 'recovery', 'patrol'] as const;
export type Order = (typeof ORDERS)[number];

export interface Fleet {
  readonly faction: Foundry;
  /** Last planet reached, then each remaining jump. */
  readonly at: string;
  readonly route: readonly string[];
  readonly region: string;
  readonly front: number | null;
  readonly order: Order;
  readonly since: number;
  readonly until: number;
  /** The flagship and both escorts keep their own integrity, even on a new assignment. */
  readonly hull: readonly number[];
  readonly council: boolean;
}

export type Fleets = Readonly<Record<Foundry, Fleet>>;

export interface Orbit {
  readonly region: string;
  readonly front: number;
  readonly hour: number;
  readonly ends: number;
  readonly attacker: Foundry;
  readonly defender: Foundry;
  readonly raid: number;
  readonly guard: number;
  /** Successful extractions before filling each side's marks, with six or more treated alike. */
  readonly raidRuns?: number;
  readonly guardRuns?: number;
  /** Missing while open, null on a draw. */
  readonly winner?: Foundry | null;
  readonly until: number;
}

export interface FleetTask {
  readonly hour: number;
  readonly job: 'raid' | 'guard';
  readonly faction: Foundry;
  readonly region: string;
  readonly front: number;
  readonly ends: number;
  readonly ours: number;
  readonly theirs: number;
  readonly ourRuns?: number;
  readonly theirRuns?: number;
}

export interface FleetCredit {
  readonly job: FleetTask['job'];
  readonly marks: number;
  readonly countedRun?: true;
  readonly status: 'scored' | 'full' | 'missed' | 'expired';
}

export const damaged = (ship: Fleet) => ship.hull[0]! <= 50 || ship.hull.includes(0);
/** A route starts at the last planet reached. Ships underway are already out of its orbit. */
export const onStation = (fleet: Fleet, planet: string) => fleet.at === planet && !fleet.route.length;

export const fleetName = (faction: Foundry): string => faction + ' First Fleet';

export function taskFor(
  war: Pick<War, 'orbits'>,
  region: string,
  opened: number,
  faction: Foundry,
): FleetTask | undefined {
  const battle = war.orbits?.find(
    (entry) => entry.region === region && entry.front === opened && entry.winner === undefined,
  );
  if (!battle || (faction !== battle.attacker && faction !== battle.defender)) return;
  const { hour, ends, raid, guard } = battle;
  const attacks = faction === battle.attacker;
  return {
    faction,
    region,
    front: opened,
    hour,
    ends,
    job: attacks ? 'raid' : 'guard',
    ours: attacks ? raid : guard,
    theirs: attacks ? guard : raid,
    ourRuns: attacks ? (battle.raidRuns ?? raid) : (battle.guardRuns ?? guard),
    theirRuns: attacks ? (battle.guardRuns ?? guard) : (battle.raidRuns ?? raid),
  };
}

/** Use the relay the room saw at extraction and the watch it launched into. An old sortie cannot score a new watch. */
export function fleetResult(war: War, result: Result): { war: War; fleet?: FleetCredit } {
  const { region, opened, pledges, out, fleet } = result;
  const [side] = pledges;
  if (
    !fleet ||
    typeof fleet.secured !== 'boolean' ||
    !Number.isSafeInteger(fleet.hour) ||
    fleet.hour < 0 ||
    !side ||
    !pledges.every((faction) => faction === side)
  )
    return { war };
  const front = war.fronts.find((active) => active.region === region && active.opened === opened);
  if (!front || !front.attacker || front.attacker === 'Lattice' || ![front.attacker, front.defender].includes(side))
    return { war };
  const job = side === front.attacker ? 'raid' : 'guard';
  const orbit = war.orbits?.find(
    (entry) => entry.region === region && entry.front === opened && entry.hour === fleet.hour,
  );
  if (!orbit || orbit.winner !== undefined || war.hour >= orbit.ends || war.hour < orbit.hour)
    return { war, fleet: { job, marks: 0, status: 'expired' } };
  const marks = orbit[job];
  if (marks >= MARKS) return { war, fleet: { job, marks, status: 'full' } };
  if (out !== true) return { war, fleet: { job, marks, status: 'missed' } };
  const field = job === 'raid' ? 'raidRuns' : 'guardRuns';
  const runs = orbit[field] ?? marks;
  const credit = fleet.secured === true;
  if (!credit && runs >= RUN_LIMIT) return { war, fleet: { job, marks, status: 'missed' } };
  const next = afterExtraction(marks, runs, credit);
  const update = { ...orbit, [job]: next.marks, [field]: next.runs };
  const orbits = war.orbits!.map((entry) => (entry === orbit ? update : entry));
  const awarded: FleetCredit = credit
    ? { job, marks: next.marks, status: 'scored' }
    : { job, marks, status: 'missed', countedRun: true };
  return { war: { ...war, orbits }, fleet: awarded };
}

/** The next successful extraction under the same rules for the live result and a planning forecast. */
export function afterExtraction(marks: number, runs: number, secured: boolean) {
  if (marks >= MARKS) return { marks, runs };
  return { marks: marks + Number(secured), runs: Math.min(RUN_LIMIT, runs + 1) };
}

export const relayLead = (ours: number, runs: number, theirs: number, rivalRuns: number) =>
  ours * rivalRuns - theirs * runs;

/** An unanswered watch damages escorts, but cannot close a landing. Count captures per successful extraction
 *  through the second mark. Cross multiplication keeps a solo 1/1 tied with a perfect 2/2. */
export function victor({ raid, guard, attacker, defender, raidRuns = raid, guardRuns = guard }: Orbit) {
  const lead = relayLead(raid, raidRuns, guard, guardRuns);
  return lead === 0 ? null : lead > 0 ? attacker : defender;
}

/** A victory expires with the orbit or the original front, whichever closes first. */
export const orbitalControl = (war: Pick<War, 'orbits'>, region: string, opened: number) =>
  war.orbits?.find((entry) => entry.region === region && entry.front === opened)?.winner ?? null;
