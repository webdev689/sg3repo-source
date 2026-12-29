// What a mission is flown for: the front at its landing site, who may fight there and on which side, and what kind of
// mission that front has. The room that runs a mission says so, the page shows it, and both make its ground by it.
import { After, surveyOf } from './aftermath.ts';
import type { Foundry } from '../armory.ts';
import type { MissionKind } from '../rooms/rally.ts';
import { conditions, type RepairSurvey, scarsOf } from './battlefield.ts';
import { type FleetTask, orbitalControl, taskFor } from './fleet.ts';
import { supportFor } from './supply.ts';
import { planetOf } from './galaxy.ts';
import { control, type Front, isContest, relief, type War } from './war.ts';

/** Two factions at one front, as a squad of one of them has it. */
export interface Sides {
  readonly after?: number;
  readonly ours: Foundry;
  readonly theirs: Foundry;
  /** The squad's faction is the one that came for the region. */
  readonly attacks: boolean;
  /** This squad's snapshot of fortifications, damage, supplies and orbital support. */
  readonly scars?: number;
  /** Which damage this room can repair, frozen alongside the terrain mask. */
  readonly survey?: RepairSurvey;
  /** The active forward post that can support a flank landing on this front. */
  readonly supply?: string;
  readonly fleet?: FleetTask;
  readonly blockade?: Foundry;
  /** Which of them has the planet itself, whose garrison fights for it. */
  readonly garrison: 'ours' | 'theirs' | null;
}
/** What remains of the local line when a squad arrives to fight the Lattice. */
export interface FieldOrder {
  readonly after?: number;
  readonly region: 'held' | 'contested' | 'lost' | 'overrun' | 'axis';
  readonly ours: Foundry;
}
/** What becomes of an optional action, as the troops and their debrief both see it. */
export interface FieldAction {
  readonly kind: 'post' | 'rescue' | 'intel' | 'recover' | 'escort' | 'nest';
  readonly state: 'open' | 'moving' | 'held' | 'lost';
}
export interface Cause {
  readonly revision?: number;
  readonly interior?: number;
  /** The hour the front opened, which with its region says which it is. */
  readonly front: number;
  /** Nobody's but the Lattice's where null. */
  readonly sides: Sides | null;
  /** Frozen at launch, so late joiners make the same garrison and positions. */
  readonly field?: FieldOrder;
}

/** Why a squad cannot fly somewhere: there is no fighting there, or not of that kind; or it is between two factions
 *  that are not theirs, or that they are not all of one of. */
export type Barred = 'quiet' | 'sides';

/** The missions a front has, the first its own. Factions fight for command posts; the Lattice is met in the open, or
 *  held off at a city's walls where it comes for a region. */
export function kindsOf(front: Front): readonly [MissionKind, ...MissionKind[]] {
  if (isContest(front)) return ['conquest'];
  return front.attacker === 'Lattice' ? ['hold', 'open', 'expedition'] : ['open', 'hold', 'expedition'];
}

export const frontAt = (war: Pick<War, 'fronts'>, region: string): Front | undefined =>
  war.fronts.find((front) => front.region === region);

/** Axis forces take priority. Away from the Axis, a defending army can lose its line and the reclaiming
 *  force can earn it back. A defeat in the last 48 game hours leaves the survivors of the previous garrison. */
function fieldOrder(war: War, front: Front): FieldOrder {
  const { region, attacker, defender, bar } = front;
  const recent = war.news.find((event) => event.place === region && event.what === 'took');
  const lost = recent?.by === 'Lattice' && war.hour - recent.at <= 48;
  const former = lost && recent.from !== 'Lattice' ? recent.from : null;
  const ours = (defender !== 'Lattice' && defender) || former || relief(war, front);
  if (war.axis && war.axis.planet === planetOf(region)?.id) return { region: 'axis', ours };
  if (attacker === 'Lattice') return { region: bar < 0.35 ? 'held' : bar < 0.75 ? 'contested' : 'lost', ours };
  if (bar >= 0.75) return { region: 'held', ours };
  if (bar >= 0.35 || !defender) return { region: 'contested', ours };
  return { region: lost ? 'lost' : 'overrun', ours };
}

/** What commanders of `pledges` would fly a mission of `kind` at `region` for, or why they cannot. */
export function causeOf(
  war: War,
  region: string,
  kind: MissionKind,
  pledges: readonly (Foundry | null)[],
): Cause | Barred {
  const front = frontAt(war, region);
  if (!front || !kindsOf(front).includes(kind)) return 'quiet';
  const { flags, outbreak, target } = surveyOf(war, region);
  if (kind === 'expedition') {
    const interior = flags & (After.infested | After.engineers);
    return { front: front.opened, sides: null, ...(interior && { interior }) };
  }
  if (!isContest(front)) {
    const relevant = kind === 'hold' ? After.infested : After.intel;
    const revision = kind === 'hold' ? outbreak : target;
    const after = kind === 'hold' ? flags & ~After.crossing : flags;
    return {
      front: front.opened,
      sides: null,
      ...(after & relevant && revision && { revision }),
      field: { ...fieldOrder(war, front), ...(after && { after }) },
    };
  }
  const [ours] = pledges,
    { attacker, defender } = front as Front & { attacker: Foundry; defender: Foundry };
  if (!ours || (ours !== attacker && ours !== defender) || pledges.some((pledge) => pledge !== ours)) return 'sides';
  const attacks = ours === attacker,
    theirs = attacks ? defender : attacker,
    { holder } = control(war, planetOf(region)!.id);
  const garrison = holder === ours ? 'ours' : holder === theirs ? 'theirs' : null;
  const fleet = taskFor(war, region, front.opened, ours);
  const winner = orbitalControl(war, region, front.opened);
  const supply = supportFor(war, front, ours);
  const scars = scarsOf(war, front, ours, theirs);
  const { ruined, closed } = conditions(scars);
  const survey = (ruined || closed) && { hour: war.hour, cycle: war.battlefields?.[region]?.cycle ?? 0 };
  return {
    front: front.opened,
    sides: {
      ours,
      theirs,
      attacks,
      garrison,
      ...(flags & After.infested && { after: After.infested }),
      ...(scars && { scars }),
      ...(survey && { survey }),
      ...(supply && { supply }),
      ...(fleet && { fleet }),
      ...(winner === theirs && { blockade: theirs }),
    },
  };
}
