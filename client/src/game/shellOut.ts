import type { FirstWatch } from './firstWatch.ts';
import type { CommanderFiles } from '../net/commanders.ts';
import type { AccountAsk } from '../platform/accountMessages.ts';
import type { MenuSaid, ScoreCommand } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';

/** What the shell asks of the page and the game around it. */
export interface ShellOut {
  menus(said: MenuSaid): void;
  /** Optional while a standalone mission is used without Sol Court. */
  land?(): void;
  readonly watch?: Pick<FirstWatch, 'present' | 'change' | 'station'>;
  score(command: ScoreCommand): void;
  /** Takes the pointer's lock, or lets it go. */
  lock(want: boolean): void;
  /** Plays the title film, or pauses it. */
  film(play: boolean): void;
  /** Sends the menus the recruit's portrait, as `profile` wears it at `t`. */
  portrait(profile: MissionFile, t: number): void;
  /** Sends the pause menu or the commander screen the commander at full height, as `profile` dresses them. */
  pauseActor(profile: MissionFile): void;
  /** The player's commanders, by slot. */
  readonly commanders: CommanderFiles;
  /** Only online rooms have an account service. A successful online request returns null. */
  account: ((alias: string, password: string, returning: boolean) => Promise<string | null>) | null;
  /** Asks something of the player's account; none where the game is played alone. */
  askAccount?(ask: AccountAsk): void;
  /** Joins the room again, for the file of the account signed in to or the commander chosen. */
  rejoin(): void;
  /** Whether the room has answered for all the player asked of it. */
  settled(): boolean;
  /** Readies the first-person arms in the skin `skin`, by its number in the crew's skins, or the bionic hand. */
  arms(skin: number | 'Bionic'): void;
}
