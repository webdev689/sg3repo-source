// Local transcript only. A late join reads the current order and never replays the whole incident.
// A log changes no simulation state, starts no timer for another seat and never takes the player's hands.
import type { MissionState } from '../../rules/mission.ts';
import type { ExpeditionPlan, Site } from './expeditionPlan.ts';
import { bypasses, outerWorks, siteNames, workplaces } from './expeditionPlan.ts';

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
const clues = new Map([
  [workplaces.wreck, 'A tool harness, cut clean through. The buckle’s still good.'],
  [workplaces.cave, 'Two sets of initials scratched into one brass lamp tag. Both say Saye.'],
  [workplaces.derelict, 'A pay envelope on the deck. The address is in a child’s handwriting.'],
  [bypasses.wreck, 'Someone wrote “Hold boat” on the back of wristband nine.'],
  [bypasses.cave, 'Two lunch tins. There’s an IOU in one of them. “One shift.”'],
  [bypasses.derelict, 'A parcel of school shoes. They’ve crossed out the size twice.'],
  [outerWorks.wreck, 'Restraint clips in a tray. Eight clean ones and an empty slot.'],
  [outerWorks.cave, 'They filed the number off a brass tag. The file’s still here.'],
  [outerWorks.derelict, 'Clock wire’s been spliced. Whoever did it left the labels on.'],
]);

function caption([who, text]: Fragment, born: number): Line {
  return { who, text, born, end: born + Math.max(4.8, text.length / 14) };
}

export class ShiftLog {
  private last?: NonNullable<MissionState['expedition']>;
  private active: Line | null = null;
  private readonly pending: Line[] = [];
  private seen = false;
  private observation: Line | null = null;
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
  ): Line | null {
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
    const tell = (line: Fragment) => {
      const born = Math.max(run.t, this.pending.at(-1)?.end ?? this.active?.end ?? run.t);
      this.pending.push(caption(line, born));
    };
    const called = state.exit.phase === 'arriving' || state.exit.phase === 'closing';
    if (!this.seen && state.t >= 1.4) {
      this.seen = true;
      if (state.t < 6 && !state.powered) tell(history[plan.site].entry);
    }
    if (old) {
      const lines = history[plan.site];
      if (state.powered && !old.powered) tell(lines.powered);
      if (state.recovered && !old.recovered) tell(lines.recovered);
      if (state.opened && !old.opened) tell(lines.opened);
      if (state.shortcut && !old.shortcut && !called)
        tell(['Freight control', 'Return open. Supplies released beside the switch.']);
      const justCalled = called && old.exit.phase === 'ready';
      if (justCalled && !state.opened) tell([siteNames[plan.site], 'Roll received. Transmat inbound.']);
      if (called && state.opened && (justCalled || !old.opened)) tell(lines.leaving);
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
