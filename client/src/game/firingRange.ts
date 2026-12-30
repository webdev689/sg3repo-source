import { RANGE_DOOR } from '../mission/keel/rangeDoor.ts';
import { C, type Signal } from '../mission/arms/painter.ts';
import type { Screen } from '../mission/scene/screen.ts';
import { fieldMotion } from '../mission/hudMotion.ts';
import type { G } from '../mission/render/g.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
import type { Choice } from '../platform/messages.ts';
import type { WatchMember } from '../platform/deckRoster.ts';
import type { Mission } from '../rules/mission.ts';
import { loadActorIndex } from '../mission/crew/actorBank.ts';
import { commandDeck } from './vesselAccess.ts';
import { WallStation } from './wallStation.ts';
import type { Shell } from './shell.ts';
import { RangeControls } from './rangeControls.ts';
import { RangeSession } from './rangeSession.ts';
import { RangeView } from './rangeView.ts';

type Page = Pick<Platform, 'view' | 'pad' | 'sound' | 'store'>;
interface Berth {
  readonly fit: readonly WatchMember[];
  slot(): number;
  visited(): void;
  vessel?(): string | null;
}

// A crew member keeps the same booking if the player steps out and re-enters. An empty bay is intentional.
export function booking(fit: readonly WatchMember[], age: number) {
  if (!fit.length) return;
  const offset = age + (fit[0]!.seed % 90);
  if (offset % 90 >= 48) return;
  return fit[Math.floor(offset / 90) % fit.length];
}

export class FiringRange extends WallStation {
  private readonly page: Page;
  private readonly berth: Berth;
  private readonly spawn: () => Mission;
  private readonly ink: Signal;
  private readonly rangeView = new RangeView();
  private roster: readonly WatchMember[] = [];
  private controls = new RangeControls();
  private session: RangeSession | undefined;
  private booked: WatchMember | undefined;
  private identity = '';
  private shown = true;

  constructor(page: Page, signal: Signal, spawn: () => Mission, berth: Berth) {
    super(page, signal, RANGE_DOOR, { ready: () => !this.active, open: (shell) => this.enter(shell) });
    this.page = page;
    this.berth = berth;
    this.spawn = spawn;
    this.ink = signal;
  }
  get active() {
    return !!this.session;
  }
  private owner(shell: Shell) {
    const file = commandDeck(shell.run)?.profile;
    return file ? JSON.stringify([this.berth.slot(), file.alias, file.intro?.seed, this.berth.vessel?.()]) : '';
  }
  private enter(shell: Shell) {
    const { profile, age } = shell.run!;
    this.identity = this.owner(shell);
    this.controls = new RangeControls();
    this.controls.mode = shell.touchMode ? 'touch' : shell.padMode ? 'pad' : 'keys';
    this.controls.clear(this.page.pad);
    shell.resetInput();
    this.roster = this.berth.fit;
    this.booked = booking(this.roster, age);
    this.session = new RangeSession(
      this.spawn,
      this.page,
      this.berth.slot(),
      profile,
      this.roster,
      this.booked,
      Math.floor(age),
    );
    this.berth.visited();
    this.page.sound.score({ kind: 'fx', voice: 'gate', pan: 0, gain: 0.5 });
    fieldMotion.clear();
    if (this.booked) void loadActorIndex().catch(() => undefined);
  }
  leave(shell: Shell) {
    if (!this.session) return;
    this.session = undefined;
    this.roster = [];
    this.booked = undefined;
    fieldMotion.clear();
    shell.resetInput();
    shell.bindings = this.page.pad?.pressed ?? [];
    shell.waitForTrigger = !!shell.bindings[7];
  }
  hidden(shell: Shell, hidden: boolean) {
    this.shown = !hidden;
    this.controls.clear(this.page.pad);
    if (hidden && this.active && shell.playable() && !shell.route) shell.togglePause();
  }
  // The frame that left the range still belongs to it. No tap can open Crew or walk the vessel.
  holds(shell: Shell, screen: Screen, dt: number, events: readonly InputEvent[], choices: readonly Choice[]) {
    if (!this.session) return false;
    if (this.owner(shell) !== this.identity) {
      this.leave(shell);
      shell.hearLock(events);
      return true;
    }
    const { pad, view } = this.page;
    shell.bindings = pad?.pressed ?? [];
    const wasLocked = shell.locked;
    shell.hearLock(events);
    if (!this.shown || shell.route || shell.paused || choices.length) {
      this.controls.clear(pad);
      for (const choice of choices) shell.choose(choice);
      if ((shell.route && shell.route !== 'paused') || this.owner(shell) !== this.identity) this.leave(shell);
      return true;
    }
    const roster = this.berth.fit;
    if (roster !== this.roster) {
      this.booked = this.roster.length
        ? roster.find((person) => person.id === this.booked?.id)
        : booking(roster, shell.run!.age);
      this.roster = roster;
      if (this.booked && !this.session.partner) void loadActorIndex().catch(() => undefined);
      this.session.muster(roster, this.booked);
    }
    const action = this.controls.read(this.session, screen, view, dt, events, pad, shell.prefs, wasLocked, () =>
      shell.takeLock(),
    );
    shell.touchMode = this.controls.mode === 'touch';
    shell.padMode = this.controls.mode === 'pad';
    if (action === 'pause') {
      this.controls.clear(pad);
      shell.togglePause();
    } else if (action === 'leave') {
      this.leave(shell);
      this.page.sound.score({ kind: 'fx', voice: 'gate', pan: 0, gain: 0.45, rate: 0.9 });
      shell.handBack();
    }
    return true;
  }
  draw(world: G, ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, coat?: number) {
    if (!this.session || this.owner(shell) !== this.identity) return false;
    this.rangeView.draw(world, ctx, screen, shell.prefs, this.session, this.controls, this.ink, coat);
    return true;
  }
  deckPrompt(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, shell: Shell, motion?: UiMotion) {
    this.invite(
      ctx,
      screen,
      shell,
      {
        label: 'FIRING RANGE',
        detail: 'PRACTICE',
        action: 'ENTER',
        symbol: ({ arc, box }) => {
          for (const radius of [5, 9]) arc(12, 12, radius, 0, Math.PI * 2, C.teal);
          box(10, 10, 5, 5, C.gold);
        },
      },
      motion,
    );
  }
}
