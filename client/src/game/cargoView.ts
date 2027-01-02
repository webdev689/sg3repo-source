// Search completion opens the room's grids. Only an explicit grid action moves stock.
import { type FieldCargo, samePack } from '../../../shared/fieldCargo.ts';
import { supplyTier } from '../platform/supplyGrades.ts';
import type { CargoView } from '../platform/messages.ts';
import { openFind, oreState, parcel } from '../mission/findSource.ts';
import { missionOf } from '../mission/activeMission.ts';
import { handsFull } from '../mission/squad.ts';
import type { FieldRun } from './menuState.ts';
import { brokenOff, TOLD } from './runClock.ts';
import type { Shell } from './shell.ts';

// A disconnected page can predict 1.5 seconds of play while waiting for the room.
const SETTLES = 2;

/** A search replaces the HUD once. Repaint behind it only when the room advances or a paused order changes stock. */
export class LootScene {
  private time: number | undefined;
  private pack: FieldCargo | undefined;
  /** A Company plays on round a soldier at a search, so the mission stays heard under the grids. */
  readonly live: boolean;

  constructor(run: FieldRun) {
    this.live = (run.company?.names.length ?? 0) > 1;
  }

  changed(run: FieldRun) {
    const next = missionOf(run)?.cargo;
    const changed = this.time !== run.t || (next ? !samePack(next, this.pack) : !!this.pack);
    this.time = run.t;
    this.pack = next;
    return changed;
  }
}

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

function occupied(shell: Shell, run: FieldRun) {
  return (
    (missionOf(run)?.exit.phase === 'closing' && run.p.inRing === false) ||
    (run.utility?.held && run.utility.item.kind !== 'repairTool') ||
    run.blade?.ready === false ||
    run.p.motion?.kind === 'climb' ||
    run.p.motion?.kind === 'mantle' ||
    shell.quick.active ||
    shell.orders.active ||
    shell.wrist.active ||
    shell.orbitalsOpen
  );
}

function otherOffer(run: FieldRun) {
  const use = missionOf(run)?.use;
  return run.squad?.aid || handsFull(run) || run.hatch || run.front?.use || (use && use.does !== 'take');
}

export class CargoDesk {
  // A search belongs to one soldier. No press can carry from a rescue into a search or between caches.
  private hold: 'other' | 'spent' | number | undefined;
  private opened = 0;
  private last: number | undefined;
  private late = -Infinity;

  take(shell: Shell, released: boolean): boolean {
    const run = shell.run;
    if (released || !shell.interaction.held || run?.context !== 'deployment' || shell.route || !shell.playable()) {
      this.hold = undefined;
      return released;
    }
    if (this.hold === 'spent') return true;
    const mission = missionOf(run);
    const taking = mission?.use?.does === 'take';
    const other = otherOffer(run);
    if (this.hold === 'other') return taking && !other;
    if (this.hold === undefined && (!taking || other)) {
      if (other) this.hold = 'other';
      return false;
    }
    const pad = mission?.cargo?.pad;
    if (
      !taking ||
      other ||
      pad === undefined ||
      occupied(shell, run) ||
      (this.hold !== undefined && this.hold !== pad)
    ) {
      this.hold = 'spent';
      return true;
    }
    this.hold = pad;
    return false;
  }

  follow(shell: Shell, before: FieldRun | null, behind: boolean) {
    const { run, route } = shell;
    if (!run) return;
    if (route === 'paused') followCargo(shell, before);
    const last = this.last;
    this.last = run.context === 'deployment' ? run.t : undefined;
    // The room's word can set the clock back a tick or two. Only a run begun again goes back further.
    if (this.last === undefined || (last !== undefined && run.t < last - TOLD)) {
      this.hold = undefined;
      this.opened = 0;
      this.late = -Infinity;
      if (run.context !== 'deployment') return;
    }
    // Skip historical searches on reconnect. If one remains open after catch-up, show it once.
    if (behind || (last !== undefined && run.t > last && brokenOff(last, run.t, last === this.late ? TOLD : undefined)))
      this.late = run.t;
    if (!route && run.t <= this.late + SETTLES) {
      if (shell.interaction.held && missionOf(run)?.use?.does === 'take') this.hold = 'spent';
      return;
    }
    const cargo = missionOf(run)?.cargo;
    // The room increments opened on search and reopen. Changes to items, visibility or
    // the projected find index alone must never reopen a dismissed grid.
    if (!cargo || cargo.opened === this.opened) return;
    this.opened = cargo.opened;
    const held = this.hold;
    if (shell.interaction.held && held !== 'other') this.hold = 'spent';
    if (route || !shell.playable() || run.squad?.fall || !openFind(run)) return;
    if (held === 'other' || (typeof held === 'number' && held !== cargo.pad) || otherOffer(run) || occupied(shell, run))
      return;
    shell.togglePause();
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
