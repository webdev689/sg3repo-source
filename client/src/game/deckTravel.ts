// Both sides of the bridge's Sol Court control share the same hold, layout and availability.
import { onFrigate, shouldBoard } from './unionTravel.ts';
import type { FirstWatch } from './firstWatch.ts';
import type { Signal } from '../mission/arms/painter.ts';
import type { Profile } from '../mission/run.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { InputEvent } from '../platform/input.ts';
import { stageOf } from '../platform/introStage.ts';
import type { Choice } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
import { inside } from './courtDirectory.ts';
import type { Shell } from './shell.ts';
import type { TravelHold } from './travelHold.ts';
import { commandDeck, courtAccess } from './vesselAccess.ts';
import { deckControls, vesselHud } from './vesselHud.ts';

export class DeckTravel {
  private readonly platform: Platform;
  private rightStick = false;
  private readonly toggleView: () => void;
  private readonly deckHold: TravelHold;
  private readonly available: () => boolean;
  private readonly watch: FirstWatch | undefined;
  private readonly berth: () => string;
  private readonly enter: (shell: Shell) => void;
  /** The bridge goes down to the city as soon as the menu is closed. */
  called = false;
  /** The player turned back from a frigate that had yet to load. */
  turnedBack = false;

  constructor(
    platform: Platform,
    hold: TravelHold,
    toggleView: () => void,
    available: () => boolean,
    berth: () => string,
    enter: (shell: Shell) => void,
    watch?: FirstWatch,
  ) {
    this.watch = watch;
    this.platform = platform;
    this.deckHold = hold;
    this.toggleView = toggleView;
    this.available = available;
    this.berth = berth;
    this.enter = enter;
  }

  private onDeck(shell: Shell): boolean {
    const run = shell.run;
    return (
      this.available() &&
      !!run &&
      stageOf(run.step).screen === 'hub' &&
      !run.dead &&
      !shell.paused &&
      !shell.route &&
      !shell.wrist.active &&
      shell.playable()
    );
  }

  /** Other bridge controls must consume a pending hold, including a still-held pad button. */
  leaveDeckInput(): void {
    this.rightStick = !!this.platform.pad?.pressed[11];
    this.deckHold.reset(this.platform.pad);
  }

  private deckMode(shell: Shell) {
    return { touch: this.deckHold.layout(shell.touchMode), padMode: shell.padMode, canView: !!commandDeck(shell.run) };
  }

  /** Reserve the drawn cells before the glass can mistake a direct press for a table tap. */
  deckInput(
    shell: Shell,
    screen: Screen,
    elapsed: number,
    events: readonly InputEvent[],
    choices: readonly Choice[] = [],
    covered = false,
  ): readonly InputEvent[] {
    const { pad, view } = this.platform;
    if (covered || !this.onDeck(shell) || choices.length || !(view.width > 0 && view.height > 0 && view.ratio > 0)) {
      this.leaveDeckInput();
      return events;
    }
    this.turnedBack &&= !!onFrigate();
    if (!this.turnedBack && shouldBoard(shell)) {
      this.enter(shell);
      return [];
    }
    const mode = this.deckMode(shell);
    const { strip, hit } = deckControls(screen, mode, view);
    const land = courtAccess(shell.run!, this.berth());
    // The chart may own a whole press and release without running the ordinary controls.
    const held = !!pad?.pressed[11];
    let camera = !!pad?.standard && held && !this.rightStick && !shell.menuHeld;
    this.rightStick = held;
    this.deckHold.frame(elapsed, land, (x, y) => inside(hit, x, y));
    let interrupted = !!(pad?.pressed[9] || pad?.pressed[8] || pad?.pressed[0]);
    let touched = false;
    const rest = events.filter((event) => {
      if (land && this.deckHold.read(event, shell.locked, mode.touch)) {
        if (
          (event.kind === 'key' && event.down && !event.repeat) ||
          (event.kind === 'pointer' && event.phase === 'down')
        ) {
          [shell.touchMode, shell.padMode] = [event.kind === 'pointer' && event.type === 'touch', false];
        }
        return false;
      }
      if (event.kind === 'key') {
        const key = event.key.toLowerCase();
        if (mode.canView && key === 'v') {
          if (event.down && !event.repeat) {
            shell.touchMode = shell.padMode = false;
            camera = true;
          }
          return false;
        }
        if (event.down && !event.repeat && ['p', 'escape', 'e', 'm'].includes(key)) interrupted = true;
      }
      if (event.kind === 'blur') interrupted = true;
      if (event.kind === 'pointer' && event.phase === 'down' && (!shell.locked || event.type !== 'mouse')) {
        if (mode.canView && event.button === 0 && inside(strip.camera, event.x, event.y)) {
          shell.touchMode = event.type === 'touch';
          shell.padMode = false;
          camera = true;
          return false;
        }
        // Another thumb may start walking in this same frame. It still cancels a travel hold.
        if (event.type === 'touch') touched = true;
        else interrupted = true;
        if (event.button === 0 && inside(strip.pause, event.x, event.y)) {
          interrupted = true;
          shell.touchMode = event.type === 'touch';
          shell.padMode = false;
          shell.togglePause();
          return false;
        }
      }
      return true;
    });
    if (this.deckHold.finish(pad, interrupted || touched) || this.called) this.enter(shell);
    else if (mode.canView && camera && !interrupted) this.toggleView();
    return rest;
  }

  deckPrompt(
    ctx: OffscreenCanvasRenderingContext2D,
    screen: Screen,
    shell: Shell,
    signal: Signal,
    shipIcon?: OffscreenCanvas,
    aboard?: Profile,
    landing?: boolean,
    motion?: UiMotion,
  ): void {
    const run = shell.run;
    if (!run || !this.onDeck(shell)) return;
    const hold = courtAccess(run, this.berth())
      ? { key: this.deckHold.binding(shell.touchMode, shell.padMode), progress: this.deckHold.progress }
      : null;
    const station = this.watch?.station;
    vesselHud(
      ctx,
      screen,
      signal,
      { p: { ...run.p, ...shell.facing() }, profile: aboard ?? run.profile, age: run.age },
      this.deckMode(shell),
      hold,
      this.platform.view,
      shipIcon,
      commandDeck(run) && (landing ? 'pads' : station === undefined ? 'glass' : station),
      motion,
    );
  }
}
