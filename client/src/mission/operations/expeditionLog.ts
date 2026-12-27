// Local playback only. A late join reads the current order and never replays the whole incident.
// A log changes no simulation state, starts no timer for another seat and never takes the player's hands.
import type { Performed } from '../dialogue.ts';
import { calls } from './shiftRadio.ts';
import type { MissionState } from '../../rules/mission.ts';
import type { ExpeditionPlan, Site } from './expeditionPlan.ts';
import { bypasses, outerWorks, workplaces } from './expeditionPlan.ts';

type Fragment = readonly [source: string, line: string];
const records: Record<Site, Record<'powered' | 'recovered', Fragment>> = {
  wreck: {
    powered: ['Triage printer', 'Nine stretchers need straps and only eight sets are in stock.'],
    recovered: ['Crew roll', 'Eight patients left, but the fitter never signed out.'],
  },
  cave: {
    powered: ['Hoist controls', 'A long pull means someone is still below.'],
    recovered: ['Crew roll', 'Nine lamps came back, but only eight miners drew pay.'],
  },
  derelict: {
    powered: ['Time clock', 'Each worker must punch a time card by hand.'],
    recovered: ['Crew roll', 'One of two cards shows six years of punches at 04:10.'],
  },
};

// A local detail for soldiers who actually crossed the service room.
const clues = new Map([
  [workplaces.wreck, 'A tool harness lies cut in two with its buckle still fastened.'],
  [workplaces.cave, 'Two sets of initials share a lamp tag marked “Saye.”'],
  [workplaces.derelict, 'A child wrote the address on this pay envelope.'],
  [bypasses.wreck, 'The back of wristband nine reads “Hold boat.”'],
  [bypasses.cave, 'One lunch tin holds an IOU for a shift.'],
  [bypasses.derelict, 'Someone changed the size on the school shoes twice.'],
  [outerWorks.wreck, 'The tray has eight clean clips and one empty slot.'],
  [outerWorks.cave, 'Brass dust coats the file beside a tag with no number.'],
  [outerWorks.derelict, 'The clock wire joins a second wire marked “Defrost.”'],
]);

function caption([who, text]: Fragment, born: number): Performed {
  return { who, text, born, end: born + Math.max(4.8, text.length / 14) };
}

export class ShiftLog {
  private last?: NonNullable<MissionState['expedition']>;
  private active: Performed | null = null;
  private readonly pending: Performed[] = [];
  private seen = false;
  private observation: Performed | null = null;
  private readonly visited = new Set<string>();
  clear() {
    this.visited.clear();
    this.silence();
  }
  private silence() {
    delete this.last;
    this.active = null;
    this.pending.length = 0;
    this.seen = false;
    this.observation = null;
  }
  read(
    plan: ExpeditionPlan | undefined,
    run: Pick<MissionState, 'expedition' | 't' | 'dead'> &
      Partial<Pick<MissionState, 'note' | 'aim' | 'hurt'>> & {
        p?: { x: number; z: number };
      },
  ): Performed | null {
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
    const tell = (line: Fragment) => this.pending.push(caption(line, start()));
    const play = (event: 'entry' | 'opened' | 'leaving') => {
      const [seconds, who, text] = calls[plan.site][event];
      const born = start();
      this.pending.push({ who, text, born, end: born + seconds, channel: event === 'opened' ? 'recording' : 'radio' });
    };
    const called = state.exit.phase === 'arriving' || state.exit.phase === 'closing';
    if (!this.seen && state.t >= 1.4) {
      this.seen = true;
      if (state.t < 6 && !state.powered) play('entry');
    }
    if (old) {
      const lines = records[plan.site];
      if (state.powered && !old.powered) tell(lines.powered);
      if (state.recovered && !old.recovered) tell(lines.recovered);
      if (state.opened && !old.opened) play('opened');
      if (state.shortcut && !old.shortcut && !called) tell(['Freight door', 'Supplies are beside the switch.']);
      const justCalled = called && old.exit.phase === 'ready';
      if (justCalled && !state.opened) tell(['Entry pad', 'The transmat is on its way.']);
      if (called && state.opened && (justCalled || !old.opened)) play('leaving');
    }
    if (!this.active || this.active.end <= run.t) {
      this.active = null;
      while (this.pending.length && this.pending[0]!.end <= run.t) this.pending.shift();
      this.active = this.pending.shift() ?? null;
    }
    // A discovery never occupies the radio queue. Drop it as soon as another
    // soldier calls, the player comes under fire or the hands are busy.
    const busy = run.note || (run.aim ?? 0) > 0.5 || (run.hurt ?? 0) > 0 || state.use || state.charge !== null;
    const { p } = run;
    if (this.active || !old || !p || busy || state.warning || called || state.opened) {
      this.observation = null;
      return this.active;
    }
    if (this.observation && this.observation.end > run.t) return this.observation;
    const room = plan.rooms.find((r) => Math.abs(p.x - r.x) < 7 && Math.hypot(p.x - r.x, p.z - r.z) < 7);
    if (!room || this.visited.has(room.name)) return null;
    const text = clues.get(room.name);
    if (!text) return null;
    this.visited.add(room.name);
    this.observation = caption([room.name, text], run.t);
    return this.observation;
  }
}
