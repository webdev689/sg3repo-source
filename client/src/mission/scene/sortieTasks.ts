// Which of an open mission's jobs are left, and in what order the compass and the wrist show them. A job keeps its
// number from the landing map to the end.
import { field } from './frame.ts';
import { near } from './lineHud.ts';
import { lift } from '../operations/shiftStrata.ts';
import type { FieldFront, SortieJob, SortieState } from '../../rules/operation.ts';

export type Place = { readonly x: number; readonly z: number };
export type On = {
  readonly p: Place & { readonly motion?: { readonly height: number } };
  readonly sortie: SortieState;
  readonly front?: FieldFront<unknown> | undefined;
};
export interface Task {
  readonly job: SortieJob;
  readonly id: number;
  readonly at: Place;
}

/** The rest of the squad, as a job asks after them. */
export interface Crewed {
  readonly squad?:
    | {
        readonly fall: unknown;
        readonly mates: readonly { readonly p: Place; readonly fall: unknown; readonly out?: boolean }[];
      }
    | null
    | undefined;
}
type Carry = Extract<SortieJob, { task: 'carry' }>;
/** Whether anyone has the cell in their hands. */
export const lifted = ({ held, by }: Carry) => held || by !== undefined;
/** Whether one of the squad on their feet is by a machine, which runs only then. */
export const tended = (run: { readonly p: Place } & Crewed, machine: Extract<SortieJob, { task: 'machine' }>) =>
  [
    ...(run.squad?.fall ? [] : [run.p]),
    ...(run.squad?.mates ?? []).filter(({ fall, out }) => !fall && !out).map(({ p }) => p),
  ].some(({ x, z }) => Math.hypot(x - machine.x, z - machine.z) < machine.beside);

const far = ({ p }: On, { x, z }: Place) => Math.hypot(x - p.x, z - p.z);

/** Where a job wants the player now: the cell, where it goes, or the nearest nest that stands. */
function placeOf(run: On, job: SortieJob): Place {
  if (job.mark) {
    if (run.sortie.order === 6 && job.task === 'station') {
      const escort = run.front?.sites.find((site) => site.kind === 'escort' && site.state === 'moving');
      // A teammate can lead the survivor. Only call the squad back when nobody is close enough.
      if (escort && (escort.escorted ?? far(run, escort) < near.leads)) return run.sortie.exit;
    }
    if (job.task !== 'nest') return job.mark;
    // The roof is directly above the nest. Follow the open approach until the soldier reaches the ramp.
    const bunker = field?.bunker;
    // The state's places are told to nine figures after the point, so the plan's own is the same only to within that.
    const down = bunker && Math.hypot(bunker.entry.x - job.mark.x, bunker.entry.z - job.mark.z) < 1e-6;
    if (down && bunker.camp === job.camp) {
      const { x, z, motion } = run.p;
      const over = z <= bunker.rises[1]! && (motion?.height ?? bunker.floor) >= bunker.floor + lift;
      if (over || Math.abs(x - bunker.x) >= 8 || z < bunker.z - 12 || z > bunker.entry.z + 2) return job.mark;
    } else if (far(run, job.mark) > 9 && far(run, job) > 24) return job.mark;
  }
  if (job.task === 'carry') return lifted(job) ? job.to : job.cell;
  if (job.task !== 'nest') return job;
  const left = run.sortie.camps[job.camp]!.nests.filter((nest) => nest.left > 0);
  return left.reduce<Place>((a, b) => (a !== job && far(run, a) <= far(run, b) ? a : b), job);
}

/** The jobs still to do. The one tracked, by its place in the mission's, comes first and the others follow by number,
 *  so that every one can be come to. With none tracked, the one in hand comes first and then the nearest. */
export function tasksLeft(run: On, tracked = -1): Task[] {
  const { jobs } = run.sortie,
    left = jobs
      .map((job, id) => ({ job, id: id + 1, at: placeOf(run, job) }))
      .filter(({ job }) => job.state !== 'done' && !job.locked);
  if (tracks(run, tracked)) {
    const turn = ({ id }: Task) => (id - 1 - tracked + jobs.length) % jobs.length;
    return left.sort((a, b) => turn(a) - turn(b));
  }
  const busy = ({ job }: Task) => Number(job.state === 'running' || (job.task === 'carry' && job.held));
  return left.sort((a, b) => busy(b) - busy(a) || far(run, a.at) - far(run, b.at));
}

/** Whether the job tracked is still to do. */
export const tracks = ({ sortie }: Pick<On, 'sortie'>, tracked: number) =>
  tracked >= 0 && !!sortie.jobs[tracked] && !sortie.jobs[tracked].locked && sortie.jobs[tracked].state !== 'done';
