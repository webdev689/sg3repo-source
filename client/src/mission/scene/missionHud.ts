// Which kind of mission the run is on, for the compass, the field display and the wrist.
import { choiceBase, shiftListed, shiftHint, shiftOrders, shiftPins, shiftStrip } from './expeditionHud.ts';
import { fieldLock } from './lockHud.ts';
import type { FieldFront } from '../../rules/operation.ts';
import { lineHint, linePin, lineStrip } from './lineHud.ts';
import type { MissionKinds } from '../activeMission.ts';
import { conquestHint, conquestOrders, conquestPins, conquestStrips } from './conquestHud.ts';
import { postsWanted, type InFight } from './conquestTasks.ts';
import { holdHint, holdOrders, holdPins, holdStrips } from './holdHud.ts';
import { sortieHint, sortieOrders, sortiePins, sortieStrips } from './sortieHud.ts';
import { tasksLeft, tracks, type Place } from './sortieTasks.ts';

export { missionOf } from '../activeMission.ts';

type On = Parameters<typeof sortiePins>[0] &
  MissionKinds &
  Pick<Partial<InFight>, 'squad'> & { readonly front?: FieldFront<unknown> };

function live(run: On) {
  const mission = run.hold ?? run.sortie;
  return (
    mission && !mission.outcome && (mission.exit.phase === 'locked' || mission.exit.phase === 'ready') && run.front
  );
}

/** `tracked` is the job or the post the player picked on the wrist. */
export function missionPins(run: On, tracked = -1) {
  if (run.expedition) return shiftPins(run, tracked);
  const pins = run.hold ? holdPins(run) : run.conquest ? conquestPins(run, tracked) : sortiePins(run, tracked);
  const call = live(run) && linePin(run, (run.hold ?? run.sortie)?.exit);
  // Last shuttle already marks its survivor (or their pad) as a numbered job.
  const primaryEscort = run.sortie?.order === 6 && run.sortie.jobs[0]?.mark && !run.sortie.jobs[0].fallback;
  if (call && !(primaryEscort && call.letter === 'E')) pins.push(call);
  return pins;
}
export function missionStrips(run: On, tracked = -1) {
  if (run.expedition) {
    shiftStrip(run, tracked);
    if (!run.expedition.outcome) fieldLock();
    return;
  }
  if (run.hold) holdStrips(run);
  else if (run.conquest) conquestStrips(run, tracked);
  else sortieStrips(run, tracked);
  if (run.front && !fieldLock() && live(run)) lineStrip(run, (run.hold ?? run.sortie)?.exit);
}
export function missionHint(run: On, use: string) {
  if (run.expedition) return shiftHint(run, use);
  const core = run.hold ? holdHint(run, use) : run.conquest ? conquestHint(run, use) : sortieHint(run, use);
  const front = live(run);
  return core ?? (front ? lineHint(front, use) : undefined);
}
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
  if (run.expedition) {
    const base = choiceBase(run.expedition);
    return base === undefined ? undefined : tracked === base || tracked === base + 1;
  }
  if (!selectable(run)) return;
  return run.sortie ? tracks({ sortie: run.sortie }, tracked) : !!run.conquest?.posts[tracked];
}
/** The place among them of the first or the second the wrist lists. */
export function listed(
  run: { readonly p: Place; readonly front?: FieldFront<unknown> } & MissionKinds,
  tracked: number,
  second: boolean,
): number | undefined {
  if (run.expedition) return shiftListed(run.expedition, run.p, tracked, second);
  if (!selectable(run)) return;
  const { p, sortie, conquest } = run,
    n = Number(second);
  if (sortie) {
    const task = tasksLeft({ p, sortie, front: run.front }, tracked)[n];
    return task && task.id - 1;
  }
  return conquest && postsWanted({ p, conquest }, tracked)[n]?.index;
}
