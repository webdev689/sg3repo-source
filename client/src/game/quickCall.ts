// A shortcut chooses one equipped payload. The mission validates the selection on its own tick
// before a separate tick may throw it. Neither the selector nor a pending request pauses the run.
import { orbitalReady, orbitalSlots } from '../mission/scene/quickOrbitals.ts';
import { pieceOf } from '../platform/ordnance.ts';
import type { MissionAct } from '../rules/input.ts';
import type { MissionState } from '../rules/mission.ts';

const selections = ['selectGatling', 'selectSupply', 'selectStrike', 'selectBoost'] as const;

export type Caller = 'key' | 'pad' | 'tab';

export class QuickCall {
  private caller: Caller | null = null;
  private used = false;
  private armed = 0;
  private pending: { slot: number; selection: 'armed' | 'send' | number } | null = null;

  get open() {
    return !!this.caller && !this.used;
  }

  /** Keep the chord reserved until its modifier is released, even after the tab folds away. */
  get active() {
    return !!this.caller || !!this.pending;
  }

  /** Keep the current hand pose while the mission validates a shortcut between ticks. */
  get pendingCast() {
    return this.pending !== null;
  }

  reset() {
    this.caller = this.pending = null;
    this.armed = 0;
    this.used = false;
  }

  begin(run: MissionState, caller: Caller) {
    if (this.active || !orbitalSlots(run).length) return false;
    this.caller = caller;
    this.used = false;
    this.armed = run.support?.selected ?? 0;
    return true;
  }

  release(caller: Caller, cancelled = false) {
    if (caller !== this.caller) return;
    if (cancelled) return this.reset();
    // A tap without a shortcut can still cast an already selected payload.
    if (this.armed && !this.used) this.pending = { slot: this.armed, selection: 'armed' };
    this.caller = null;
  }

  shortcut(run: MissionState, index: number) {
    this.choose(run, orbitalSlots(run)[index] ?? 0);
  }

  choose(run: MissionState, slot: number) {
    if (!this.open) return;
    this.armed = 0;
    if (!orbitalReady(run, slot) || run.support?.flight || !orbitalSlots(run).includes(slot)) return;
    this.pending = { slot, selection: 'send' };
    this.used = true;
    if (this.caller === 'tab') this.caller = null;
  }

  /** Called once per simulation tick, including multiple ticks in a single rendered frame. */
  take(run: MissionState): MissionAct | null {
    const call = this.pending;
    if (!call) return null;
    const { slot, selection } = call;
    const support = run.support;
    if (!support || !orbitalReady(run, slot) || support.flight || !orbitalSlots(run).includes(slot)) {
      this.pending = null;
      return null;
    }
    if (selection === 'send') {
      call.selection = run.t;
      if (run.brought) return { call: pieceOf(slot)!.id };
      return selections[slot - 1] ?? null;
    }
    if (selection !== 'armed' && run.t <= selection) return null;
    this.pending = null;
    return support.selected === slot && run.ordnance === 'ready' ? 'ordnance' : null;
  }
}
