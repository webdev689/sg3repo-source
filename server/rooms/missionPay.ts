// What a mission leaves each commander who went on it with, once it is over: the Credits it pays and those they picked
// up, the contents of each recovered pack, and what became of everyone, for the accounts to
// keep (`server/accounts/earnings.ts`).

import type { ReturnedPack } from '../../shared/crew/recovery.ts';
import { fieldValue } from '../../shared/fieldCargo.ts';
import type { Extraction, Sortie } from '../../shared/crew/sortie.ts';
import { creditsFor } from '../../shared/missionPay.ts';
import { type Planned, siteAt } from '../../shared/rooms/rally.ts';

/** How a mission came out, as the rules tell it (`Run::result_json`): everyone's fate by their pad. */
export interface Result {
  readonly primary: boolean;
  readonly won: boolean;
  /** The inventory the rules held for each pad, including the deployed serials. */
  readonly cargo: readonly Omit<ReturnedPack, 'id' | 'equipped'>[];
  readonly team: readonly {
    readonly status: Extraction;
    readonly maxHp: number;
    readonly damage: number;
    readonly downs: number;
    readonly kills: number;
    readonly lastStand: boolean;
    readonly cause: string;
    /** The pads of those they raised or carried out. */
    readonly rescued: readonly number[];
  }[];
}
/** A soldier who went, by the seat of the commander whose crew has them under `id`, and the gun they went with under
 *  `held`. */
export interface Gone {
  readonly seat: number;
  readonly id: string;
  readonly held: string | null;
  readonly name: string;
  readonly call: string;
}
/** Who a commander was as they went down, and when they were there. */
export interface Went {
  /** Their callsign, and the seed of their intro where their file has one: whoever has their slot by now may be
   *  another, by the same callsign too. */
  readonly alias: string | null;
  readonly seed: number | null;
  /** When they went down, and when their page was last heard from there, in milliseconds since 1970. */
  readonly began: number;
  readonly until: number;
}
export interface Paid extends Went {
  readonly credits: number;
  readonly alloy: number;
  readonly shards: number;
  readonly sortie: Sortie;
}

const objectives = { open: 'Operation', hold: 'Defense', conquest: 'Conquest' } as const;

/** What the commander at `seat` has of a mission that `ended`, or that everyone left before it did. One who was not
 *  there for its end is paid nothing. Only the packs of soldiers who made it out are converted. */
export function payOf(
  { planned, team, result, ended }: { planned: Planned; team: readonly Gone[]; result: Result; ended: boolean },
  { seat, there, went }: { readonly seat: number; readonly there: boolean; readonly went: Went },
  { id, at }: { readonly id: string; readonly at: number },
): Paid {
  const { won } = result,
    primary = ended && result.primary,
    home = there && ended && won,
    cargo = team.flatMap(({ seat: owner, id, held: equipped }, pad) => {
      if (owner !== seat) return [];
      const { items, deployed } = result.cargo[pad]!;
      const extracted = home && result.team[pad]!.status !== 'left';
      return [{ id, deployed, items: extracted ? items : [], ...(equipped && { equipped }) }];
    }),
    { credits: found, alloy, shards } = fieldValue(cargo.flatMap((pack) => pack.items)),
    credits = (there ? creditsFor(planned.level, { primary, won }) : 0) + found,
    { world, site } = siteAt(planned.at);
  // Two crews may have people by the same id, as one name and faction draw the same recruits.
  const ids = team.map((one, pad) => (one.seat === seat ? one.id : `other-${pad}`));
  return {
    ...{ ...went, credits, alloy, shards },
    sortie: {
      ...{ id, at, place: `${site}, ${world}`, objective: objectives[planned.kind], primary, credits },
      cargo,
      team: result.team.map(({ rescued, ...fate }, pad) => {
        const { name, call, held, seat: whose } = team[pad]!;
        return {
          ...{ id: ids[pad]!, name, call, ...fate, site: '', rescued: rescued.map((other) => ids[other]!) },
          ...(whose === seat && held !== null && { gun: held }),
        };
      }),
    },
  };
}
