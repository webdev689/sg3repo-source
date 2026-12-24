// Which kind of mission the run is on, for the compass, the field display and the wrist.
import type { HoldState, SortieState } from '../../rules/operation.ts';
import { holdHint, holdOrders, holdPins, holdStrips } from './holdHud.ts';
import { sortieHint, sortieOrders, sortiePins, sortieStrips } from './sortieHud.ts';

type On = Parameters<typeof sortiePins>[0] & { readonly hold?: HoldState | undefined };

/** The mission's own state, in the opening nothing. */
export const missionOf = (run: { hold?: HoldState | undefined; sortie?: SortieState | undefined }) =>
  run.hold ?? run.sortie;
/** `tracked` is the job the player picked on the wrist. */
export const missionPins = (run: On, tracked = -1) => (run.hold ? holdPins(run) : sortiePins(run, tracked));
export const missionStrips = (run: On) => (run.hold ? holdStrips(run.hold) : sortieStrips(run));
export const missionHint = (run: On, use: string) => (run.hold ? holdHint(run, use) : sortieHint(run, use));
export const missionTasks = (run: On, use: string, tracked = -1) =>
  run.hold ? holdOrders(run, use) : sortieOrders(run, use, tracked);
