// Local transcript only. A late join reads the current order and never replays the whole incident.
// A log changes no simulation state, starts no timer for another seat and never takes the player's hands.
import type { MissionState } from '../../rules/mission.ts';
import type { ExpeditionPlan, Site } from './expeditionPlan.ts';
import { siteNames, workplaces } from './expeditionPlan.ts';

type Line = NonNullable<MissionState['note']>;
type Fragment = readonly [source: string, line: string];
type Entry = 'entry' | 'powered' | 'recovered' | 'opened' | 'leaving';
const history: Record<Site, Record<Entry, Fragment>> = {
  wreck: {
    entry: ['Dispatch', 'The hospital ship went in nose first. We need the names of everyone on that deck.'],
    powered: ['Triage printer', 'Nine litters. Eight restraint sets. Send a fitter with a belt.'],
    recovered: ['Crew roll', 'Eight patients cleared. One fitter signed in after impact. No discharge time.'],
    opened: ['S. Orr  /  Voice log', 'I put my belt round the last one. She’s secure. Tell the pilot he can go.'],
    leaving: ['Dispatch', 'The ward has all nine. I’ll send them Orr’s name.'],
  },
  cave: {
    entry: ['Dispatch', 'They brought up an empty cage with nine lamps still burning. Get the shift list.'],
    powered: ['Hoist circuit', 'One short pull to stop. Two to lift. A long pull means someone is still below.'],
    recovered: ['Lamp tally', 'Nine lamps returned. Only eight pay slips. Someone went down on a borrowed tag.'],
    opened: [
      'M. Saye  /  Hoist log',
      'It’s Saye. I took my brother’s shift. Pay it to him anyway. He needs the hours.',
    ],
    leaving: ['Dispatch', 'I’ve got Saye on the roll. His brother can keep the hours.'],
  },
  derelict: {
    entry: ['Dispatch', 'We found a cold freighter on a dead orbit. Someone still clocks in every morning.'],
    powered: ['Dock service', 'Remote clock disabled. All cards must be punched by hand.'],
    recovered: ['Crew roll', 'Same card. Same minute. Every day for six years. The last shift was two people.'],
    opened: [
      'B. Ren  /  Service log',
      'I wired her card to the defrost timer. Long as she’s on shift, they keep sending her boy the money.',
    ],
    leaving: ['Dispatch', 'Leave the timer alone. Send me the names on a private channel.'],
  },
};

// A local detail for soldiers who actually crossed the service room.
const clues: Record<Site, Fragment> = {
  wreck: ['Litter intake', 'A tool harness, cut clean through. The buckle’s still good.'],
  cave: ['Crosscut', 'Two sets of initials scratched into one brass lamp tag. Both say Saye.'],
  derelict: ['Night dispatch', 'A pay envelope on the deck. The address is in a child’s handwriting.'],
};

export class ShiftLog {
  private last?: NonNullable<MissionState['expedition']>;
  private active: Line | null = null;
  private readonly pending: Line[] = [];
  private seen = false;
  private readClue = false;
  clear() {
    delete this.last;
    this.active = null;
    this.pending.length = 0;
    this.seen = false;
    this.readClue = false;
  }
  read(
    plan: ExpeditionPlan | undefined,
    run: Pick<MissionState, 'expedition' | 't' | 'dead'> & { p?: { x: number; z: number } },
  ): Line | null {
    const state = run.expedition;
    if (!state || !plan || state.outcome || run.dead) {
      if (this.last) this.clear();
      return null;
    }
    // A snapshot more than a whole caption behind cannot tell when the actions
    // happened. Treat it as a fresh join rather than reading the backlog during a fight.
    if (this.last && (state.t < this.last.t || state.t - this.last.t > 8)) this.clear();
    const old = this.last;
    this.last = state;
    // Each flag can rise once. Keep concurrent actions by different hands from
    // cutting off the recording. Expire queued lines even after a gap in updates.
    const tell = ([who, text]: Fragment) => {
      const born = Math.max(run.t, this.pending.at(-1)?.end ?? this.active?.end ?? run.t);
      this.pending.push({ who, text, born, end: born + Math.max(4.8, text.length / 14) });
    };
    if (!this.seen && state.t >= 1.4) {
      this.seen = true;
      if (state.t < 6 && !state.powered) tell(history[plan.site].entry);
    }
    if (old) {
      const lines = history[plan.site];
      if (state.powered && !old.powered) tell(lines.powered);
      if (state.recovered && !old.recovered) tell(lines.recovered);
      if (state.opened && !old.opened) tell(lines.opened);
      if (state.shortcut && !old.shortcut && state.exit.phase !== 'arriving' && state.exit.phase !== 'closing')
        tell(['Freight control', 'Return open. Supplies released beside the switch.']);
      const called = state.exit.phase === 'arriving' || state.exit.phase === 'closing';
      const justCalled = called && old.exit.phase === 'ready';
      if (justCalled && !state.opened) tell([siteNames[plan.site], 'Roll received. Transmat inbound.']);
      if (called && state.opened && (justCalled || !old.opened)) tell(lines.leaving);
      const quiet = !state.warning && !this.pending.length && !this.active;
      if (!this.readClue && run.p && !called && !state.opened && quiet) {
        const room = plan.rooms.find((r) => r.name === workplaces[plan.site]);
        if (room && Math.hypot(run.p.x - room.x, run.p.z - room.z) < 7) {
          tell(clues[plan.site]);
          this.readClue = true;
        }
      }
    }
    if (!this.active || this.active.end <= run.t) {
      this.active = null;
      while (this.pending.length && this.pending[0]!.end <= run.t) this.pending.shift();
      this.active = this.pending.shift() ?? null;
    }
    return this.active;
  }
}
