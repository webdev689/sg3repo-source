// Only the public details the sender has already shared with Social or the Company's room.
import type { MissionKind } from '../../../shared/rooms/rally.ts';
import type { Sigil } from '../../../shared/union/types.ts';

export interface SocialRequest {
  readonly action: 'company' | 'friend' | 'deploy' | 'volunteer';
  readonly name: string;
  /** Watch ID, absent for players even if the callsign matches. */
  readonly pilot?: string;
}

export type MissionNews =
  | { readonly kind: 'mission'; readonly phase: 'pads'; readonly by: string }
  | {
      readonly kind: 'mission';
      readonly phase: 'course' | 'planning' | 'locked' | 'ready' | 'departing' | 'relief' | 'rejoin' | 'away';
      readonly by: string;
      readonly pilot?: string;
      readonly site: string;
      readonly world: string;
      readonly mode: MissionKind;
      readonly level: number;
      readonly hint: string;
      /** The room's reading. Waiting for stragglers and the final countdown are separate phases. */
      readonly seconds: number | null;
    };

export type PlayerNews =
  | { readonly kind: 'social'; readonly requests: readonly SocialRequest[] }
  | {
      readonly kind: 'union';
      readonly tag: string;
      readonly house?: string;
      readonly by?: string;
      readonly pilot?: string;
      readonly sigil?: Sigil;
    }
  | MissionNews;

/** Refresh a pending or visible card without announcing it again. Null withdraws a slot or a single Union. */
export interface AmendNews {
  readonly kind: 'amendNews';
  readonly slot: PlayerNews['kind'];
  readonly player: PlayerNews | null;
  readonly tag?: string;
}
