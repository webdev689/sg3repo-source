// What a mission's jobs and its way out sound like, for everyone on it whoever does them: the thing itself, where it
// stands, and the moment told in the planet's own music (`music/stings.ts`).
import { missionOf } from '../mission/activeMission.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { HeldSound } from '../platform/strikeSounds.ts';
import type { MissionState } from '../rules/mission.ts';
import type { ConquestState, SortieJob, SortieState } from '../rules/operation.ts';
import { brokenOff } from './runClock.ts';

export type JobRun = Pick<MissionState, 't' | 'p' | 'sortie' | 'hold' | 'conquest' | 'expedition' | 'paused'>;
type Spot = readonly [x: number, z: number];
type Says = (voice: string, at?: { readonly x: number; readonly z: number }) => void;

/** A running machine is heard at half its level this far off, metres, and past HEARD times that not at all. */
const HALF = 14;
const HEARD = 5;
/** How often the squad hears that a machine's run goes on: at each of this many parts of it. */
const PARTS = 3;

const carried = (job: SortieJob) => job.task === 'carry' && (job.held || job.by !== undefined);

/** What a job says between two ticks, but for its end. */
function worked(job: SortieJob, was: SortieJob, now: SortieState, last: SortieState, says: Says): void {
  if (job.task === 'machine' && was.task === 'machine') {
    if (job.state === 'running' && was.state === 'open') {
      says('machine.start', job);
      says('job.start');
    } else if (job.state === 'running') {
      const part = (left: number) => Math.ceil((left / job.span) * PARTS);
      if (part(job.left) < part(was.left) && job.left > 0) says('job.step');
    }
  } else if (job.task === 'carry' && was.task === 'carry') {
    if (job.state === 'done') return;
    if (carried(job) && !carried(was)) {
      says('cell.lift', was.cell);
      says('job.step');
    } else if (!carried(job) && carried(was)) says('cell.put', job.cell);
  } else if (job.task === 'nest') {
    const left = (state: SortieState) => state.camps[job.camp]?.nests.filter((nest) => nest.left > 0).length ?? 0;
    if (left(now) < left(last) && left(now) > 0) says('job.step');
  }
}
/** What stands at a job as it is done. */
const DONE = { machine: 'machine.stop', carry: 'cell.load', nest: null } as const;

function sortie(now: SortieState, last: SortieState, says: Says): void {
  let done = false;
  for (const [nth, job] of now.jobs.entries()) {
    const was = last.jobs[nth];
    if (!was) continue;
    worked(job, was, now, last, says);
    if (job.state !== 'done' || was.state === 'done') continue;
    done = true;
    const thing = DONE[job.task];
    if (thing) says(thing, job.task === 'carry' ? job.to : job);
  }
  if (done) says(now.jobs.every((job) => job.state === 'done') ? 'job.all' : 'job.done');
  if (now.breach && !last.breach) says('wave');
}

/** A post taken or lost, heavy armour inbound for the enemy, or the field won. */
function posts(now: ConquestState, last: ConquestState, says: Says): void {
  const to = (side: string) => now.posts.some(({ holder }, nth) => holder === side && last.posts[nth]?.holder !== side),
    heavy = now.armour.falls.some(
      (fall) =>
        fall.side === 'theirs' &&
        (fall.frame === 'meerkat' || fall.frame === 'mastiff') &&
        !last.armour.falls.some((was) => was.side === fall.side && was.frame === fall.frame && was.at === fall.at),
    );
  if (now.won !== null && last.won === null) return says('job.all');
  if (to('ours')) says('job.done');
  if (to('theirs') || heavy) says('wave');
}

/** Everything the run's jobs say between `last` and it. */
function moments(run: JobRun, last: JobRun, says: Says): void {
  const { sortie: open, hold, conquest } = run;
  if (open && last.sortie) sortie(open, last.sortie, says);
  if (conquest && last.conquest) posts(conquest, last.conquest, says);
  if (run.expedition && last.expedition) {
    const { warning, charge, powered, recovered, opened, shortcut } = run.expedition;
    const before = last.expedition;
    // Queued openings replace a resolved warning in the same tick. Its deadline
    // changes even if the squad is covering the very same hatch.
    if (
      warning &&
      (!before.warning ||
        warning.x !== before.warning.x ||
        warning.z !== before.warning.z ||
        run.expedition.t + warning.clock > before.t + before.warning.clock + 0.1)
    )
      says('wave', warning);
    if (charge !== null && before.charge === null) says('job.start');
    if (powered && !before.powered) says('job.done');
    if (recovered && !before.recovered) says('job.all');
    if ((shortcut && !before.shortcut) || (opened && !before.opened)) says('job.step');
  }
  if (hold && last.hold) {
    if (hold.phase === 'held' && last.hold.phase === 'ready') says('job.start');
    if (hold.phase === 'done' && last.hold.phase === 'held') says('job.all');
    if (hold.gates.some(({ called }, nth) => called !== null && called !== last.hold!.gates[nth]?.called)) says('wave');
  }
  const [now, was] = [missionOf(run), missionOf(last)];
  if (!now || !was) return;
  const { phase } = now.exit;
  if (phase === 'arriving' && was.exit.phase === 'ready') {
    says('exit.siren', now.exit);
    says('exit.call');
  }
  if (phase === 'closing' && was.exit.phase === 'arriving') says('exit.here');
  if (now.outcome && !was.outcome) says(now.outcome === 'out' ? 'mission.won' : 'mission.lost');
}

/** The machines that run now, slower where nobody stands by them. */
export function machines({ sortie: open, p }: JobRun): HeldSound[] {
  return (open?.jobs ?? []).flatMap((job, nth) => {
    if (job.task !== 'machine' || job.state !== 'running') return [];
    const [across, ahead] = [job.x - p.x, p.z - job.z],
      far = Math.hypot(across, ahead);
    if (far > HALF * HEARD) return [];
    const near = 1 / (1 + (far / HALF) ** 2),
      done = 1 - job.left / job.span;
    return [
      {
        ...{ id: 'machine' + nth, voice: 'machine.run', gain: near },
        // It winds up as its work goes on, and idles with nobody by it.
        rate: far > job.beside ? 0.72 : 0.92 + 0.2 * done,
        pan: 0.8 * Math.min(1, far / 4) * Math.sin(Math.atan2(across, ahead) - p.yaw),
      },
    ];
  });
}

const ended = (run: JobRun) => !!missionOf(run)?.outcome;

export class JobTrack {
  private last: JobRun | null = null;

  follow(run: JobRun, send: (command: ScoreCommand) => void, open: () => void): void {
    const { last } = this;
    this.last = run;
    // One lost and begun again leaves nothing of the last behind.
    if (last && ended(last) && !ended(run)) send({ kind: 'fx', voice: 'planet.cut', pan: 0 });
    // A run joined, made again or caught up with only sets where the next tick is heard from.
    if (!last || run.paused || brokenOff(last.t, run.t)) return;
    moments(run, last, (voice, place) => {
      if (place) open();
      const spot: Spot | undefined = place && [place.x, place.z];
      send({ kind: 'fx', voice, pan: 0, ...(spot && { at: spot }) });
    });
  }
}
