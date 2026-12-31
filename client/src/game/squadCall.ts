// The orders behind the Squad tab: held open by a key or a button, or by a press on the tab, and closed by the order
// given. A fallen player's choice of whom to go on as is made with the same keys.
import { mountOf } from '../mission/mount.ts';
import { toolUp } from '../mission/repairs.ts';
import { handsFull } from '../mission/squad.ts';
import { canRefill } from '../mission/scene/touch.ts';
import { commands, squadChoices, successors } from '../mission/scene/squadHud.ts';
import type { MissionAct } from '../rules/input.ts';
import type { FieldRun } from './menuState.ts';
import type { Caller } from './quickCall.ts';
import type { Shell } from './shell.ts';

/** A tap becomes a hold at the same point for the blade and squad controls. */
export const holdSeconds = 0.26;

function refillGun(shell: Shell) {
  const { run } = shell;
  if (!run?.brought || shell.route || shell.wrist.active || shell.quick.active || !shell.playable()) return null;
  return canRefill(run) && !handsFull(run) && !toolUp(run) && !mountOf(run) ? run.gun : null;
}

export class SquadCall {
  private caller: Caller | null = null;
  private used = false;
  private tap: { gun: FieldRun['gun']; start: number } | null = null;
  /** After disconnect, a held D-pad down is still the old press until the pad reports a release. */
  waitForRelease = false;

  get open() {
    return !!this.caller && !this.used;
  }

  /** The number keys are its own until the key that opened it is let go, even after an order. */
  get active() {
    return !!this.caller;
  }

  begin(caller: Caller, gun: FieldRun['gun'], start: number) {
    if (this.active) return;
    this.caller = caller;
    this.tap = gun ? { gun, start } : null;
  }

  /** An attempted shortcut, including a miss, rules out a refill. */
  cancelTap() {
    this.tap = null;
  }

  /** Only a short physical tap can refill. Letting go after reading the orders just closes them. */
  release(caller: Caller, shell?: Shell) {
    if (caller !== this.caller) return;
    const tap = this.tap;
    this.reset();
    if (!tap || !shell?.run || !commands(shell.run)) return;
    const { t } = shell.run;
    if (t >= tap.start && t < tap.start + holdSeconds && tap.gun === refillGun(shell)) shell.act('refill');
  }

  reset() {
    [this.caller, this.used, this.tap] = [null, false, null];
  }

  /** The order at a place in the list, as the rules hear it. */
  order(run: FieldRun, index: number): MissionAct | undefined {
    this.cancelTap();
    const order = squadChoices[index]?.act;
    if (order === 'evacuate' && !run.squad?.charges) return undefined;
    if (!this.open || !order || !commands(run)) return undefined;
    if (this.caller === 'tab') this.reset();
    else this.used = true;
    return order;
  }
}

/** FILL has its own touch button. Only the keyboard and pad share it with orders. */
export function refill(shell: Shell) {
  if (!refillGun(shell)) return;
  shell.orders.reset();
  shell.act('refill');
}

/** With no orders to give, T and D-pad down refill immediately. Otherwise wait for the chord. */
export function openOrders(shell: Shell, caller: Caller, shortcut = false) {
  const { run, orders } = shell;
  if (!run || shell.route || shell.wrist.active || shell.quick.active || !shell.playable()) return;
  if (!commands(run)) {
    if (caller !== 'tab' && !shortcut) refill(shell);
    return;
  }
  if (caller === 'tab' && orders.open) orders.reset();
  else orders.begin(caller, caller === 'tab' ? null : refillGun(shell), run.t);
}

/** What the choice at a place in the list on screen does: whom a fallen player goes on as, or an order. */
export function pick(shell: Shell, index: number) {
  const { run, orders } = shell;
  if (!run) return;
  const heir = successors(run.squad)[index],
    act = heir ? (heir.held ? undefined : { take: heir.slot }) : orders.order(run, index);
  if (act) shell.act(act);
}
