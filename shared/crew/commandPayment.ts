// Account and visiting commanders settle from the same room result. Only a commander's own pad
// can name a serial in their crew. Alloy and Shards are counted once for the whole squad.
import { fieldValue } from '../fieldCargo.ts';
import { creditsFor } from '../missionPay.ts';
import { type Planned, siteAt } from '../rooms/rally.ts';
import type { Down } from './losses.ts';
import type { ReturnedPack } from './recovery.ts';
import type { Extraction, Sortie } from './sortie.ts';

export interface PilotPayment {
  readonly sortie: Sortie;
  readonly alloy: number;
  readonly shards: number;
}

/** A pad's owner and serials at departure, before any changes at the vessel. */
export interface PilotPad {
  readonly seat: number;
  readonly id: string;
  readonly held: string | null;
  readonly secondaryHeld?: string;
  readonly name: string;
  readonly call: string;
  readonly down?: readonly Down[];
}

export interface PilotResult {
  readonly primary: boolean;
  readonly won: boolean;
  /** Unique extracted units shared by the whole squad. */
  readonly alloy: number;
  readonly shards: number;
  readonly cargo: readonly Pick<ReturnedPack, 'deployed' | 'items'>[];
  readonly team: readonly {
    /** What a mission made of an AI commander's mind. Nobody's debrief says it. */
    readonly mind?: string;
    readonly sample?: number;
    readonly regrouped?: boolean;
    readonly status: Extraction;
    readonly maxHp: number;
    readonly damage: number;
    readonly downs: number;
    readonly kills: number;
    readonly shots?: number;
    readonly secondaryShots?: number;
    readonly lastStand: boolean;
    readonly cause: string;
    readonly rescued: readonly number[];
  }[];
}

export const objectives = {
  open: 'Operation',
  hold: 'Defense',
  conquest: 'Conquest',
  expedition: 'Expedition',
} as const;

/** A deserted fight, unissued starter or somebody else's pad cannot train a copy aboard. */
export function pilotPayment(
  {
    planned,
    team,
    result,
    ended,
  }: {
    planned: Pick<Planned, 'kind' | 'level' | 'at'>;
    team: readonly PilotPad[];
    result: PilotResult;
    ended: boolean;
  },
  { seat, there }: { readonly seat: number; readonly there: boolean },
  { id, at }: { readonly id: string; readonly at: number },
): PilotPayment {
  const { won } = result,
    primary = ended && result.primary,
    home = there && ended && won,
    cargo = team.flatMap(({ seat: owner, id, held: equipped, secondaryHeld: secondary, down }, pad) => {
      if (owner !== seat) return [];
      const { items, deployed } = result.cargo[pad]!;
      const extracted = home && result.team[pad]!.status !== 'left';
      return [
        {
          id,
          deployed,
          items: extracted ? items : [],
          ...(equipped && { equipped }),
          ...(secondary && { secondary }),
          ...(down && { down }),
        },
      ];
    }),
    { credits: found } = fieldValue(cargo.flatMap((pack) => pack.items)),
    credits = (there ? creditsFor(planned.level, { primary, won }) : 0) + found,
    { world, site } = siteAt(planned.at),
    { alloy, shards } = home ? result : { alloy: 0, shards: 0 };
  // Two crews may have people by the same id, as one name and faction draw the same recruits.
  const ids = team.map((one, pad) => (one.seat === seat ? one.id : `other-${pad}`));
  return {
    alloy,
    shards,
    sortie: {
      ...{ id, at, place: `${site}, ${world}`, objective: objectives[planned.kind], primary, credits },
      level: planned.level,
      cargo,
      team: result.team.map(
        ({ sample: _sample, regrouped: _regrouped, mind: _mind, rescued, shots, secondaryShots, ...fate }, pad) => {
          const { name, call, held, secondaryHeld, seat: whose } = team[pad]!;
          return {
            ...{ id: ids[pad]!, name, call, ...fate, site: '', rescued: rescued.map((other) => ids[other]!) },
            shots: there && ended && whose === seat && held !== null ? (shots ?? 0) : 0,
            ...(whose === seat && held !== null && { gun: held }),
            ...(whose === seat &&
              secondaryHeld && {
                secondary: secondaryHeld,
                secondaryShots: there && ended ? (secondaryShots ?? 0) : 0,
              }),
          };
        },
      ),
    },
  };
}
