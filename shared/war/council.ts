// A faction's public ballot lives in the war. The account service checks the pledge and records who has voted.
// No commander identities or extra influence ever enter a Council.
import type { Foundry } from '../armory.ts';
import { hasGround, planetOf } from './galaxy.ts';
import {
  control,
  draws,
  FACTIONS,
  holderOf,
  holdings,
  type MapState,
  occupied,
  targetable,
  targets,
} from './territory.ts';
import type { War } from './war.ts';

export interface Proposal {
  readonly region: string;
  readonly defender: Foundry;
  /** What taking the region would do on the map when proposed. */
  readonly aim: 'control' | 'contest' | 'breach' | 'foothold';
  readonly votes: number;
}

export interface Verdict {
  readonly opened: number;
  readonly region: string | null;
  readonly votes: number;
  /** All ballots cast that day, even for a target subsequently lost. */
  readonly total: number;
  readonly status: 'queued' | 'launched' | 'lapsed' | 'abstained';
  /** While queued, the backed alternatives in resolution order, to check again at muster. */
  readonly ranked?: readonly Proposal[];
}

export interface Council {
  /** UTC hours, inclusive start and exclusive end. */
  readonly opened: number;
  readonly ends: number;
  /** Published order breaks ties. A vote changes only the count. */
  readonly choices: readonly Proposal[];
  readonly previous?: Verdict;
  /** One older order that was still waiting when a fresh ballot closed. A second turn can serve it. */
  readonly reserve?: Verdict;
}

export const COUNCIL_HOURS = 24;
export const ORDERS_LAST = 48;
/** Leave a struggling faction's last twelve ground regions to the ordinary war and its eight-region refuge. */
export const COUNCIL_REFUGE = 12;
const midnight = (hour: number) => Math.floor(hour / COUNCIL_HOURS) * COUNCIL_HOURS;
type Field = MapState & Partial<Pick<War, 'axis'>>;

/** Use the same transfer and majority rules as a win, including planets of even size. */
function aim(war: Field, faction: Foundry, region: string): Proposal['aim'] {
  const planet = planetOf(region)!.id;
  const before = control(war, planet);
  const after = control({ held: occupied(war, region, faction) }, planet);
  if (after.holder === faction && before.holder !== faction) return 'control';
  if (before.state === 'Dominated') return 'breach';
  if (before.holder && after.state === 'Contested') return 'contest';
  return 'foothold';
}

/** Apply the extra Council protections at publication, voting, close and the actual attack. */
function exposed(war: Field, region: string, sizes: ReturnType<typeof holdings>): boolean {
  const defender = holderOf(war, region);
  const atRisk = war.fronts.filter((front) => front.defender === defender).length;
  return planetOf(region)!.id !== war.axis?.planet && (sizes.get(defender) ?? 0) - atRisk > COUNCIL_REFUGE;
}

/** Today's map may have changed since publication. Never redirect a vote at another holder or a different objective. */
export function available(war: Field, faction: Foundry, option: Proposal): boolean {
  const { region, defender } = option;
  const sizes = holdings(war);
  return (
    hasGround(region) &&
    exposed(war, region, sizes) &&
    holderOf(war, region) === defender &&
    targetable(war, faction, region, sizes) &&
    aim(war, faction, region) === option.aim
  );
}

/** The account service supplies the faction. Returning the same war rejects a stale or unoffered choice. */
export function addVote(war: War, faction: Foundry, opened: number, region: string): War {
  const { councils } = war;
  const council = councils?.[faction];
  if (!councils || !council || council.opened !== opened || war.hour < opened || war.hour >= council.ends) return war;
  const option = council.choices.find((choice) => choice.region === region);
  if (!option || !available(war, faction, option)) return war;
  const choices = council.choices.map((choice) =>
    choice === option ? { ...choice, votes: choice.votes + 1 } : choice,
  );
  return { ...war, councils: { ...councils, [faction]: { ...council, choices } } };
}

function proposals(war: War, faction: Foundry, opened: number, last?: Council): Proposal[] {
  // Independent of the ordinary war's draws and vote arrival order. Rotate ties as well as targets.
  const draw = draws(opened + FACTIONS.indexOf(faction));
  const sizes = holdings(war);
  const pool = targets(war, faction, sizes)
    .filter((region) => exposed(war, region, sizes))
    .map((region) => {
      const defender = holderOf(war, region) as Foundry;
      const option: Proposal = { region, defender, aim: aim(war, faction, region), votes: 0 };
      // The war's usual preference for larger rivals, sampled without replacement.
      const weight = sizes.get(defender)! ** 2;
      return { option, planet: planetOf(region)!.id, priority: -Math.log(1 - draw()) / weight };
    });
  const slate: Proposal[] = [];
  const prior = last?.previous?.region;
  const rivals = new Set(war.fronts.filter((front) => front.attacker === faction).map((front) => front.defender));
  if (prior) rivals.add(holderOf(war, prior));
  // Prefer three distinct map consequences and worlds. Vary opponents and avoid yesterday's ground where possible.
  pool.sort((a, b) => a.priority - b.priority);
  while (pool.length && slate.length < 3) {
    let options = pool;
    const prefer = (rule: (candidate: (typeof pool)[number]) => boolean) => {
      const better = options.filter(rule);
      if (better.length) options = better;
    };
    prefer(({ option }) => !slate.some((other) => other.aim === option.aim));
    prefer(({ planet }) => !slate.some((other) => planetOf(other.region)!.id === planet));
    prefer(({ option }) => !slate.some((other) => other.defender === option.defender));
    prefer(({ option }) => option.aim !== 'foothold');
    prefer(({ option }) => !rivals.has(option.defender));
    prefer(({ option }) => !last?.choices.some((choice) => choice.region === option.region));
    const best = options[0]!;
    slate.push(best.option);
    pool.splice(pool.indexOf(best), 1);
  }
  const first = Math.floor(draw() * slate.length);
  return [...slate.slice(first), ...slate.slice(0, first)];
}

const expires = (opened: number) => opened + COUNCIL_HOURS + ORDERS_LAST;

/** Backed targets arrive in vote order, with ties already in publication order. */
function resolve(war: War, faction: Foundry, opened: number, total: number, backed: readonly Proposal[]): Verdict {
  const ranked = backed.filter((option) => available(war, faction, option));
  const first = ranked[0] ?? backed[0];
  if (!first) return { opened, total, votes: 0, region: null, status: 'abstained' };
  const result = { opened, total, region: first.region, votes: first.votes };
  return ranked.length && war.hour < expires(opened)
    ? { ...result, status: 'queued', ranked }
    : { ...result, status: 'lapsed' };
}

/** The new winner gets the first turn. Only one older order can remain, and only until its original expiry.
 *  A quiet ballot keeps it in the first place instead. Yesterday's reserve is now at least 48 hours old. */
function close(war: War, faction: Foundry, ballot: Council): Council {
  const { opened, ends, choices, previous: old } = ballot;
  const total = choices.reduce((sum, option) => sum + option.votes, 0);
  const pending =
    old?.status === 'queued' && old.ranked ? resolve(war, faction, old.opened, old.total, old.ranked) : undefined;
  if (!total && pending) return { opened, ends, choices, previous: pending };
  const backed = choices.filter((option) => option.votes > 0).sort((a, b) => b.votes - a.votes);
  const previous = resolve(war, faction, opened, total, backed);
  const closed = { opened, ends, choices, previous };
  return pending && pending.opened < opened && war.hour < expires(pending.opened)
    ? { ...closed, reserve: pending }
    : closed;
}

type Councils = Record<Foundry, Council>;

/** Close before muster so an attack at midnight can follow the new order. */
export function closeCouncils(war: War): War {
  const last = war.councils;
  if (!last || !FACTIONS.some((faction) => last[faction] && last[faction].ends <= war.hour)) return war;
  const councils = { ...last };
  for (const faction of FACTIONS) {
    const ballot = last[faction];
    if (ballot && ballot.ends <= war.hour) councils[faction] = close(war, faction, ballot);
  }
  return { ...war, councils };
}

/** Publish after muster, so a front opened that hour can never be on the sheet. Also upgrades a pre-Council save. */
export function openCouncils(war: War): War {
  const opened = midnight(war.hour);
  if (FACTIONS.every((faction) => war.councils?.[faction]?.opened === opened)) return war;
  const councils = {} as Councils;
  for (const faction of FACTIONS) {
    const last = war.councils?.[faction];
    if (last?.opened === opened) {
      councils[faction] = last;
      continue;
    }
    const choices = proposals(war, faction, opened, last);
    councils[faction] = {
      opened,
      ends: opened + COUNCIL_HOURS,
      choices,
      ...(last?.previous && { previous: last.previous }),
      ...(last?.reserve && { reserve: last.reserve }),
    };
  }
  return { ...war, councils };
}

/** Called only for a regular turn awarded by the war. Never add pressure to a defender at its quota. */
export function orderedAttack(war: War, faction: Foundry, allowed: readonly string[]): { war: War; region?: string } {
  const { councils } = war;
  const ballot = councils?.[faction];
  const field = ballot?.previous?.status === 'queued' ? 'previous' : 'reserve';
  const order = ballot?.[field];
  if (!councils || !ballot || order?.status !== 'queued') return { war };
  const chosen =
    war.hour < expires(order.opened)
      ? order.ranked?.find((option) => allowed.includes(option.region) && available(war, faction, option))
      : undefined;
  const verdict: Verdict = {
    opened: order.opened,
    total: order.total,
    region: chosen?.region ?? order.region,
    votes: chosen?.votes ?? order.votes,
    status: chosen ? 'launched' : 'lapsed',
  };
  const after = { ...war, councils: { ...councils, [faction]: { ...ballot, [field]: verdict } } };
  return chosen ? { war: after, region: chosen.region } : { war: after };
}
