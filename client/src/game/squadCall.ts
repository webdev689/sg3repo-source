// The orders behind the Squad tab: held open by a key or a button, or by a press on the tab, and closed by the order
// given. A fallen player's choice of whom to go on as is made with the same keys. The key and the button refill the
// ordnance weapon too: a tap refills, and a hold gives orders.
import { commands, successors } from '../mission/scene/squadHud.ts';
import { canRefill } from '../mission/scene/touch.ts';
import type { MissionAct } from '../rules/input.ts';
import type { FieldRun } from './menuState.ts';
import type { Caller } from './quickCall.ts';
import type { Shell } from './shell.ts';

const given = ['follow', 'holdPosition', 'regroup', 'revive'] as const;
/** A press this long is a hold and no tap, seconds of the run: a slow frame or a pause lengthens none. */
export const HOLD_S = 0.26;

export class SquadCall {
  private caller: Caller | null = null;
  private used = false;
  /** When it was opened, on the run's clock. */
  private since = 0;

  get open() {
    return !!this.caller && !this.used;
  }

  /** The number keys are its own until the key that opened it is let go, even after an order. */
  get active() {
    return !!this.caller;
  }

  begin(caller: Caller, t: number) {
    if (!this.active) [this.caller, this.used, this.since] = [caller, false, t];
  }

  /** What opened it is let go at `t`: whether that was a tap, which gave no order. */
  release(caller: Caller, t = Infinity): boolean {
    if (caller !== this.caller) return false;
    const tapped = this.open && t - this.since < HOLD_S;
    this.reset();
    return tapped;
  }

  reset() {
    [this.caller, this.used] = [null, false];
  }

  /** The order at a place in the list, as the rules hear it. */
  order(run: FieldRun, index: number): MissionAct | undefined {
    const order = given[index];
    if (!this.open || !order || !commands(run)) return undefined;
    if (this.caller === 'tab') this.reset();
    else this.used = true;
    return order;
  }
}

/** Opens the orders, or shuts them on a second press of their tab. */
export function openOrders(shell: Shell, caller: Caller) {
  const { run, orders } = shell;
  if (!run || shell.route || shell.wrist.active || shell.quick.active || !shell.playable() || !commands(run)) return;
  if (caller === 'tab' && orders.open) orders.reset();
  else orders.begin(caller, run.t);
}

/** The key or the button is let go: a tap of it refills from the pack. */
export function letGo(shell: Shell, caller: Caller) {
  const { run, orders } = shell;
  if (run && orders.release(caller, run.t) && canRefill(run)) shell.act('refill');
}

/** What the choice at a place in the list on screen does: whom a fallen player goes on as, or an order. */
export function pick(shell: Shell, index: number) {
  const { run, orders } = shell;
  if (!run) return;
  const heir = successors(run.squad)[index],
    act = heir ? (heir.held ? undefined : { take: heir.slot }) : orders.order(run, index);
  if (act) shell.act(act);
}
