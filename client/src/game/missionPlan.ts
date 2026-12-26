// A mission as it is planned at the galaxy console, from there to the pads: what its ground is made of, and what the
// player locked in of it.
import type { Flight, Planned } from '../../../shared/rooms/rally.ts';
import type { FieldOrder, Sides } from '../../../shared/war/cause.ts';
import type { Surveyed } from '../mission/operations/missionAt.ts';
import type { BriefDrop } from '../platform/briefing.ts';
import type { ConsoleView } from './galaxyRoute.ts';

export type Site = NonNullable<ConsoleView['landing']>;
/** The army or armies whose troops must be visible when the squad lands. */
export type Forces = Sides | FieldOrder;
export const forcesOf = (made: Surveyed): Forces =>
  made.kind === 'conquest' ? made.plan.sides : made.kind === 'hold' ? made.ground.field : made.plan.field;

/** What a mission's ground is made of. */
export type Named = Omit<Planned, 'drop'>;

/** A mission the player locked in, theirs to choose: its ground as it was made for them, where they land on it, and
 *  who goes down, by id. */
export interface Locked {
  readonly site: Site;
  readonly named: Named;
  readonly made: Surveyed;
  readonly drop: BriefDrop;
  readonly flight: Flight;
  readonly squad: readonly string[];
}
/** What one who leads nobody set for the mission of whoever does: who they take, and where they would land. */
export interface Own {
  readonly named: Named;
  readonly squad: readonly string[];
  readonly mark: Planned['drop'];
}

export const same = (one: Named | undefined, other: Named) =>
  !!one &&
  (['at', 'kind', 'level', 'day', 'won'] as const).every((key) => one[key] === other[key]) &&
  // Which side they are on is part of the ground.
  JSON.stringify(one.cause?.sides) === JSON.stringify(other.cause?.sides) &&
  one.cause?.field?.region === other.cause?.field?.region &&
  one.cause?.field?.ours === other.cause?.field?.ours;
