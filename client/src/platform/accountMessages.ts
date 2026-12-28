// What the page and the game say of the player's account and of its commanders: the commander screen, Settings and
// the sign-in with Discord.
import type { Look } from './messages.ts';

/** What the commander screen says where the commanders' files do not answer. */
export const COMMANDERS_DOWN = 'No answer. Try again.';
/** What it says where the browser did not give back what an earlier visit kept in it, so its slots may look empty. */
export const SAVES_UNREAD = 'Your saves did not load: reload the page to try again.';
/** What the callsign's form says of a solo campaign where the browser refuses to keep anything. */
export const SAVES_REFUSED = 'This browser cannot save: closing the page loses your campaign.';

/** A commander as the title's screen shows them, from their file. */
export interface CommanderSaid {
  readonly alias: string;
  readonly look: Look;
  /** The step their file resumes at. */
  readonly save: string;
  readonly cleared: boolean;
  /** What their missions have earned them, and the title they chose, 0 for none. */
  readonly level: number;
  readonly title: number;
  /** Their opening as a Starfarer, with the ship they named: none in a file from before it. */
  readonly intro?: {
    readonly seed: number;
    readonly vessel: string;
    readonly livery: number;
    readonly commander: boolean;
  };
}

/** What Discord sent the page back with: a one-time code to finish the sign-in by, or none. */
export type DiscordCame = { readonly code: string } | 'cancelled' | 'failed';

/** The player's account, as Settings shows it. */
export interface AccountSaid {
  /** Null for a guest, whom only this browser keeps, or Discord alone. */
  readonly username: string | null;
  readonly discord: boolean;
  readonly hasPassword: boolean;
  /** Whether a link, a new password or a deletion must show the password there is. */
  readonly asksPassword: boolean;
}

/** What the player asks of their account. `back` is the page Discord sends them back to, and a `link` keeps to this
 *  account, where a sign-in may take them to another. */
export type AccountAsk =
  | { readonly does: 'read' | 'signOut' | 'signOutEverywhere' }
  | { readonly does: 'discord'; readonly link: boolean; readonly back: string; readonly password: string }
  | { readonly does: 'password'; readonly password: string; readonly current: string }
  | { readonly does: 'delete'; readonly password: string };

/** The title's commander screen: the slots of one account, or of this device alone. */
export interface Commanders {
  readonly founder?: boolean;
  readonly purchases?: readonly (readonly number[])[];
  readonly kind: 'commanders';
  /** Online, the username of the account whose they are, null for a guest; alone, the slots are this device's. */
  readonly online: boolean;
  readonly username: string | null;
  /** Each slot's commander, null for an empty one; null while none are read. */
  readonly slots: readonly (CommanderSaid | null)[] | null;
  readonly chosen: number;
  /** What the screen waits on, taking no other choice but the way back. */
  readonly busy: 'reading' | 'entering' | 'deleting' | null;
  /** Why the last ask came to nothing, in words for the player. */
  readonly refused: string | null;
  /** What was just done to the account, in words for the player. */
  readonly note?: string | null;
  readonly pad: boolean;
  readonly touch: boolean;
}
