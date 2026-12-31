// Completing a search reveals the source without taking the controls away.
// Only an explicit inventory or pause action opens the inspection desk.
import { type FieldCargo, quickCargo, samePack } from '../../../shared/fieldCargo.ts';
import { type CargoSlot, stackLimit } from '../../../shared/cargo.ts';
import { supplyTier } from '../platform/supplyGrades.ts';
import type { CargoView } from '../platform/messages.ts';
import { type LootStatus, openFind, oreState, parcel } from '../mission/findSource.ts';
import { missionOf } from '../mission/activeMission.ts';
import { handsFull } from '../mission/squad.ts';
import type { FieldRun } from './menuState.ts';
import { brokenOff, TOLD } from './runClock.ts';
import type { Shell } from './shell.ts';

/** Continue holding after the search to pack everything that fits. */
const PACK_SECONDS = 0.35;
const RECEIPT_SECONDS = 1.7;

export function issuedDevice({ utility, drone }: FieldRun) {
  const kind = utility?.item.kind;
  if (!utility || !kind || kind === 'repairTool' || kind === 'medkit') return {};
  const flying = drone?.kind === kind && drone.spent === undefined;
  return { device: { kind, grade: supplyTier(utility.item.grade), stock: utility.stock, flying } };
}

export function cargoView(run: FieldRun): CargoView | undefined {
  const mission = missionOf(run);
  const state = mission?.cargo;
  if (!state || !mission || run.dead || run.squad?.fall || mission.outcome || run.context !== 'deployment') return;
  const spot = state.index === undefined ? undefined : mission.finds[state.index];
  const label = spot
    ? oreState(spot) && !spot.container && (spot.item?.kind ?? spot.kind) === 'alloy'
      ? 'Alloy ore'
      : parcel(spot)
    : 'Field loot';
  return {
    ...state,
    label: spot?.storey === undefined ? label : label + ' · Floor ' + (spot.storey + 1),
    ...issuedDevice(run),
    ...{ frags: run.frags, medkit: run.profile.haul?.field.medkit ?? [] },
    ...(run.grenade && { grenade: run.grenade }),
  };
}
const carried = ({ frags, grenade, profile, utility, drone }: FieldRun) =>
  String([
    frags,
    grenade?.kind,
    grenade?.grade,
    profile.haul?.field.medkit,
    utility?.item.kind,
    utility?.stock,
    utility?.item.grade,
    drone && drone.spent === undefined,
  ]);

type Source = Pick<FieldCargo, 'pad' | 'opened'>;
const sameSource = (a: Source, b?: Source) => a.pad === b?.pad && a.opened === b.opened;

/** A new serial proves a pickup even if contact ended on the same tick. For
 * top-ups, only credit the net increase once across all matching rows. A
 * shared row disappearing from a source alone is not evidence of a pickup. */
function received(before: FieldCargo, after: FieldCargo) {
  const items: CargoSlot[] = [];
  for (const item of before.source!.items) {
    const left = after.source?.items.find((slot) => slot.id === item.id)?.count ?? 0;
    if (left >= item.count) continue;
    const total = (rows: readonly CargoSlot[]) =>
      rows.reduce((sum, slot) => {
        const matches =
          slot.id === item.id ||
          (stackLimit(item) > 1 &&
            slot.kind === item.kind &&
            slot.tier === item.tier &&
            !!slot.locked === !!item.locked);
        return matches ? sum + slot.count : sum;
      }, 0);
    const count = Math.min(item.count - left, total(after.pack.items) - total(before.pack.items) - total(items));
    if (count > 0) items.push({ ...item, count });
  }
  return items;
}

/** A single physical press can search and take, never move on to a second
 * source. Releasing after the search leaves the loot ready for inspection. */
export class CargoDesk {
  private hold: 'other' | 'spent' | (Source & { at?: number }) | undefined;
  private pending: { at: number; state: FieldCargo } | undefined;
  private packed: (Source & { at: number; items: readonly CargoSlot[] }) | undefined;
  private fit: { state: FieldCargo; blocked: boolean } | undefined;

  /** Consumes the hold once an open source is targeted, including the ticks
   * after it empties. Release and press again to act on a different offer. */
  take(shell: Shell, released: boolean): boolean {
    const run = shell.run;
    if (released || !shell.interaction.held || run?.context !== 'deployment' || shell.route || !shell.playable()) {
      this.hold = undefined;
      return released;
    }
    if (this.hold === 'spent') return true;
    const mission = missionOf(run);
    const taking = mission?.use?.does === 'take';
    // Keep sending a revive (or another room interaction) until it ends.
    // Continuing to hold that button must never pick up a cache underneath.
    const other = run.squad?.aid || handsFull(run) || run.hatch || run.front?.use || (mission?.use && !taking);
    if (this.hold === 'other') return taking && !other;
    if (!this.hold && (!taking || other)) {
      if (other) this.hold = 'other';
      return false;
    }
    const current = openFind(run);
    const cargo = mission?.cargo;
    if (
      !taking ||
      other ||
      !cargo ||
      (mission.exit.phase === 'closing' && run.p.inRing === false) ||
      (run.utility?.held && run.utility.item.kind !== 'repairTool') ||
      run.blade?.ready === false ||
      run.p.motion?.kind === 'climb' ||
      run.p.motion?.kind === 'mantle' ||
      shell.quick.active ||
      shell.orders.active ||
      shell.wrist.active ||
      shell.orbitalsOpen ||
      (this.hold && this.hold.pad !== cargo.pad) ||
      (this.hold?.at !== undefined && !sameSource(this.hold, current)) ||
      // Require a fresh search when stepping back onto an open grid.
      (this.hold && this.hold.at === undefined && sameSource(this.hold, current))
    ) {
      this.hold = 'spent';
      return true;
    }
    if (!current) {
      this.hold ??= { pad: cargo.pad, opened: cargo.opened };
      return false;
    }
    if (this.hold?.at === undefined) this.hold = { at: run.t, pad: current.pad, opened: current.opened };
    else if (run.t - this.hold.at >= PACK_SECONDS) {
      this.hold = 'spent';
      const command = quickCargo(current);
      if (command !== null) {
        this.pending = { at: run.t, state: current };
        shell.act({ cargo: command });
      }
    }
    return true;
  }

  follow(shell: Shell, before: FieldRun | null, behind: boolean): LootStatus | undefined {
    const run = shell.run;
    if (!run) return;
    if (shell.route === 'paused') followCargo(shell, before);
    if (
      behind ||
      (before && brokenOff(before.t, run.t, TOLD)) ||
      run.dead ||
      run.squad?.fall ||
      shell.route ||
      run.context !== 'deployment' ||
      !shell.playable()
    ) {
      this.hold =
        run.context === 'deployment' && shell.interaction.held && (this.hold || missionOf(run)?.use?.does === 'take')
          ? 'spent'
          : undefined;
      this.pending = this.packed = this.fit = undefined;
      return;
    }
    const cargo = missionOf(run)?.cargo;
    const prior = this.pending?.state;
    if (this.pending && run.t - this.pending.at > RECEIPT_SECONDS) this.pending = undefined;
    else if (prior && (!sameSource(prior, cargo) || cargo?.revision !== prior.revision)) {
      this.pending = undefined;
      if (cargo && sameSource(prior, cargo)) {
        const items = received(prior, cargo);
        if (items.length) this.packed = { at: run.t, pad: cargo.pad, opened: cargo.opened, items };
      }
    }
    if (this.packed && (run.t - this.packed.at > RECEIPT_SECONDS || !sameSource(this.packed, cargo)))
      this.packed = undefined;
    const current = openFind(run);
    // A search can finish with nothing left or another offer already nearer.
    // Don't let the same button begin searching a second source.
    if (
      !current &&
      cargo?.source &&
      shell.interaction.held &&
      before &&
      missionOf(before)?.cargo?.opened !== cargo.opened
    )
      this.hold = 'spent';
    if (!current) this.fit = undefined;
    else {
      if (!this.fit || !samePack(current, this.fit.state))
        this.fit = { state: current, blocked: quickCargo(current) === null };
      if (this.fit.blocked) return { blocked: true, ...(this.packed && { packed: this.packed.items }) };
      if (typeof this.hold === 'object' && this.hold.at !== undefined && sameSource(this.hold, current))
        return { progress: Math.min(1, (run.t - this.hold.at) / PACK_SECONDS) };
    }
    return this.packed ? { packed: this.packed.items } : undefined;
  }
}

function followCargo(shell: Shell, previous: FieldRun | null) {
  const run = shell.run;
  if (!run) return;
  const state = missionOf(run)?.cargo;
  const last = previous && missionOf(previous)?.cargo;
  const current = cargoView(run);
  if (!current) {
    // The room can end a search while its owner is in the menu. Retire the old pack immediately.
    if (previous && cargoView(previous) && shell.route === 'paused' && (run.dead || run.squad?.fall || !state)) {
      if (shell.paused && !missionOf(run)?.outcome) shell.act('pause');
      shell.closeMenu();
      shell.out.score({ kind: 'pause', paused: false });
    }
    return;
  }
  if (!(samePack(current, last) && carried(run) === carried(previous!))) {
    shell.out.menus({ kind: 'cargoView', cargo: current });
  }
}
