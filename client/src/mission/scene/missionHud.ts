// Which kind of mission the run is on, for the compass, the field display and the wrist.
import type { ConquestState, HoldState, SortieState } from '../../rules/operation.ts';
import { conquestHint, conquestOrders, conquestPins, conquestStrips } from './conquestHud.ts';
import { postsWanted, type InFight } from './conquestTasks.ts';
import { holdHint, holdOrders, holdPins, holdStrips } from './holdHud.ts';
import { sortieHint, sortieOrders, sortiePins, sortieStrips } from './sortieHud.ts';
import { tasksLeft, tracks, type Place } from './sortieTasks.ts';

interface Kinds {
  readonly hold?: HoldState | undefined;
  readonly sortie?: SortieState | undefined;
  readonly conquest?: ConquestState<unknown> | undefined;
}
type On = Parameters<typeof sortiePins>[0] & Kinds & Pick<Partial<InFight>, 'squad'>;

/** The mission's own state, in the opening nothing. */
export const missionOf = ({ hold, sortie, conquest }: Kinds) => hold ?? sortie ?? conquest;
/** `tracked` is the job or the post the player picked on the wrist. */
export const missionPins = (run: On, tracked = -1) =>
  run.hold ? holdPins(run) : run.conquest ? conquestPins(run, tracked) : sortiePins(run, tracked);
export const missionStrips = (run: On) =>
  run.hold ? holdStrips(run.hold) : run.conquest ? conquestStrips(run) : sortieStrips(run);
export const missionHint = (run: On, use: string) =>
  run.hold ? holdHint(run, use) : run.conquest ? conquestHint(run, use) : sortieHint(run, use);
export const missionTasks = (run: On, use: string, tracked = -1) =>
  run.hold ? holdOrders(run, use) : run.conquest ? conquestOrders(run, use, tracked) : sortieOrders(run, use, tracked);

/** Whether the one tracked can still be, on a mission whose jobs or posts the player picks from; nothing on others. */
export const tracking = ({ sortie, conquest }: Kinds, tracked: number) =>
  sortie ? tracks({ sortie }, tracked) : conquest ? !!conquest.posts[tracked] && !conquest.won : undefined;
/** The place among them of the first or the second the wrist lists. */
export function listed(run: { readonly p: Place } & Kinds, tracked: number, second: boolean): number | undefined {
  const { p, sortie, conquest } = run,
    n = Number(second);
  if (sortie) {
    const task = tasksLeft({ p, sortie }, tracked)[n];
    return task && task.id - 1;
  }
  return conquest && postsWanted({ p, conquest }, tracked)[n]?.index;
}
