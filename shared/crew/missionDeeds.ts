// Resolve the same squad jobs and personal deeds for a room or a completed background flight.
// Callers own the launch snapshot, terminal result and eligibility for a receipt.
import { RELAY_POST, type Planned } from '../rooms/rally.ts';
import { After, type Evidence } from '../war/aftermath.ts';
import type { PilotPad, PilotResult } from './commandPayment.ts';
import type { Deeds, Job } from './titleTasks.ts';

type Order = Pick<Planned, 'at' | 'kind' | 'level' | 'cause'>;

export interface MissionResult extends PilotResult {
  /** A completed hunt in the actual sortie. An older or fallback sweep supplies no confirmation. */
  readonly targetKilled?: boolean;
  readonly engineers?: boolean;
  readonly machineLost?: boolean;
  readonly powered?: boolean;
  readonly recorder?: boolean;
  /** Conquest only. The squad's flag mask from the room's own simulation when the battle was decided. */
  readonly heldPosts?: number;
}

/** Every post of a Conquest, A through E, in its mask. */
const POSTS = 0b11111;
/** The posts held as a Conquest was decided. A legacy result without the mask provides no evidence either way. */
export const heldIn = ({ heldPosts: held }: MissionResult) =>
  held !== undefined && Number.isSafeInteger(held) && held >= 0 && held <= POSTS ? held : undefined;

/** What the commander at `seat` did on a mission that ended with them there, for their titles. */
export function deedsAt(
  planned: Order,
  team: readonly Pick<PilotPad, 'seat'>[],
  result: MissionResult,
  seat: number,
): Deeds {
  const { at: region, kind, level, cause } = planned;
  const { won } = result;
  const seen = evidenceOf(planned, result);
  const held = (won && heldIn(result)) || 0;
  const done: Record<Job, boolean> = {
    // A day's own hunt counts as one a recorder named: the war alone tells them apart.
    target: kind === 'open' && result.targetKilled === true,
    engineers: seen?.kind === 'open' && !!seen.engineers,
    recorder: seen?.kind === 'expedition' && !!seen.intel,
    power: won && seen?.kind === 'expedition' && !!seen.power,
    reclaimed: seen?.kind === 'hold' && !seen.lost,
    relay: !!cause?.sides?.fleet && !!(held & (1 << RELAY_POST)),
    posts: held === POSTS,
  };
  const own = result.team.filter((_one, pad) => team[pad]!.seat === seat);
  const all = (count: (one: (typeof own)[number]) => number) => own.reduce((sum, one) => sum + count(one), 0);
  return {
    ...{ kind, level, region, won, home: result.team.every(({ status }) => status !== 'left') },
    jobs: (Object.keys(done) as Job[]).filter((job) => done[job]),
    kills: all(({ kills }) => kills),
    rescues: all(({ rescued }) => rescued.length),
    stands: all(({ lastStand, status }) => Number(lastStand && status !== 'left')),
  };
}

// Evidence comes from the mission's final state. Only the live room can submit a report to the war.
export function evidenceOf({ cause, kind }: Order, result: MissionResult): Evidence | undefined {
  const { primary, won } = result;
  if (kind === 'hold' && !primary && !won && result.machineLost === true) return { kind, lost: true };
  if (!primary) return undefined;
  const flags = cause?.field?.after ?? 0;
  if (kind === 'hold' && flags & After.infested && cause?.revision)
    return { kind, lost: false, reclaimed: cause.revision };
  if (kind === 'open') {
    const target = result.targetKilled === true && flags & After.intel && cause?.revision;
    const engineers = won && result.engineers === true;
    if (engineers || target) return { kind, engineers, ...(target && { target }) };
  }
  if (kind === 'expedition') {
    const power = result.powered === true;
    const intel = won && result.recorder === true;
    if (power || intel) return { kind, power, intel };
  }
  return undefined;
}
