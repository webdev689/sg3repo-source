// Which kind of mission the run is on, for the compass, the field display and the wrist.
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
  const pins = run.hold ? holdPins(run) : run.conquest ? conquestPins(run, tracked) : sortiePins(run, tracked);
  const call = live(run) && linePin(run, (run.hold ?? run.sortie)?.exit);
  if (call) pins.push(call);
  return pins;
}
export function missionStrips(run: On, tracked = -1) {
  if (run.hold) holdStrips(run);
  else if (run.conquest) conquestStrips(run, tracked);
  else sortieStrips(run, tracked);
  if (run.front && !fieldLock() && live(run)) lineStrip(run, (run.hold ?? run.sortie)?.exit);
}
export function missionHint(run: On, use: string) {
  const core = run.hold ? holdHint(run, use) : run.conquest ? conquestHint(run, use) : sortieHint(run, use);
  const front = live(run);
  return core ?? (front ? lineHint(front, use) : undefined);
}
export const missionTasks = (run: On, use: string, tracked = -1) =>
  run.hold ? holdOrders(run, use) : run.conquest ? conquestOrders(run, use, tracked) : sortieOrders(run, use, tracked);

/** When the wrist switches to extraction, its inputs must stop picking jobs or posts too. */
function selectable({ sortie, conquest }: MissionKinds) {
  const mission = sortie ?? conquest;
  return mission && !mission.outcome && mission.exit.phase === 'locked';
}

/** Whether the one tracked can still be, or nothing when the wrist lists no choices. */
export function tracking(run: MissionKinds, tracked: number) {
  if (!selectable(run)) return;
  return run.sortie ? tracks({ sortie: run.sortie }, tracked) : !!run.conquest?.posts[tracked];
}
/** The place among them of the first or the second the wrist lists. */
export function listed(
  run: { readonly p: Place } & MissionKinds,
  tracked: number,
  second: boolean,
): number | undefined {
  if (!selectable(run)) return;
  const { p, sortie, conquest } = run,
    n = Number(second);
  if (sortie) {
    const task = tasksLeft({ p, sortie }, tracked)[n];
    return task && task.id - 1;
  }
  return conquest && postsWanted({ p, conquest }, tracked)[n]?.index;
}
