// What the player is told of a mission over open country: its jobs and where they are, whoever calls for more, where
// they break out, and what use does here. Jobs keep one number each, on the compass, the wrist and the landing map.
// The words are stand-ins.
import type { SortieJob, SortieState } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { gold, ice, rect, red, text, white } from './draw.ts';
import { foundLine, takes } from './finds.ts';
import { ctx, edge } from './frame.ts';
import { strip } from './strip.ts';
import { type Crewed, tasksLeft, tended } from './sortieTasks.ts';
import type { Orders } from './watchOrders.ts';
import { clock, far, nearest, pin, stop, wayHint, wayOrders, wayStrip, type Place, type Prompt } from './wayHud.ts';

type Sent = { readonly p: Place & { readonly yaw?: number }; readonly sortie?: SortieState | undefined } & {
  readonly host?: readonly (Place & { readonly id: number; readonly hp: number })[];
} & Crewed;
type On = Sent & { readonly sortie: SortieState };
const sent = (run: Sent): run is On => !!run.sortie;

/** How near a job a player no longer needs to be pointed at it, metres. */
const beside = 7;
/** How far past a camp's guards its nests are counted. */
const around = 30;

const caller = ({ sortie, host = [] }: On) =>
  sortie.call && host.find(({ id, hp }) => id === sortie.call!.id && hp > 0);

/** Where the compass points: whoever calls, where they break out, then the jobs, or the way out once they are done. */
export function sortiePins(run: Sent, tracked = -1): Waypoint[] {
  if (!sent(run) || run.sortie.outcome) return [];
  const { exit, breach } = run.sortie,
    calls = caller(run);
  const pins = [calls, breach && nearest(run.p, breach.mouths)].flatMap((at) =>
    at ? [pin(run, at, false, { threat: 'contact' })] : [],
  );
  if (exit.phase !== 'locked') return [...pins, pin(run, exit, true)];
  for (const [n, { id, at }] of tasksLeft(run, tracked).entries())
    if (far(run, at) > beside) pins.push(pin(run, at, n === 0, { id }));
  return pins;
}

/** The clock under the compass is for whatever will not wait. Below it: whether anyone is after the player, and what
 *  a camp near them has left. */
export function sortieStrips(run: Sent) {
  if (!sent(run) || run.sortie.outcome) return;
  const { sortie } = run,
    { jobs, exit, call, breach, camps, hunted } = sortie,
    machine = jobs.find((job) => job.task === 'machine' && job.state === 'running'),
    done = jobs.filter(({ state }) => state === 'done').length;
  const way = ({ x, z }: Place) => Math.atan2(x - run.p.x, run.p.z - z) - (run.p.yaw ?? 0);
  const calls = caller(run);
  if (call && calls) strip('STOP CALLER', clock(call.left), 1 - call.left / call.span, [], way(calls));
  else if (breach && breach.left > 0)
    strip('ENEMY BREACH', clock(breach.left), 1 - breach.left / breach.span, [], way(nearest(run.p, breach.mouths)));
  else if (breach?.below) strip('BREACH OPEN', `${breach.below} TO COME`, 1, [], way(nearest(run.p, breach.mouths)));
  else if (exit.phase !== 'locked') wayStrip(exit, 'JOBS DONE');
  else if (machine?.task === 'machine') {
    strip(
      tended(run, machine) ? 'MACHINE RUNS' : 'MACHINE WAITS / GO BACK',
      clock(machine.left),
      1 - machine.left / machine.span,
    );
  } else strip('JOBS DONE', `${done}/${jobs.length}`, done / jobs.length);
  const camp = camps.find((one) => one.size !== 'post' && one.cleared === null && far(run, one) < one.radius + around);
  ctx.save();
  ctx.translate(384 + (edge.l + edge.r) * 0.5, edge.t + 55);
  rect(-98, 0, 196, 16, '#081320d9');
  // A bar beside the word, so that being hunted is not told by color alone.
  if (hunted) rect(-98, 0, 3, 16, red);
  text(hunted ? 'HUNTED' : 'UNSEEN', -91, 11, 9, hunted ? red : ice);
  if (camp) {
    text('NESTS', 74, 11, 9, ice, 'right');
    const left = camp.nests.filter((nest) => nest.left > 0).length;
    text(String(left), 92, 11, 9, white, 'right', 'Space');
  } else if (exit.phase === 'locked' && jobs.some((job) => job.task === 'carry' && job.held))
    text('CARRYING CELL', 92, 11, 9, gold, 'right');
  ctx.restore();
}

const does = {
  start: 'Start machine',
  lift: 'Lift cell',
  load: 'Load cell',
  put: 'Put cell down',
  open: 'Open supplies',
  call: 'Call transmat',
} as const;

export function sortieHint(run: Sent, use: string): Prompt | undefined {
  if (!sent(run) || run.sortie.outcome) return;
  const { use: offer, exit, finds } = run.sortie;
  if (offer) {
    const what = offer.does === 'take' ? takes(run.p, finds) : does[offer.does];
    return [`${use}   Hold · ${what}`, { progress: offer.held / offer.seconds }];
  }
  return wayHint(run, exit);
}

const titles = { machine: 'Machine', nest: 'Nests', carry: 'Cell' } as const;

function told(run: On, job: SortieJob): [title: string, hint: string] {
  if (job.task === 'machine') return [titles.machine, job.state === 'running' ? `${clock(job.left)} left` : 'Start it'];
  if (job.task === 'carry') {
    if (job.held) return ['Cradle', 'Load the cell'];
    return job.by === undefined ? [titles.carry, 'Carry it to its cradle'] : ['Cradle', 'Your squad has the cell'];
  }
  const { nests } = run.sortie.camps[job.camp]!,
    left = nests.filter((nest) => nest.left > 0).length;
  return [titles.nest, `${left} of ${nests.length} left`];
}

/** The wrist's tasks: two at a time, and the map marks them all. */
export function sortieOrders(run: Sent, use: string, tracked = -1): Orders {
  if (!sent(run)) return ['', [], '', ''];
  const { exit, jobs, finds } = run.sortie;
  if (exit.phase !== 'locked') return wayOrders(run, exit, use);
  const left = tasksLeft(run, tracked),
    [first] = left;
  const lines: Record<SortieJob['task'], string> = {
    machine: 'Stay by the machine while it runs.',
    nest: 'A frag at its foot breaks a nest.',
    carry: 'You cannot sprint with the cell.',
  };
  return [
    `Jobs ${jobs.length - left.length} / ${jobs.length}`,
    left.slice(0, 2).map(({ job, id, at }) => stop(run, at, ...told(run, job), { mark: id })),
    first ? lines[first.job.task] : '',
    foundLine(finds) || 'Kill whoever calls before it is heard.',
  ];
}
