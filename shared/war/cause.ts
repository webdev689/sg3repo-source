// What a mission is flown for: the front at its landing site, who may fight there and on which side, and what kind of
// mission that front has. The room that runs a mission says so, the page shows it, and both make its ground by it.
import type { Foundry } from '../armory.ts';
import type { MissionKind } from '../rooms/rally.ts';
import { type FleetTask, orbitalControl, taskFor } from './fleet.ts';
import { supportFor } from './supply.ts';
import { planetOf } from './galaxy.ts';
import { control, type Front, isContest, type War } from './war.ts';

/** Two factions at one front, as a squad of one of them has it. */
export interface Sides {
  readonly ours: Foundry;
  readonly theirs: Foundry;
  /** The squad's faction is the one that came for the region. */
  readonly attacks: boolean;
  /** The active forward post that can support a flank landing on this front. */
  readonly supply?: string;
  readonly fleet?: FleetTask;
  readonly blockade?: Foundry;
  /** Which of them has the planet itself, whose garrison fights for it. */
  readonly garrison: 'ours' | 'theirs' | null;
}
export interface Cause {
  /** The hour the front opened, which with its region says which it is. */
  readonly front: number;
  /** Nobody's but the Lattice's where null. */
  readonly sides: Sides | null;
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

/** What commanders of `pledges` would fly a mission of `kind` at `region` for, or why they cannot. */
export function causeOf(
  war: Pick<War, 'fronts' | 'held' | 'posts' | 'orbits'>,
  region: string,
  kind: MissionKind,
  pledges: readonly (Foundry | null)[],
): Cause | Barred {
  const front = frontAt(war, region);
  if (!front || !kindsOf(front).includes(kind)) return 'quiet';
  if (!isContest(front)) return { front: front.opened, sides: null };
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
  return {
    front: front.opened,
    sides: {
      ours,
      theirs,
      attacks,
      garrison,
      ...(supply && { supply }),
      ...(fleet && { fleet }),
      ...(winner === theirs && { blockade: theirs }),
    },
  };
}
