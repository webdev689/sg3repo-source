// What the player is told of a mission over open country: its jobs and where they are, whoever calls for more, where
// they break out, and what use does here. Jobs keep one number each, on the compass, the wrist and the landing map.
import { operations, stepOf } from '../../platform/operationOrders.ts';
import type { FieldFront, SortieJob, SortieState } from '../../rules/operation.ts';
import type { Waypoint } from './compass.ts';
import { gold, ice, rect, red, text, white } from './draw.ts';
import { foundLine, takes } from './finds.ts';
import { C } from '../arms/painter.ts';
import { compassPin } from './compassPin.ts';
import { ctx } from './frame.ts';
import { strip, stripRow } from './strip.ts';
import { type Crewed, tasksLeft, tended } from './sortieTasks.ts';
import type { Orders } from './watchOrders.ts';
import { clock, far, nearest, pin, stop, wayHint, wayOrders, wayStrip, type Place, type Prompt } from './wayHud.ts';

type Sent = { readonly p: Place & { readonly yaw?: number }; readonly sortie?: SortieState | undefined } & {
  readonly front?: FieldFront<unknown>;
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
  for (const [n, { id, at, job }] of tasksLeft(run, tracked).entries()) {
    if (far(run, at) <= beside) continue;
    // Show a moving quarry at its actual bearing, even past a turn in the route.
    const prey = job.task === 'station' && job.mark && job.state === 'running';
    pins.push(pin(run, at, n === 0, prey ? { id, threat: 'contact' } : { id }));
  }
  return pins;
}

// A band can still call during extraction. Keep its bearing and clock below the transmat's, even in the last seconds.
function warning(run: On, below: boolean) {
  const { call, breach } = run.sortie,
    calls = caller(run);
  const look = ({ x, z }: Place) => ({
    road: Math.atan2(x - run.p.x, run.p.z - z) - (run.p.yaw ?? 0),
    tone: red,
    below,
  });
  if (call && calls) strip('STOP CALLER', clock(call.left), 1 - call.left / call.span, look(calls));
  else if (breach && (breach.left > 0 || breach.below)) {
    const at = look(nearest(run.p, breach.mouths));
    if (breach.left > 0) strip('ENEMY BREACH', clock(breach.left), 1 - breach.left / breach.span, at);
    else strip('BREACH OPEN', `${breach.below} TO COME`, 1, at);
  } else return false;
  return true;
}

/** The first job on the codex, beside the soldier's status. A nearby camp and a cell in hand take priority. */
export function sortieStrips(run: Sent, tracked = -1) {
  if (!sent(run) || run.sortie.outcome) return;
  const { jobs, exit, camps, hunted } = run.sortie,
    leaving = exit.phase !== 'locked';
  if (leaving) wayStrip(run, exit, 'JOBS DONE');
  const warned = warning(run, leaving);
  if (warned && leaving) return;
  if (!leaving && !warned) {
    const machine = jobs.find((job) => job.task === 'machine' && job.state === 'running');
    if (machine?.task === 'machine') {
      const running = !machine.contested && tended(run, machine);
      strip(
        machine.contested ? 'CLEAR THE INNER RING' : running ? 'MACHINE RUNS' : 'MACHINE WAITS / GO BACK',
        clock(machine.left),
        1 - machine.left / machine.span,
        {
          tone: running ? ice : gold,
        },
      );
    } else {
      const done = jobs.filter(({ state }) => state === 'done').length;
      strip('JOBS DONE', `${done}/${jobs.length}`, done / jobs.length, {
        ticks: jobs.slice(1).map((_, i) => (i + 1) / jobs.length),
      });
    }
  }
  const camp = camps.find((one) => one.size !== 'post' && one.cleared === null && far(run, one) < one.radius + around);
  stripRow(98, 55, 16, () => {
    if (hunted) rect(-96, 4, 2, 8, red);
    text(hunted ? 'HUNTED' : 'UNSEEN', -90, 11.5, 9.5, hunted ? red : ice, 'left', 'Space');
    if (camp) {
      text('NESTS', 59, 11.5, 9, C.cloud, 'right', 'Space');
      const left = camp.nests.filter((nest) => nest.left > 0).length;
      text(`${left}/${camp.nests.length}`, 91, 11.5, 10, white, 'right');
    } else if (!leaving) {
      const remaining = tasksLeft(run, tracked),
        next = remaining[0];
      if (jobs.some((job) => job.task === 'carry' && job.held))
        text('CARRYING CELL', 91, 11.5, 9.5, gold, 'right', 'Space');
      else if (next?.job.task === 'machine' && next.job.state === 'running' && !warned) {
        text('JOBS DONE', 59, 11.5, 9, C.cloud, 'right', 'Space');
        text(`${jobs.filter((job) => job.state === 'done').length}/${jobs.length}`, 91, 11.5, 10, white, 'right');
      } else if (next) {
        const [title] = told(run, next.job, next.at);
        text(title, 3, 11.5, 10, white, 'left', 'Space');
        ctx.translate(-11, 8);
        ctx.scale(0.88, 0.88);
        ctx.textAlign = 'center';
        compassPin(ctx, 0, 0, ice, { id: next.id, framed: next.id - 1 === tracked });
      }
    }
  });
}

const does = {
  start: 'Start machine',
  station: 'Check the signal',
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
    const { offered, order, jobs } = run.sortie;
    const action = offered === undefined ? undefined : stepOf(order, offered, jobs[offered]?.fallback)?.[1];
    const what = offer.does === 'take' ? takes(run.p, finds) : (action ?? does[offer.does]);
    return [`${use}   Hold · ${what}`, { progress: offer.held / offer.seconds }];
  }
  return wayHint(run, exit);
}

const titles = { machine: 'Machine', nest: 'Nests', carry: 'Cell' } as const;

function told(run: On, job: SortieJob, at: Place): [title: string, hint: string] {
  const { order, jobs } = run.sortie;
  const index = jobs.indexOf(job);
  const step = stepOf(order, index, job.fallback);
  if (job.task === 'station') {
    if (job.state === 'running') return job.mark ? ['Target', 'Kill the marked creature'] : ['Lure', 'Stand clear'];
    if (job.mark && order === 2) return ['Panther', 'Cover the repairs'];
    if (job.mark && order === 6) {
      if (at === run.sortie.exit) return ['Transmat', 'Escort to extraction'];
      const moving = run.front?.sites.some((site) => site.kind === 'escort' && site.state === 'moving');
      return ['Survivor', moving ? 'Regroup with the survivor' : 'Escort to extraction'];
    }
    return step ? [step[0], step[1]] : ['Signal', 'Check the beacon'];
  }
  if (job.task === 'machine' && step)
    return [
      step[0],
      job.contested ? 'Clear the inner ring' : job.state === 'running' ? `${clock(job.left)} left` : step[1],
    ];
  if (job.task === 'machine') return [titles.machine, job.state === 'running' ? `${clock(job.left)} left` : 'Start it'];
  if (job.task === 'carry') {
    if (job.held) return ['Cradle', 'Load the cell'];
    return job.by === undefined ? [titles.carry, 'Carry it to its cradle'] : ['Cradle', 'Your squad has the cell'];
  }
  const { nests } = run.sortie.camps[job.camp]!,
    left = nests.filter((nest) => nest.left > 0).length;
  return [step?.[0] ?? titles.nest, `${left} of ${nests.length} left`];
}

/** The wrist's tasks: two at a time, and the map marks them all. */
export function sortieOrders(run: Sent, use: string, tracked = -1): Orders {
  if (!sent(run)) return ['', [], '', ''];
  const { exit, jobs } = run.sortie;
  if (exit.phase !== 'locked') return wayOrders(run, exit, use);
  const left = tasksLeft(run, tracked),
    [first] = left;
  const lines: Record<SortieJob['task'], string> = {
    station: 'Hold Use at the beacon.',
    machine: 'Stay by the machine while it runs.',
    nest: 'A frag at its foot breaks a nest.',
    carry: 'You cannot sprint with the cell.',
  };
  const order = run.sortie.order;
  const escort = order === 6 && run.front?.sites.find((site) => site.kind === 'escort');
  const escortHint = !escort
    ? 'Stabilize, release, then give the escort order.'
    : escort.state === 'moving'
      ? first?.at === exit
        ? 'Stay within 19 m and walk to the pad.'
        : 'Go back to the survivor to resume the escort.'
      : 'Hold again to start the escort.';
  const detail =
    first?.job.mark && order === 2
      ? 'Stay within 7 m on foot. Keep enemies away.'
      : first?.job.mark && order === 6
        ? escortHint
        : first?.job.state === 'running' && order === 7
          ? 'Only the marked creature counts.'
          : first?.job.mark && order === 5
            ? 'Go down the ramp. The nest is inside.'
            : first?.job.task === 'station'
              ? use + '   Hold at the beacon.'
              : first
                ? lines[first.job.task]
                : '';
  const name = order ? (operations[order]?.title ?? 'Jobs') : 'Jobs';
  const note =
    order === 4 && jobs[0]?.state === 'done' && jobs[1]?.state === 'done'
      ? 'Last call · “They came up through the drains.”'
      : order === 4 && jobs[0]?.state === 'done'
        ? 'Watch log · “Tape alarm muted. Play it now.”'
        : order === 4 && jobs[1]?.state === 'done'
          ? 'Patrol · “They are inside. Seal the floor.”'
          : '';
  return [
    `${name} ${jobs.filter((job) => job.state === 'done').length} / ${jobs.length}`,
    left.slice(0, 2).map(({ job, id, at }) => stop(run, at, ...told(run, job, at), { mark: id })),
    detail,
    note || foundLine(run.sortie) || 'Kill an enemy before its call for help ends.',
  ];
}
