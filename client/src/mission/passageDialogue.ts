// Exploration has no elapsed-time script. Only the first walk through a section
// can start a line. A late join, full-screen interruption or retreat must never
// cause a backlog of instructions to play over the wrong end of the ship.
import { briefingZ } from '../platform/briefings.ts';
import type { MissionState, Step } from '../rules/mission.ts';

type Line = NonNullable<MissionState['note']>;
type Cue = readonly [at: number, until: number, duration: number, who: string, text: string];

const passages: Partial<Record<Step, readonly Cue[]>> = {
  search: [
    [402, 389, 3.3, 'You', 'Iles? Do you copy? Leading the recruit your way.'],
    [359, 347, 2.4, 'Venn', 'Still nothing. Stay focused.'],
    [342, 334, 1.9, 'You', 'What happened here?'],
    [331, 322, 2, 'Venn', 'Your guess is as good as mine.'],
  ],
  breach: [
    [269, 262, 2.3, 'You', 'They marked the way. They must be nearby.'],
    [258, 254, 1.7, 'Venn', 'Then stay on it.'],
    [briefingZ.breach, 189, 4.55, 'Venn', 'Two breakers are blocking our path. Check your codex.'],
  ],
  survivors: [[176, 172, 3.1, 'You', 'Seems like they were capturing them? Studying them?']],
};

const approachSeal: readonly Cue[] = [
  ...passages.search!,
  [briefingZ.intake, 307, 2.85, 'Venn', 'Use a grenade to clear the way.'],
];

const afterArchive: readonly Cue[] = [
  // From the archive's gate a sprint still hears both out, with a beat left before the crane drops its load.
  [62, 50, 1.5, 'You', 'What are the Lattice?'],
  [52, 40, 5.3, 'Venn', 'Transformed abominations. The Axis turns every living thing into it’s own creation.'],
  [-16, -33, 3.2, 'Venn', 'Something is up ahead. Take it slow.'],
];

/** Follow the room's roster so a kill or a bypass ends the warning and clears the wrist advice. */
export function passageThreat({ step, host }: Pick<MissionState, 'step' | 'host'>) {
  if (step === 'survivors') return host?.find((foe) => foe.hp > 0 && foe.t >= 0 && (foe.flicker || foe.shrike));
  return;
}

export class PassageDialogue {
  private shown = new Set<Cue>();
  private active: Line | null = null;
  private approach = Infinity;

  private stop(): void {
    this.active = null;
  }

  read(run: MissionState, busy: boolean, linked: number, wrist: boolean): Line | null {
    // A breached hatch ends its call even when the room sends no announcement.
    if (run.step === 'search' && run.rack && run.rack.broken >= 0) {
      this.stop();
      return null;
    }
    const leaving = run.step === 'survivors' && linked === 3;
    const cues = leaving ? afterArchive : run.step === 'search' && run.rack ? approachSeal : passages[run.step];
    if (linked && !leaving) {
      this.stop();
      return null;
    }
    if (!cues) return null;
    const z = run.p?.z ?? Infinity;
    const front = run.furthestZ ?? z;
    if (busy || run.dead || z > this.approach + 6 || (this.active && run.t >= this.active.end)) this.stop();
    if (this.active || busy || run.dead || run.paused || wrist) return this.active;
    for (const cue of cues) {
      const [at, until, duration, who, text] = cue;
      if (this.shown.has(cue) || front > at) continue;
      this.shown.add(cue);
      if (front < until || z > at + 1 || z < until) continue;
      this.approach = at;
      this.active = { who, text, born: run.t, end: run.t + duration };
      break;
    }
    return this.active;
  }
}
