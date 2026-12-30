import type { WatchMember, WatchRequest } from '../platform/deckRoster.ts';
import type { FoundryFilm } from '../platform/foundry.ts';
// The game's side of the page: what the page last said (the canvas's size, the input since the last frame, the pad)
// kept as it arrives, and every ask of the page sent to it. It is the Platform the game is handed, made as the thread
// starts, so nothing the page says before the game's code has loaded is lost.
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { withOutfits } from '../../../shared/crew/look.ts';
import { Caller } from '../platform/call.ts';
import type { MissionFile } from '../rules/mission.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { DiscordCame } from '../platform/accountMessages.ts';
import {
  type Choice,
  type FilmSaid,
  type MenuSaid,
  type PageCalls,
  type Prefs,
  type Start,
  type ToGame,
  type ToPage,
  unhandled,
  type View,
} from '../platform/messages.ts';
import type { ShipWindow } from '../platform/operations.ts';
import type { PerfSaid } from '../platform/perf.ts';
import type { Platform, Store } from '../platform/platform.ts';
import type { Line } from '../platform/words.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import { openStore } from './store.ts';
import { SoundOut } from './soundOut.ts';

/** Every message but a question, and but what is said to the thread before the game: what the page says of itself. */
export type PageSaid = Exclude<ToGame, { readonly kind: 'ask' | 'preload' }>;

const NONE: readonly InputEvent[] = [];

/** How many different faults reach the page; one that recurs (a part that fails each frame, a handler that fails at
 *  each message) reaches it the first time only. */
const MOST_FAULTS = 32;

/** An error as the console shows it, its stack included: Chromium's stack starts with its message, Firefox's not. */
export function described(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const named = `${error.name}: ${error.message}`;
  return error.stack?.includes(error.message) ? error.stack : `${named}\n${error.stack ?? ''}`;
}

export class PageLink implements Platform {
  view: View = { width: 1, height: 1, ratio: 1 };
  pad: Pad | null = null;
  perfShown = false;
  search = '';
  prefs: Prefs | null = null;
  begun = false;
  came: DiscordCame | null = null;
  film: FilmSaid | null = null;
  readonly sound: SoundOut;
  readonly store: Store;
  foundryFilm: FoundryFilm | null = null;
  shipWindow: ShipWindow | null = null;
  private pledgeRead: Extract<ToPage, { kind: 'readPledge' }> | null = null;
  private watch: WatchRequest | null = null;
  private members: readonly WatchMember[] = [];
  private pledgeRequests = 0;
  private pledge: RecruitFaction | null = null;
  private input: InputEvent[] = [];
  private choices: Choice[] = [];
  private readonly faults = new Set<string>();
  private shownHeard: ((hidden: boolean) => void) | null = null;
  private hidden = false;
  private readonly send: (message: ToPage) => void;
  private readonly calls: Caller<PageCalls>;

  constructor(send: (message: ToPage) => void, storage: IDBFactory | undefined) {
    this.send = send;
    this.calls = new Caller<PageCalls>(send);
    this.sound = new SoundOut((commands) => send({ kind: 'sound', commands }));
    this.store = openStore(storage);
  }

  /** The page as it stood when it started the game. */
  begin(start: Start): void {
    [this.view, this.perfShown, this.search] = [start.view, start.perf, start.search];
    [this.begun, this.came] = [start.begun, start.came];
  }

  heard(message: PageSaid): void {
    switch (message.kind) {
      case 'answer':
        return this.calls.answered(message);
      case 'view':
        this.view = message.view;
        return;
      case 'input':
        this.input.push(...message.events);
        if (message.pad !== undefined) this.pad = message.pad;
        return;
      case 'foundryFilm':
        this.foundryFilm = message.film;
        return;
      case 'shipWindow':
        // A new size alone is for the canvas the game has already.
        if (!message.window || 'canvas' in message.window) this.shipWindow = message.window;
        else if (this.shipWindow) this.shipWindow = { ...this.shipWindow, ...message.window };
        return;
      case 'crewWatch':
        if (this.watch?.commander && message.request === this.watch.request) this.members = message.members;
        return;
      case 'crewPledge': {
        const read = this.pledgeRead;
        if (
          read &&
          message.commander === read.commander &&
          message.slot === read.slot &&
          message.request === read.request
        )
          this.pledge = message.faction && factions.includes(message.faction) ? message.faction : null;
        return;
      }
      case 'prefs':
        this.prefs = message.prefs;
        return;
      case 'choice':
        this.choices.push(message.choice);
        return;
      case 'shown':
        this.hidden = message.hidden;
        this.shownHeard?.(message.hidden);
        return;
      case 'film': {
        // A new picture replaces the last, which is let go; a word with none keeps it.
        const frame = message.film.frame ?? this.film?.frame ?? null;
        if (message.film.frame && this.film?.frame && this.film.frame !== message.film.frame) this.film.frame.close();
        this.film = { ...message.film, frame };
        return;
      }
      default:
        unhandled(message);
    }
  }

  deckRoster(commander: string | null, slot: number, localCrew: boolean): readonly WatchMember[] {
    const read = this.watch;
    if (!commander && !read?.commander) return this.members;
    if (commander !== read?.commander || slot !== read.slot || localCrew !== read.localCrew) {
      this.members = [];
      this.watch = { kind: 'readWatch', commander, slot, localCrew, request: (read?.request ?? 0) + 1 };
      this.send(this.watch);
    }
    return this.members;
  }

  async localWardrobe(save: string, slot: number): Promise<string> {
    try {
      const { alias, pledge, intro, practice, drill } = JSON.parse(save) as MissionFile;
      if (!alias?.trim() || intro?.commander === false || practice || drill) return save;
      const faction = pledge ?? null;
      return withOutfits(save, await this.calls.call('outfits', { slot, alias, faction }));
    } catch {
      // Failure to read a crew must leave the campaign for the room to load as it is.
      return save;
    }
  }

  localPledge(commander: string | null, slot: number): RecruitFaction | null {
    if (!commander) {
      this.pledgeRead = null;
      this.pledge = null;
    } else if (commander !== this.pledgeRead?.commander || slot !== this.pledgeRead.slot) {
      // Returning to a slot starts a new read even when an earlier reply is still in flight.
      this.pledge = null;
      this.pledgeRead = { kind: 'readPledge', commander, slot, request: ++this.pledgeRequests };
      this.send(this.pledgeRead);
    }
    return this.pledge;
  }

  takeInput(): readonly InputEvent[] {
    if (this.input.length === 0) return NONE;
    const taken = this.input;
    this.input = [];
    return taken;
  }

  takeChoices(): readonly Choice[] {
    const taken = this.choices;
    this.choices = [];
    return taken;
  }

  menus(said: MenuSaid): void {
    this.send(said);
  }

  lock(want: boolean): void {
    this.send({ kind: 'lock', want });
  }

  leave(to: string): void {
    this.send({ kind: 'leave', to });
  }

  onShown(heard: (hidden: boolean) => void): void {
    this.shownHeard = heard;
    // The page said so once as it started, before the game listened.
    if (this.hidden) heard(true);
  }

  playFilm(play: boolean): void {
    this.send({ kind: 'film', play });
  }

  showPerf(perf: PerfSaid): void {
    this.send({ kind: 'perf', perf });
  }

  fault(error: unknown): void {
    const said = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    if (this.faults.has(said) || this.faults.size >= MOST_FAULTS) return;
    this.faults.add(said);
    this.send({ kind: 'fault', what: described(error) });
  }

  deviceLost(why: string): void {
    this.send({ kind: 'lost', why });
  }

  say(line: Line | null, ends = false): void {
    this.send({ kind: 'say', line, ends });
  }

  outdated(): void {
    this.send({ kind: 'outdated', protocol: PROTOCOL });
  }
}
