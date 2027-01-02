import type { RecruitStore } from '../../../shared/crew/recruitSave.ts';
// The page's side of the game's thread: it starts the game, sends it what the page hears, and does what the game asks
// of the page. When the game stops, its thread goes with it, so nothing plays or listens behind the words that say why.
import { answer, Caller } from '../platform/call.ts';
import type { DesktopBridge } from '../platform/desktop.ts';
import type { Pad } from '../platform/input.ts';
import type { DiscordCame } from '../platform/accountMessages.ts';
import {
  type GameCalls,
  type MenuSaid,
  type ScoreCommand,
  type ToGame,
  type ToPage,
  unhandled,
  type View,
} from '../platform/messages.ts';
import type { PerfSaid } from '../platform/perf.ts';
import type { Line } from '../platform/words.ts';
import { savedOutfits, savedPledge } from './envoyPledge.ts';
import { InputQueue } from './input.ts';

/** The game's thread, as the page talks to it. */
export interface GameThread {
  postMessage(message: ToGame, transfer: Transferable[]): void;
  terminate(): void;
}

/** What the host works with on the page. */
export interface HostParts {
  readonly game: GameThread;
  /** The canvas, handed to the game as it starts. */
  readonly canvas: OffscreenCanvas;
  /** The 2D layer's canvas, taken from the stage as the game starts, by which time the menus have built it. */
  readonly overlay: () => OffscreenCanvas;
  /** The transparent effects above the mission HUD, below HTML menus. */
  readonly foreground: () => OffscreenCanvas;
  readonly notice: { show(line: Line): void; clear(line: Line): void };
  readonly sound: {
    run(commands: readonly ScoreCommand[]): void;
    hidden(hidden: boolean): void;
    close(): void;
  };
  readonly lock: { want(want: boolean): void };
  /** The mission's menus, and the stage around them. */
  readonly commanderKept?: (slot: number) => RecruitStore;
  readonly menus: { heard(said: MenuSaid): void };
  readonly stopChat?: () => void;
  readonly stopWatch?: () => void;
  /** The title film, which the game plays and pauses. */
  readonly film: { play(play: boolean): void };
  /** The performance readout, where the address asks for one. */
  readonly perf: { measured(perf: PerfSaid): void; faulted(): void } | null;
  /** The pad as read now, if it changed (`PadReader.read`). */
  readonly pad: () => Pad | null | undefined;
  readonly reload: () => void;
  /** Does `then` in a minute. */
  readonly inAMinute: (then: () => void) => void;
  /** Goes to Discord, which sends the player back to another visit of the page. */
  readonly leave: (to: string) => void;
  /** Whether the page may reload itself now, so a device lost at every start does not reload it for good. */
  readonly reloadAllowed: () => boolean;
  /** Whether the page may reload to take a new build, told its own, built on `protocol`, is not the room's: once a
   *  build, so a page a cache hands back unchanged does not reload for good. */
  readonly reloadAllowedFor: (protocol: number) => boolean;
  /** The page's address's query, which says where the game plays. */
  readonly search: string;
  /** Whether the opening's title start was given: the run begins its crossing at once. */
  readonly begun: boolean;
  /** What a Discord sign-in sent the page back with, or null for any other visit. */
  readonly came: DiscordCame | null;
  /** The desktop app's bridge, where the page runs in the app, told once the game has drawn. */
  readonly desktop: DesktopBridge | null;
}

export class PageHost {
  readonly input = new InputQueue();
  private readonly parts: HostParts;
  private readonly calls: Caller<GameCalls>;
  private state: 'waiting' | 'starting' | 'playing' | 'stopped' = 'waiting';
  private hidden = false;
  private chatting = false;
  private view: View | null = null;
  private toldFault = false;
  /** Whether the page reloads as it shows again: the device was lost while it was hidden. */
  private reloadOnShow = false;
  /** The line the room last had the player read, while it may still be shown. */
  private roomLine: Line | null = null;

  constructor(parts: HostParts) {
    this.parts = parts;
    this.calls = new Caller((asked, transfer) => this.post(asked, transfer));
  }

  /** The canvas's view, as it changes: the first starts the game, which needs it. */
  resized(view: View): void {
    const was = this.view;
    this.view = view;
    if (this.state === 'waiting') return this.start(view);
    const { width, height, ratio, safe } = view;
    if (
      was?.width !== width ||
      was.height !== height ||
      was.ratio !== ratio ||
      safe?.some((inset, side) => inset !== was.safe?.[side])
    )
      this.post({ kind: 'view', view });
  }

  /** The page was shown or hidden, which the sound and the game hear; a device lost while it was hidden reloads it as
   *  it shows. */
  shown(hidden: boolean): void {
    this.hidden = hidden;
    this.parts.sound.hidden(hidden);
    this.post({ kind: 'shown', hidden });
    if (!hidden && this.reloadOnShow) this.reloadIfAllowed();
  }

  /** Drop queued gameplay on entry and dialog gestures on exit. Preserve lock transitions because the
   *  game also tracks the pointer independently of the keys, fingers and sticks a blur releases. */
  chatFocus(active: boolean): void {
    if (this.state === 'stopped' || this.chatting === active) return;
    this.chatting = active;
    const locks = this.input.take().filter((event) => event.kind === 'lock');
    this.parts.game.postMessage({ kind: 'input', events: [{ kind: 'blur' }, ...locks], pad: null }, []);
  }

  /** Each page frame: the input heard since the last sent, and the pad read.
   *  Whether there will be another. */
  frame(): boolean {
    if (this.state === 'stopped') return false;
    this.sendInput(this.parts.pad());
    return true;
  }

  /** What the game's thread said. */
  heard(message: ToPage): void {
    if (this.state === 'stopped') return;
    switch (message.kind) {
      case 'ask':
        return answer(
          message.id,
          () => Promise.resolve(savedOutfits(message.ask, this.parts.commanderKept)),
          (reply) => this.post(reply),
        );
      case 'answer':
        this.calls.answered(message);
        return;
      case 'readPledge': {
        const { commander, slot, request } = message;
        this.post({ ...savedPledge(commander, this.parts.commanderKept, slot), slot, request });
        return;
      }
      case 'lock':
        this.parts.lock.want(message.want);
        return;
      case 'sound':
        this.parts.sound.run(message.commands);
        return;
      case 'perf':
        this.parts.perf?.measured(message.perf);
        return;
      case 'lost':
        this.lost(message.why);
        return;
      case 'fault':
        this.faulted(message.what);
        return;
      case 'say':
        if (message.line && message.ends) this.stop(message.line);
        else this.said(message.line);
        return;
      case 'menu':
      case 'mail':
      case 'readWatch':
      case 'courtRecords':
      case 'enlist':
      case 'union':
      case 'envoy':
      case 'briefing':
      case 'portrait':
      case 'cargoView':
      case 'returnClock':
      case 'pauseActor':
      case 'roster':
      case 'chatState':
      case 'chatAnswer':
      case 'inspection':
      case 'socialAnswer':
      case 'evidence':
      case 'crew':
      case 'amendNews':
      case 'news':
      case 'account':
      case 'accountRefused':
      case 'announce':
      case 'skip':
      case 'loading':
      case 'playing':
      case 'cursor':
        this.parts.menus.heard(message);
        return;
      case 'leave':
        this.parts.leave(message.to);
        return;
      case 'film':
        this.parts.film.play(message.play);
        return;
      // Passed to the app by the page's entry, which hears the thread from its start (`main.ts`).
      case 'desktop':
        return;
      case 'outdated':
        if (this.parts.reloadAllowedFor(message.protocol)) this.parts.reload();
        else {
          this.stop('updated');
          // The site may be handing out the last build for a while yet: this page asks again until it has the new one.
          this.parts.inAMinute(() => {
            if (this.hidden) this.reloadOnShow = true;
            else this.parts.reload();
          });
        }
        return;
      default:
        unhandled(message);
    }
  }

  /** Something failed that nothing caught, said by the game's thread or heard about it: before the game has started
   *  it is why the game could not (`line`); after, one part of it failed and the game goes on. */
  faulted(what: string, line: Line = 'notStarted'): void {
    console.error('The game failed:', what);
    this.parts.perf?.faulted();
    if (this.state === 'waiting' || this.state === 'starting') this.stop(line);
    else if (this.state === 'playing' && !this.toldFault) {
      this.toldFault = true;
      this.parts.notice.show('faulted');
    }
  }

  /** The room's line for the player, in place of its last; none takes its last away. A fault's line outranks it: the
   *  room's lines say what passes, and a part that failed stays failed. */
  private said(line: Line | null): void {
    if (this.roomLine) this.parts.notice.clear(this.roomLine);
    this.roomLine = line;
    if (line && !this.toldFault) this.parts.notice.show(line);
  }

  private start(view: View): void {
    this.state = 'starting';
    const { canvas, perf, search, begun, came } = this.parts;
    const overlay = this.parts.overlay();
    const foreground = this.parts.foreground();
    this.calls
      .call('start', { canvas, overlay, foreground, view, perf: perf !== null, search, begun, came }, [
        canvas,
        overlay,
        foreground,
      ])
      .then(
        (started) => {
          if (started.kind === 'refused') this.stop(started.why);
          else if (this.state === 'starting') {
            this.state = 'playing';
            // The app's watch over its graphics API asks the player, once the game has drawn, whether they see it.
            this.parts.desktop?.ask({ ask: 'drawn' });
          }
        },
        (error: unknown) => {
          console.error('The game did not start:', error);
          this.stop('notStarted');
        },
      );
  }

  /** The graphics device was lost: the game stops, and the page reloads to start it again, while the limit allows. */
  private lost(why: string): void {
    console.error('The graphics device was lost:', why);
    this.stop('lost');
    if (this.hidden) this.reloadOnShow = true;
    else this.reloadIfAllowed();
  }

  private reloadIfAllowed(): void {
    this.reloadOnShow = false;
    if (this.parts.reloadAllowed()) this.parts.reload();
  }

  /** The game stops, and says why: its thread ends and its sound is shut, and nothing more is sent to it or kept for
   *  it. */
  private stop(line: Line): void {
    if (this.state === 'stopped') return;
    this.state = 'stopped';
    this.parts.stopChat?.();
    this.parts.stopWatch?.();
    this.parts.game.terminate();
    this.parts.sound.close();
    this.parts.film.play(false);
    this.parts.lock.want(false);
    this.input.stop();
    this.calls.stop(new Error(`the game stopped: ${line}`));
    this.parts.notice.show(line);
  }

  /** Sends `message`, after the input heard before it, so the game hears everything in the order it happened. */
  post(message: ToGame, transfer: Transferable[] = []): void {
    if (this.state === 'stopped') return;
    this.sendInput();
    this.parts.game.postMessage(message, transfer);
  }

  /** Sends the input heard since the last sent, and the pad where it changed. */
  private sendInput(pad: Pad | null | undefined = undefined): void {
    const heard = this.input.take();
    const events = this.chatting ? heard.filter((event) => event.kind === 'lock') : heard;
    if (this.chatting) pad = undefined;
    if (events.length === 0 && pad === undefined) return;
    this.parts.game.postMessage({ kind: 'input', events, ...(pad !== undefined && { pad }) }, []);
  }
}

/** Hears what fails in the page's own code that nothing caught (an input's handler, a message the host cannot read)
 *  on `page`, its window, as a fault, as the game thread's are. The browser logs each with its stack as well. */
export function hearPageFaults(page: Pick<Window, 'addEventListener'>, host: Pick<PageHost, 'faulted'>): void {
  page.addEventListener('error', (event) => host.faulted(event.message));
  page.addEventListener('unhandledrejection', (event) => host.faulted(String(event.reason)));
}
