// The 800 m prototype's own things: what stands at each job, and what the soldier is told of it. Plain shapes: what a
// job looks like is not decided.
import { C } from '../../client/src/mission/arms/painter.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Point } from '../../client/src/mission/render/g.ts';
import { clock, tones, type MissionView } from './missionView.ts';
import type { Sortie } from './sortie.ts';

const pin = (task: Sortie['tasks'][number], me: XZ): XZ =>
  task.at === 'hands' ? task.job.to! : task.state === 'running' ? task.job : (task.at ?? me);
/** What a job asks, in the few words the list has room for. */
const duty = { machine: 'Run the machine', nest: 'Clear the nest', carry: 'Carry the cell' };

export function jobsView(sortie: Sortie): MissionView {
  const { tasks, me } = sortie;
  return {
    draw({ g, t, floor, near, box }) {
      for (const { job, state, at } of tasks) {
        const ink = state === 'done' ? C.teal : state === 'running' ? C.gold : tones.open,
          pulse = state === 'done' ? 0.35 : 0.6 + 0.3 * Math.sin(t * 4);
        if (job.kind === 'machine' && near(job)) {
          box(job, 0, 0.55, 0, [1.7, 1.1, 1.1], '#39454d');
          box(job, 0, 1.2, 0, [1.4, 0.2, 0.9], '#566570');
          box(job, 0.5, 1.9, 0, [0.12, 1.3, 0.12], '#8896a0');
          g.glow(job.x + 0.5, floor(job) + 2.6, job.z, 0.7, ink, pulse);
        }
        if (job.kind === 'nest' && near(job)) {
          for (let i = 0; i < 7; i++) {
            const [u, v] = [Math.sin(i * 2.4) * (0.3 + i * 0.16), Math.cos(i * 2.4) * (0.3 + i * 0.16)],
              foot: Point = [job.x + u, floor(job) - 0.1, job.z + v];
            g.rod(foot, [foot[0] + u * 0.5, foot[1] + 2.3 - i * 0.2, foot[2] + v * 0.5], 0.17, '#a4262f', 4);
          }
          if (state !== 'done') g.glow(job.x, floor(job) + 1, job.z, 1.6, C.alert, pulse);
        }
        if (job.kind !== 'carry') continue;
        if (at !== 'hands' && state !== 'done' && near(at)) {
          box(at, 0, 0.35, 0, [0.5, 0.7, 0.5], '#5f7f92');
          g.glow(at.x, floor(at) + 0.8, at.z, 0.6, ink, pulse);
        }
        if (near(job.to!)) {
          for (const [u, v] of [
            [-0.7, -0.7],
            [0.7, -0.7],
            [0.7, 0.7],
            [-0.7, 0.7],
          ] as const)
            // prettier-ignore
            box(job.to!, u, 0.6, v, [0.14, 1.2, 0.14], '#8896a0');
          box(job.to!, 0, 0.06, 0, [1.6, 0.12, 1.6], '#39454d');
          if (state === 'done') box(job.to!, 0, 0.45, 0, [0.5, 0.7, 0.5], '#5f7f92');
          g.glow(job.to!.x, floor(job.to!) + 1.2, job.to!.z, 0.6, ink, at === 'hands' ? pulse : 0.3);
        }
      }
    },
    aims: () =>
      tasks.flatMap((task, i) =>
        task.state === 'done'
          ? []
          : [{ at: pin(task, me), id: i + 1, now: task === sortie.carrying || task.state === 'running' }],
      ),
    rows: () =>
      tasks.map((task, i) => {
        const { job, state, clock: runs, at } = task;
        return {
          id: i + 1,
          words: at === 'hands' ? `Take it to: ${job.to!.name}` : duty[job.kind],
          reading:
            state === 'done'
              ? 'Done'
              : state === 'running'
                ? clock(runs)
                : `${Math.round(distance(pin(task, me), me))} m`,
          tone: state === 'done' ? C.lip : state === 'running' || at === 'hands' ? tones.now : tones.open,
        };
      }),
    count: () => undefined,
  };
}
