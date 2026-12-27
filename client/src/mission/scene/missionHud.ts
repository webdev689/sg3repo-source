// Which kind of mission the run is on, for the compass, the field display and the wrist.
import { choices, shiftHint, shiftOrders, shiftPins, shiftStrip } from './expeditionHud.ts';
import type { ExpeditionState } from '../../rules/operation.ts';
import { missionOf as standardMission, type MissionKinds as StandardKinds } from '../activeMission.ts';
import { conquestHint, conquestOrders, conquestPins, conquestStrips } from './conquestHud.ts';
import { postsWanted, type InFight } from './conquestTasks.ts';
import { holdHint, holdOrders, holdPins, holdStrips } from './holdHud.ts';
import { sortieHint, sortieOrders, sortiePins, sortieStrips } from './sortieHud.ts';
import { tasksLeft, tracks, type Place } from './sortieTasks.ts';

type MissionKinds = StandardKinds & { readonly expedition?: ExpeditionState | undefined };
export const missionOf = (run: MissionKinds) => run.expedition ?? standardMission(run);

type On = Parameters<typeof sortiePins>[0] & MissionKinds & Pick<Partial<InFight>, 'squad'>;

/** `tracked` is the job or the post the player picked on the wrist. */
export const missionPins = (run: On, tracked = -1) =>
  run.expedition
    ? shiftPins(run, tracked)
    : run.hold
      ? holdPins(run)
      : run.conquest
        ? conquestPins(run, tracked)
        : sortiePins(run, tracked);
export const missionStrips = (run: On, tracked = -1) =>
  run.expedition
    ? shiftStrip(run, tracked)
    : run.hold
      ? holdStrips(run)
      : run.conquest
        ? conquestStrips(run, tracked)
        : sortieStrips(run, tracked);
export const missionHint = (run: On, use: string) =>
  run.expedition
    ? shiftHint(run, use)
    : run.hold
      ? holdHint(run, use)
      : run.conquest
        ? conquestHint(run, use)
        : sortieHint(run, use);
export const missionTasks = (run: On, use: string, tracked = -1) =>
  run.expedition
    ? shiftOrders(run, use, tracked)
    : run.hold
      ? holdOrders(run, use)
      : run.conquest
        ? conquestOrders(run, use, tracked)
        : sortieOrders(run, use, tracked);

/** When the wrist switches to extraction, its inputs must stop picking jobs or posts too. */
function selectable({ sortie, conquest }: MissionKinds) {
  const mission = sortie ?? conquest;
  return mission && !mission.outcome && mission.exit.phase === 'locked';
}

/** Whether the one tracked can still be, or nothing when the wrist lists no choices. */
export function tracking(run: MissionKinds, tracked: number) {
  if (run.expedition && choices(run.expedition)) return tracked === 1 || tracked === 0;
  if (!selectable(run)) return;
  return run.sortie ? tracks({ sortie: run.sortie }, tracked) : !!run.conquest?.posts[tracked];
}
/** The place among them of the first or the second the wrist lists. */
export function listed(
  run: { readonly p: Place } & MissionKinds,
  tracked: number,
  second: boolean,
): number | undefined {
  if (run.expedition && choices(run.expedition)) return Number((tracked === 1) !== second);
  if (!selectable(run)) return;
  const { p, sortie, conquest } = run,
    n = Number(second);
  if (sortie) {
    const task = tasksLeft({ p, sortie }, tracked)[n];
    return task && task.id - 1;
  }
  return conquest && postsWanted({ p, conquest }, tracked)[n]?.index;
}
