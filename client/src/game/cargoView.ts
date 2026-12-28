// A source opens once, on the first authoritative tick of an interaction.
// Later corrections refresh only the cargo, keeping focus and the live pause menu.
import type { CargoView } from '../platform/messages.ts';
import { missionOf } from '../mission/activeMission.ts';
import type { FieldRun } from './menuState.ts';
import type { Shell } from './shell.ts';

export function cargoView(run: FieldRun): CargoView | undefined {
  const mission = missionOf(run);
  const state = mission?.cargo;
  if (!state || !mission || run.dead || run.squad?.fall || mission.outcome || run.context !== 'deployment') return;
  const spot = state.index === undefined ? undefined : mission.finds[state.index];
  const label = spot?.container ?? 'Field loot';
  return {
    ...state,
    ...(run.expedition && state.source && spot?.searched && run.paper && { paper: run.paper }),
    label: spot?.storey === undefined ? label : label + ' · Floor ' + (spot.storey + 1),
  };
}

export function followCargo(shell: Shell, previous: FieldRun | null) {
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
  } else if (
    shell.route === 'paused' &&
    (current.revision !== last?.revision ||
      current.opened !== last.opened ||
      current.pad !== last.pad ||
      current.index !== last.index)
  ) {
    shell.out.menus({ kind: 'cargoView', cargo: current });
  }
}
