// What the page and the game's thread tell each other of a commander's crew: online the accounts keep it, and only the
// game's thread asks them.
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import type { CrewOwner } from '../../../shared/crew/crewOwner.ts';
import type { TitleRecord } from '../../../shared/crew/titleTasks.ts';

/** The commander in `slot`, alone on this device, serves a foundry: their crew is kept here. */
export interface Enlist {
  readonly kind: 'enlist';
  readonly slot: number;
  readonly owner: CrewOwner;
}

/** The commander's crew online, read again or asked to do `order`, numbered for its answer. */
export interface CrewAsk {
  readonly kind: 'crew';
  readonly ask: number;
  readonly order?: CrewOrder;
}

/** The crew of the commander in `slot` as the accounts keep it, its JSON: null for one who has none, left out where
 *  they did not say. `refused` says in words why the ask numbered `ask` was not done, null where it was. */
export interface CrewSaid {
  readonly kind: 'crew';
  readonly slot: number;
  readonly crew?: string | null;
  /** How far their titles are, where the accounts said. */
  readonly titles?: TitleRecord;
  /** When they said it, by their own clock, milliseconds since 1970. */
  readonly now?: number;
  readonly ask?: number;
  readonly refused: string | null;
}
