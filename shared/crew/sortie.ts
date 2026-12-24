// What a commander's mission did to the Starfarers who went, as its room tells their crew once it is over
// (`server/rooms/aftermath.ts`). The crew's debrief goes by it (`debrief.ts`).
import type { Limb } from './medical.ts';

/** How they got back: on their feet, carried aboard, or not at all. */
export type Extraction = 'standing' | 'carried' | 'left';

/** One of those who went, whoever's crew they are of. */
export interface Sent {
  readonly id: string;
  readonly call: string;
  readonly name: string;
  readonly status: Extraction;
  /** The health they went down with, all they lost there, healed since or not, and how often they were down. */
  readonly maxHp: number;
  readonly damage: number;
  readonly downs: number;
  readonly kills: number;
  /** The squadmates they raised or carried out. */
  readonly rescued: readonly string[];
  /** Whether they were the last one on their feet for a time. */
  readonly lastStand: boolean;
  /** What last hit them, where, and the limb where it was one. */
  readonly cause: string;
  readonly site: string;
  readonly limb?: Limb;
}

export interface Sortie {
  readonly id: string;
  /** When it ended, in milliseconds since 1970. */
  readonly at: number;
  readonly place: string;
  readonly objective: string;
  /** Whether the primary objective was done. */
  readonly primary: boolean;
  /** The Credits it paid this commander. */
  readonly credits: number;
  readonly team: readonly Sent[];
}
