// The orders behind the Squad tab: held open by a key or a button, or by a press on the tab, and closed by the order
// given. A fallen player's choice of whom to go on as is made with the same keys.
import { commands, successors } from '../mission/scene/squadHud.ts';
import type { MissionAct } from '../rules/mission.ts';
import type { FieldRun } from './menuState.ts';
import type { Caller } from './quickCall.ts';
import type { Shell } from './shell.ts';

const given = ['follow', 'holdPosition', 'regroup', 'revive'] as const;

export class SquadCall {
  private caller: Caller | null = null;
  private used = false;

  get open() {
    return !!this.caller && !this.used;
  }

  /** The number keys are its own until the key that opened it is let go, even after an order. */
  get active() {
    return !!this.caller;
  }

  begin(caller: Caller) {
    if (!this.active) [this.caller, this.used] = [caller, false];
  }

  release(caller: Caller) {
    if (caller === this.caller) this.reset();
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
  else orders.begin(caller);
}

/** What the choice at a place in the list on screen does: whom a fallen player goes on as, or an order. */
export function pick(shell: Shell, index: number) {
  const { run, orders } = shell;
  if (!run) return;
  const heir = successors(run.squad)[index],
    act = heir ? (heir.held ? undefined : { take: heir.slot }) : orders.order(run, index);
  if (act) shell.act(act);
}
