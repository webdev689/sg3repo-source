// A source opens once, on the first authoritative tick of an interaction.
// Later corrections refresh only the cargo, keeping focus and the live pause menu.
import { samePack } from '../../../shared/fieldCargo.ts';
import { supplyTier } from '../platform/supplyGrades.ts';
import type { CargoView } from '../platform/messages.ts';
import { oreState, parcel } from '../mission/findSource.ts';
import { missionOf } from '../mission/activeMission.ts';
import type { FieldRun } from './menuState.ts';
import { brokenOff, TOLD } from './runClock.ts';
import type { Shell } from './shell.ts';

/** A run that has gone on for this long, seconds, is up to date: while its room says nothing, a page plays a second and
 *  a half of it by itself. */
const SETTLES = 2;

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

/** Keeps the pack's desk to the run. */
export class CargoDesk {
  /** The run it last went by. */
  private seen: FieldRun | null = null;
  /** The mission's time as the page was last catching up with it. */
  private late = -Infinity;

  /** `before` is the run of the tick before. A search that a page goes by as it catches up may have closed long ago, so
   *  none opens the desk until the run is up to date: one still open then is met, once. */
  follow(shell: Shell, before: FieldRun | null) {
    const { run, route } = shell;
    if (!run) return;
    // The last tick of the catching up takes what is left, which is often less than the others take.
    if (before && brokenOff(before.t, run.t, before.t === this.late ? TOLD : undefined))
      this.late = run.t < before.t ? -Infinity : run.t;
    if (!route && run.t <= this.late + SETTLES) return;
    followCargo(shell, this.seen);
    this.seen = run;
  }
}

function followCargo(shell: Shell, previous: FieldRun | null) {
  const run = shell.run;
  if (!run) return;
  const state = missionOf(run)?.cargo;
  if (!state?.source && shell.route !== 'paused') return;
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
  if (!shell.route && current.source && (!last?.source || last.opened !== current.opened)) {
    shell.togglePause();
  } else if (shell.route === 'paused' && !(samePack(current, last) && carried(run) === carried(previous!))) {
    shell.out.menus({ kind: 'cargoView', cargo: current });
  }
}
