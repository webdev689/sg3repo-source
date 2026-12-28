// A breach can follow another through the same opening without a quiet tick in between.
import { missionOf } from '../rules/missionOf.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';
import type { JobRun } from './jobTrack.ts';
import { brokenOff } from './runClock.ts';

type Run = JobRun & Pick<MissionState, 'expedition'>;
type Place = { readonly x: number; readonly z: number };

export class ExpeditionTrack {
  private last: Run | null = null;

  follow(run: Run, send: (command: ScoreCommand) => void, open: () => void): void {
    const last = this.last;
    this.last = run;
    const now = run.expedition;
    const was = last?.expedition;
    const mode = now?.outcome ? undefined : now?.acoustics;
    if (mode !== (was?.outcome ? undefined : was?.acoustics)) send({ kind: 'reflections', mode: mode ?? null });
    const says = (voice: string, place?: Place) => {
      if (place) open();
      const spot: readonly [number, number] | undefined = place && [place.x, place.z];
      send({ kind: 'fx', voice, pan: 0, ...(spot && { at: spot }) });
    };
    if (was?.outcome && !now?.outcome && !missionOf(run)?.outcome) says('planet.cut');
    if (!last || !now || !was || run.paused || brokenOff(last.t, run.t)) return;
    const { warning, charge, powered, recovered, opened, shortcut } = now;
    if (
      warning &&
      (!was.warning ||
        warning.x !== was.warning.x ||
        warning.z !== was.warning.z ||
        now.t + warning.clock > was.t + was.warning.clock + 0.1)
    )
      says('wave', warning);
    if (charge !== null && was.charge === null) says('job.start');
    if (powered && !was.powered) says('job.done');
    if (now.exit.phase !== 'locked' && was.exit.phase === 'locked') says('job.all');
    else if (recovered && !was.recovered) says('job.step');
    if ((shortcut && !was.shortcut) || (opened && !was.opened)) says('job.step');
    const { phase } = now.exit;
    if (phase === 'arriving' && was.exit.phase === 'ready') {
      says('exit.siren', now.exit);
      says('exit.call');
    }
    if (phase === 'closing' && was.exit.phase === 'arriving') says('exit.here');
    if (now.outcome && !was.outcome) says(now.outcome === 'out' ? 'mission.won' : 'mission.lost');
  }
}
