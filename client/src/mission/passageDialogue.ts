// Exploration has no elapsed-time script. Only the first walk through a section
// can start a line. A late join, full-screen interruption or retreat must never
// cause a backlog of instructions to play over the wrong end of the ship.
import { briefingZ } from '../platform/briefings.ts';
import type { MissionState, Step } from '../rules/mission.ts';

type Line = NonNullable<MissionState['note']>;
type Cue = readonly [at: number, until: number, duration: number, who: string, text: string];

const passages: Partial<Record<Step, readonly Cue[]>> = {
  search: [
    [402, 389, 3.3, 'You', 'Iles? Two clicks if you can hear me.'],
    [359, 347, 3.1, 'Venn', 'Your set’s working. I can hear you breathing.'],
    [briefingZ.search, 291, 2.55, 'Venn', 'Rifle by the hatch. Take it.'],
  ],
  breach: [[briefingZ.breach, 189, 4.55, 'Venn', 'Two breakers feed that lock. Check your wrist map.']],
  survivors: [[briefingZ.survivors, 62, 4.5, 'Venn', 'Two recorders. Stay close. The east one moves.']],
};

const approachSeal: readonly Cue[] = [
  ...passages.search!.slice(0, 2),
  [briefingZ.intake, 307, 2.85, 'Venn', 'Hatch is buckled. See that cracked weld?'],
];

const afterArchive: readonly Cue[] = [
  [-16, -33, 4.1, 'Venn', 'Movement in the vault. Stop short of the pressure ring.'],
];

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
      this.active = { who, text, born: run.t, end: run.t + duration, tag: null };
      break;
    }
    return this.active;
  }
}
