// The Last Shift, told to one squad: Dispatch on landing, the log, the roll, the recorder, and Dispatch on the way out.
// Local playback only. A late join reads the current order and never replays the whole incident.
// A log changes no simulation state, starts no timer for another seat and never takes the player's hands.
import type { Evidence, Source } from '../../platform/fieldEvidence.ts';
import { calls } from '../../platform/lastShiftCalls.ts';
import { records, storyPages, type Fragment } from '../../platform/lastShiftRecords.ts';
import type { MissionState } from '../../rules/mission.ts';
import type { Performed } from '../dialogue.ts';
import { siteNames, type ExpeditionPlan } from './expeditionPlan.ts';
import { locality } from './shiftStrata.ts';

// Buried Signal and Quarantine have live circuits on arrival. Restore the log
// when the squad finishes a task, never on the initial tick.
const logReady = (s: NonNullable<MissionState['expedition']>) => (s.contract ? s.contract.phase > 0 : s.powered);

/** The room each record is read in. */
const readers: Record<Source, string> = { document: 'relay', roll: 'roll', recording: 'box' };

function caption([who, text]: Fragment, born: number): Performed {
  return { who, text, born, end: born + Math.max(4.8, text.length / 14) };
}

export class ShiftLog {
  private last?: NonNullable<MissionState['expedition']>;
  private active: Performed | null = null;
  private readonly pending: Performed[] = [];
  private seen = false;
  private readonly archive = new WeakMap<Performed, Source>();
  private readonly filed = new Set<Source>();
  private discovery: Evidence | null = null;
  private relief: Performed | 'waiting' | null = null;

  // A queued line only reaches the book when it actually becomes the current line.
  drain() {
    const found = this.discovery;
    this.discovery = null;
    return found;
  }

  private save(plan: ExpeditionPlan, kind: Source) {
    const room = plan.rooms.find((r) => r.role === readers[kind]);
    if (!room || this.filed.has(kind)) return;
    this.filed.add(kind);
    const { id, who, text } = storyPages.find((page) => page.place === plan.site && page.kind === kind)!;
    const [world, site, district] = [plan.province.name, siteNames[plan.site], locality(plan)];
    this.discovery = { id, kind, world, site, district, room: room.name, who, text };
  }
  clear() {
    this.discovery = null;
    this.filed.clear();
    this.silence();
  }
  private silence() {
    delete this.last;
    this.active = null;
    this.pending.length = 0;
    this.seen = false;
    this.relief = null;
  }
  read(
    plan: ExpeditionPlan | undefined,
    run: Pick<MissionState, 'expedition' | 't' | 'dead'> & Partial<Pick<MissionState, 'squad' | 'paused'>>,
    behind = false,
  ): Performed | null {
    this.discovery = null;
    const state = run.expedition;
    if (!state || !plan || state.outcome || run.dead) {
      if (this.last) this.silence();
      return null;
    }
    // A snapshot more than a whole caption behind cannot tell when the actions
    // happened. Treat it as a fresh join rather than reading the backlog during a fight.
    if (this.last && (state.t < this.last.t || state.t - this.last.t > 8)) this.silence();
    const old = this.last;
    this.last = state;
    // Each flag can rise once. Keep concurrent actions by different hands from
    // cutting off the recording. Expire queued lines even after a gap in updates.
    const start = () => Math.max(run.t, this.pending.at(-1)?.end ?? this.active?.end ?? run.t);
    const tell = (line: Fragment, kind?: Source) => {
      const note = caption(line, start());
      this.pending.push(note);
      if (kind) this.archive.set(note, kind);
    };
    const play = (event: 'entry' | 'opened' | 'leaving') => {
      const channel = event === 'opened' ? 'recording' : 'radio';
      for (const [seconds, who, text] of calls[plan.site][event]) {
        const born = start();
        const note: Performed = { who, text, born, end: born + seconds, channel };
        this.pending.push(note);
        if (channel === 'recording') this.archive.set(note, channel);
      }
    };
    const called = state.exit.phase === 'arriving' || state.exit.phase === 'closing';
    if (!this.seen && state.t >= 1.4) {
      this.seen = true;
      if (state.t < 6 && !logReady(state)) play('entry');
    }
    if (old) {
      const { log, roll } = records[plan.site];
      if (logReady(state) && !logReady(old)) tell(log, 'document');
      if (state.recovered && !old.recovered) tell(roll, 'roll');
      if (state.opened && !old.opened) play('opened');
      if (state.shortcut && !old.shortcut && !called && !state.returnLine?.cleared)
        tell(['Freight door', 'The route through freight is open.']);
      if (called && old.exit.phase === 'ready') play('leaving');
    }
    // On a quick return the switch can be thrown before an earlier
    // recording finishes. Never queue a stale order behind it.
    if (old && state.returnLine && !old.returnLine) this.relief = 'waiting';
    if (!state.returnLine || state.returnLine.cleared || state.exit.phase !== 'ready') {
      if (this.active === this.relief) this.active = null;
      this.relief = null;
    }
    if (old?.returnLine && !old.returnLine.cleared && state.returnLine?.cleared) {
      if (state.returnLine.linked) tell(['Dispatch', 'The line cleared when you held both switches.']);
      else tell(['Dispatch', 'Freight is open, but the growth is still receding.']);
    }
    if (!this.active || this.active.end <= run.t) {
      this.active = null;
      while (this.pending.length && this.pending[0]!.end <= run.t) this.pending.shift();
      this.active = this.pending.shift() ?? null;
    }
    if (!this.active && this.relief === 'waiting') {
      this.active = caption(['Dispatch', 'Cut the growth back at the relay or freight switch.'], run.t);
      this.relief = this.active;
    }
    // A paused player may return partway through a line. Do not credit a record that expired unseen. The page
    // discards catch-up frames, so a record waits for a visible tick.
    const kind = this.active && this.archive.get(this.active);
    if (kind && !behind && !run.paused && !run.squad?.out && !run.squad?.fall) this.save(plan, kind);
    return this.active;
  }
}
