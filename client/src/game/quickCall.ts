// A shortcut chooses one equipped payload. The mission validates the selection on its own tick
// before a separate tick may throw it. Neither the selector nor a pending request pauses the run.
import { advanceOrbitalWrist } from '../mission/arms/orbitalWrist.ts';
import { orbitalReady, orbitalSlots } from '../mission/scene/quickOrbitals.ts';
import { pieceOf } from '../platform/ordnance.ts';
import type { MissionAct } from '../rules/input.ts';
import type { MissionState } from '../rules/mission.ts';
import type { Shell } from './shell.ts';

const selections = ['selectGatling', 'selectSupply', 'selectStrike', 'selectBoost'] as const;

export type Caller = 'key' | 'pad' | 'tab';
/** What holds a beacon up to aim: a key, a mouse's or a pad's button, or a finger. */
export type Hold = string | number;

export class QuickCall {
  private caller: Caller | null = null;
  private used = false;
  private toggle = false;
  private armed = 0;
  private pending: { slot: number; selection: 'armed' | 'send' | number; hold?: Hold; drawn?: boolean } | null = null;
  /** The beacon held up to aim is to be put away. */
  private away = 0;

  get open() {
    return !!this.caller && !this.used;
  }

  /** Keep the chord reserved until its modifier is released, even after the tab folds away. */
  get active() {
    return !!this.caller || !!this.pending || !!this.away;
  }

  /** Keep the current hand pose while the mission validates a shortcut between ticks. */
  get pendingCast() {
    return this.pending !== null;
  }

  reset() {
    // Releasing the shortcut does not release its beacon until the room takes the next tick.
    // A lost focus between those ticks still has to put the selected piece away.
    if (this.pending?.drawn) this.away = this.pending.slot;
    this.caller = this.pending = null;
    this.armed = 0;
    this.used = this.toggle = false;
  }

  /** Clear trigger sources together before the first tick of a new list. */
  begin(shell: Shell, caller: Caller): void {
    if (!shell.run || shell.route || shell.wrist.active || !shell.playable()) return;
    if (shell.orders.active) return shell.orders.cancelTap();
    if (caller === 'tab' && this.open) return this.reset();
    if (caller === 'key' && this.active && shell.prefs.ordnanceMode !== 'hold') return this.reset();
    if (this.active || !orbitalSlots(shell.run).length) return;
    this.caller = caller;
    this.used = false;
    this.toggle = caller === 'key' && shell.prefs.ordnanceMode !== 'hold';
    // The intro can preset a throw. Never treat a previous field selection as a new throw on key-up.
    this.armed = this.toggle && shell.run.brought ? 0 : (shell.run.support?.selected ?? 0);
    shell.bladeInput.clear();
    shell.triggerTap = shell.held = false;
    shell.pressed.delete('j');
    for (const [id, touch] of shell.touches) if (touch.k === 'fire') shell.touches.delete(id);
    shell.waitForTrigger = true;
  }

  release(caller: Caller, cancelled = false) {
    if (caller !== this.caller && !(cancelled && caller === 'key' && this.toggle)) return;
    if (cancelled) return this.reset();
    if (this.toggle && !this.armed) return;
    // A tap without a shortcut can still cast an already selected payload.
    if (this.armed && !this.used) this.pending = { slot: this.armed, selection: 'armed' };
    this.caller = null;
  }

  shortcut(run: MissionState, index: number, hold: Hold) {
    this.choose(run, orbitalSlots(run)[index] ?? 0, hold);
  }

  /** On a mission, `hold` keeps the beacon up in the hand until `loose` lets it go. */
  choose(run: MissionState, slot: number, hold: Hold) {
    if (!this.open) return;
    this.armed = 0;
    if (!orbitalReady(run, slot) || run.support?.flight || !orbitalSlots(run).includes(slot)) return;
    this.pending = { slot, selection: 'send', ...(run.brought && { hold }) };
    this.used = true;
    if (this.caller === 'tab' || this.toggle) this.caller = null;
  }

  /** Lets the beacon go, if `hold` is what holds it up. */
  loose(hold: Hold) {
    if (this.pending?.hold === hold) delete this.pending.hold;
  }

  /** Puts the beacon away, if `hold` held it up and was taken from the player. */
  lose(hold: Hold) {
    if (this.pending?.hold === hold) this.reset();
  }

  /** Called once per simulation tick, including multiple ticks in a single rendered frame. */
  take(run: MissionState): MissionAct | null {
    // Mounting, going down or carrying a squadmate can take the list away without changing stage.
    if (run.ride || (this.open && !orbitalSlots(run).length)) this.reset();
    if (this.away) {
      const slot = this.away;
      this.away = 0;
      return run.support?.selected === slot ? 'cancelOrbital' : null;
    }
    const call = this.pending;
    if (!call) return null;
    const { slot, selection } = call;
    const support = run.support;
    if (!support || !orbitalReady(run, slot) || support.flight || !orbitalSlots(run).includes(slot)) {
      if (call.drawn) this.away = slot;
      this.pending = null;
      return null;
    }
    if (selection === 'send') {
      call.selection = run.t;
      if (run.brought) {
        call.drawn = true;
        return { call: pieceOf(slot)!.id };
      }
      return selections[slot - 1] ?? null;
    }
    if (call.hold !== undefined || (selection !== 'armed' && run.t <= selection)) return null;
    this.pending = null;
    return support.selected === slot && run.ordnance === 'ready' ? 'ordnance' : null;
  }
}

/** How far the wrist with the Orbital list is up, `seconds` on from `raised`. It is down at once where the play it is
 *  raised in ended, as the step `from` a frame ago did, and a cast chosen on it leaves the hand first. */
export function orbitalRaise(shell: Shell, from: string, raised: number, seconds: number): number {
  const { run } = shell;
  if (!run || run.step !== from || shell.wrist.active || shell.route || !shell.playable()) return 0;
  if (shell.quick.pendingCast && run.action !== 'throw') return raised;
  return advanceOrbitalWrist(raised, seconds, shell.orbitalsOpen, run, shell.prefs.steady);
}
