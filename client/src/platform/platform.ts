import type { FoundryFilm } from './foundry.ts';
import type { InputEvent, Pad } from './input.ts';
import type { DiscordCame } from './accountMessages.ts';
import type { Choice, FilmSaid, MenuSaid, Prefs, ScoreCommand, View } from './messages.ts';
import type { ShipWindow } from './operations.ts';
import type { PerfSaid } from './perf.ts';
import type { WatchMember } from './deckRoster.ts';
import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import type { Line } from './words.ts';

/** The game's sound, which the page plays as it arrives. */
export interface Sound {
  /** Asks the mission's score for a cue, an effect, a pause or its volume, sent with the frame's sounds. */
  score(command: ScoreCommand): void;
  /** Sends the frame's sounds to the page: once a frame, as its drawing begins. */
  flush(): void;
}

/** What the game keeps between visits, by key. Values are anything the browser can copy between threads. A browser
 *  that keeps nothing (a private window, a full disk) leaves the game playing, its values held until it closes. */
export interface Store {
  /** What is kept under `key`, or undefined where nothing is. */
  read(key: string): Promise<unknown>;
  /** Keeps `value` under `key`; never refused. */
  keep(key: string, value: unknown): Promise<void>;
  /** Whether what an earlier visit kept could not be read: this visit plays without it, and leaves it as it is. */
  readonly unread?: boolean;
  /** Whether the browser refuses to keep anything: what this visit makes is gone once the page closes. */
  readonly keepsNothing?: boolean;
}

/**
 * Everything the game's thread has of the page, handed to the game itself: no global stands in for the page. The page
 * keeps what only a page may (keys, mouse, pad, sound, the pointer's lock); here is what the game needs of it.
 */
export interface Platform {
  /** The canvas's size as the page last laid it out. */
  readonly view: View;
  /** The pad as last read, or null with none connected. */
  readonly pad: Pad | null;
  /** What the player did since the last call, oldest first. */
  takeInput(): readonly InputEvent[];
  /** Asks the page to lock the pointer to the canvas, or to let it go; the lock's changes arrive as input. */
  lock(want: boolean): void;
  readonly sound: Sound;
  readonly store: Store;
  readonly foundryFilm?: FoundryFilm | null;
  /** The large screen's window on the ship, while the page shows it. */
  readonly shipWindow?: ShipWindow | null;
  /** Callsigns may repeat across slots. A null commander clears the previous ship's mark. */
  deckRoster(commander: string | null, slot: number, localCrew: boolean): readonly WatchMember[];
  localPledge(commander: string | null, slot: number): RecruitFaction | null;
  /** Restore a solo commander's purchased outfits from their own crew before the room starts. */
  localWardrobe(save: string, slot: number): Promise<string>;
  /** Whether the page's address asks for the performance readout, and how the readout is told. */
  readonly perfShown: boolean;
  showPerf(perf: PerfSaid): void;
  /** Reports what failed in a part of the game that goes on: each different failure once. */
  fault(error: unknown): void;
  /** Says the graphics device was lost, with the browser's reason: nothing is left to draw with. */
  deviceLost(why: string): void;
  /** The page's address's query, which says where the game plays. */
  readonly search: string;
  /** Shows the player a line about the room, or takes it away; one that `ends` the play here stops the game. */
  say(line: Line | null, ends?: boolean): void;
  /** Says the room speaks a protocol this build does not: the page reloads for the new build. */
  outdated(): void;
  /** The settings the page read from its browser, or a menu changed since; null until the page says. */
  readonly prefs: Prefs | null;
  /** What the player chose in the page's menus since the last call, oldest first. */
  takeChoices(): readonly Choice[];
  /** Tells the page's menus, and the stage around them, what to show. */
  menus(said: MenuSaid): void;
  /** Whether the title's start was given before the game started, at the opening's title. */
  readonly begun: boolean;
  /** What a Discord sign-in sent the page back with, or null for any other visit. */
  readonly came: DiscordCame | null;
  /** Sends the page to Discord: the game ends here, and starts again as the page comes back. */
  leave(to: string): void;
  /** `heard` hears the page hidden or shown, as it happens: a hidden page's frames stop, so it cannot wait for one. */
  onShown(heard: (hidden: boolean) => void): void;
  /** The title film as the page last said it, or null before it says. */
  readonly film: FilmSaid | null;
  /** Asks the page to play the title film, or to pause it. */
  playFilm(play: boolean): void;
}
