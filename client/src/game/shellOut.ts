import type { MenuSaid, ScoreCommand } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';

/** What the shell asks of the page and the game around it. */
export interface ShellOut {
  menus(said: MenuSaid): void;
  /** Optional while a standalone mission is used without Sol Court. */
  land?(): void;
  score(command: ScoreCommand): void;
  /** Takes the pointer's lock, or lets it go. */
  lock(want: boolean): void;
  /** Plays the title film, or pauses it. */
  film(play: boolean): void;
  /** Sends the menus the recruit's portrait, as `profile` wears it at `t`. */
  portrait(profile: MissionFile, t: number): void;
  pauseActor(profile: MissionFile): void;
  /** Only online rooms have an account service. A successful online request returns null. */
  account: ((alias: string, password: string, returning: boolean) => Promise<string | null>) | null;
  /** After a sign-in: joins the room again, for the account's own file. */
  rejoin(): void;
  /** Readies the first-person arms in the skin `skin`, by its number in the crew's skins, or the bionic hand. */
  arms(skin: number | 'Bionic'): void;
}
