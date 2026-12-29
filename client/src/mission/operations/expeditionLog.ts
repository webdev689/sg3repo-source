// Local playback only. A late join reads the current order and never replays the whole incident.
// A log changes no simulation state, starts no timer for another seat and never takes the player's hands.
import type { Performed } from '../dialogue.ts';
import { calls, excerptOf, type Excerpts } from './shiftRadio.ts';
import type { MissionState } from '../../rules/mission.ts';
import type { ExpeditionPlan } from './expeditionPlan.ts';
import type { Evidence, Source } from '../../platform/fieldEvidence.ts';
import { gallery, galleryEvidence, shaftTop } from './shiftGalleries.ts';
import { examinedPaper } from './shiftManifest.ts';
import { papers } from './shiftPapers.ts';
import type { Bunker } from './bunker.ts';
import { examining, viewing } from './traceSites.ts';
import { locality, elevation } from './shiftStrata.ts';
import { deck, siteNames, bypasses, outerWorks, workplaces } from './expeditionPlan.ts';

type Fragment = readonly [source: string, line: string];
type Sheet = Record<'powered' | 'recovered', Fragment>;

// Buried Signal and Quarantine have live circuits on arrival. Restore their
// first document when the squad finishes a task, never on the initial tick.
const documentReady = (s: NonNullable<MissionState['expedition']>) => (s.contract ? s.contract.phase > 0 : s.powered);

// The relay restores a document from Sol. The crew roll belongs to the shift here.
const records: Excerpts<Sheet> = {
  'Cinder coast': {
    a: {
      powered: ['Terra intake form', 'Where did you live when Earth’s magnetic field failed?'],
      recovered: ['Crew roll', 'Patient nine listed two homes, one on Raum and one on Earth.'],
    },
    b: {
      powered: ['Terra school roll', 'Children leaving Earth can give the school as their home address.'],
      recovered: ['Crew roll', 'Patient nine drew a blue gate below her address on Earth.'],
    },
    c: {
      powered: ['Terra school ledger', 'On Earth we measured the children against the gatepost each spring.'],
      recovered: ['Crew roll', 'Patient nine asked us to bring the left gatepost aboard.'],
    },
  },
  'White shelf': {
    a: {
      powered: ['Earth ward diary', 'When the companies fled Earth, Terra put beds in our school.'],
      recovered: ['Crew roll', 'At 02:56 the ward paged Orr for the ninth stretcher.'],
    },
    b: {
      powered: ['Earth school photo', 'On Earth, our ward’s blue school gate hung from one hinge.'],
      recovered: ['Crew roll', 'The pilot signed Orr aboard the last boat at 02:54.'],
    },
    c: {
      powered: ['Earth ward rota', 'On Earth the night fitter slept beside the school switchboard.'],
      recovered: ['Crew roll', 'Orr’s last call came from the bed beside the switchboard.'],
    },
  },
  'Salt marsh': {
    a: {
      powered: ['Terra letter', 'Will Mars still take us now that Francis Hill’s been killed?'],
      recovered: ['Crew roll', 'Orr cut ward power at 02:53, just before the Axis wave.'],
    },
    b: {
      powered: ['Orr family letter', 'Mom dried our books from Uranus one page at a time.'],
      recovered: ['Crew roll', 'Orr underlined “jaw pain” in a Deep Reach search report.'],
    },
    c: {
      powered: ['Terra baggage slip', 'Mars would take one bag apiece, including the children’s things.'],
      recovered: ['Crew roll', 'The bag marked for Orr held nine pairs of earplugs.'],
    },
  },
  'Basalt flues': {
    a: {
      powered: ['Saye family letter', 'On Mars, Mom knocked on the crane rails to call us home.'],
      recovered: ['Crew roll', 'Two quick knocks came up the shaft, then one.'],
    },
    b: {
      powered: ['Saye family diary', 'On Mars we always answered Mom with one knock.'],
      recovered: ['Crew roll', 'The crew heard one last knock after the cage stopped.'],
    },
    c: {
      powered: ['Mars repair book', 'On Mars we hung a tin cup on the crane rail.'],
      recovered: ['Crew roll', 'Saye took a cup off the rail before the last knock.'],
    },
  },
  'Blue ice': {
    a: {
      powered: ['Jovian letter', 'A week refining fuel near Jupiter paid our fare to Mars.'],
      recovered: ['Crew roll', 'The Sayes drew two lamps under one name before the Axis wave.'],
    },
    b: {
      powered: ['Mars pay slip', 'Dad sent his first pay from Mars back to Earth.'],
      recovered: ['Crew roll', 'The copper lamp came up alone in the cage after the wave.'],
    },
    c: {
      powered: ['Jovian pay notice', 'Fare to Mars includes one lamp for every two berths.'],
      recovered: ['Crew roll', 'The spare battery went down with the wrong Saye.'],
    },
  },
  'Root vault': {
    a: {
      powered: ['Flight diary', 'First night out of Sol and I miss the cranes already.'],
      recovered: ['Crew roll', 'Saye reported aching teeth as the Axis wave reached the pumps.'],
    },
    b: {
      powered: ['Mars work diary', 'On Mars we slept under the rails that carried the cranes.'],
      recovered: ['Crew roll', 'At 02:56 the pump crew logged a call for a fitter.'],
    },
    c: {
      powered: ['Mars pump log', 'On Mars we ran the school phone through the pump shed.'],
      recovered: ['Crew roll', 'The pump line carried a sleeping child’s breath until 03:10.'],
    },
  },
  'Low orbit': {
    a: {
      powered: ['Farmhand’s letter', 'We picked pears under lamps in orbit around Saturn.'],
      recovered: ['Crew roll', 'One card still gets punched every morning at 04:10.'],
    },
    b: {
      powered: ['Saturnian letter', 'Send my share of the harvest to the school on Earth.'],
      recovered: ['Crew roll', 'The last payment bought a pair of school shoes in size four.'],
    },
    c: {
      powered: ['Saturnian pay book', 'We paid Earth postage by weight, even on a child’s letter.'],
      recovered: ['Crew roll', 'Ren posted a strip of wood with the boy’s wages.'],
    },
  },
  'Shatter belt': {
    a: {
      powered: ['Saturnian packing slip', 'Deliver the pears to the children’s ward through the blue school gate.'],
      recovered: ['Crew roll', 'Ren listed the crate as family property before the Axis wave.'],
    },
    b: {
      powered: ['Terra kitchen diary', 'On Earth we used the empty pear crates as desks.'],
      recovered: ['Crew roll', 'Ren sent the wages to the woman on stretcher nine.'],
    },
    c: {
      powered: ['School receipt', 'The pears reached Earth wrapped in copies of our class lists.'],
      recovered: ['Crew roll', 'Ren found the boy’s surname on three separate wrappers.'],
    },
  },
  'Red giant': {
    a: {
      powered: ['Ren family letter', 'Dad brought his watch from Mercury when we moved to Venus.'],
      recovered: ['Crew roll', 'Ren logged two quick knocks, then one, at 04:13.'],
    },
    b: {
      powered: ['Watch repair slip', 'On Mercury, Dad kept this watch three minutes fast.'],
      recovered: ['Crew roll', 'Ren timed the knocks by the family watch after the wave.'],
    },
    c: {
      powered: ['Mercury repair card', 'On Mercury we marked stopped watches with a red pencil.'],
      recovered: ['Crew roll', 'Ren marked the watch glass before starting the heaters.'],
    },
  },
};

// A carbon copy at the top of the hoist. It takes several different shifts to place the details.
const copies: Record<ExpeditionPlan['district'], Fragment> = {
  'Cinder coast': ['Admission copy', 'A child drew the school gate in the space for a signature.'],
  'White shelf': ['Switchboard slip', 'The ward kept the line open for Orr until 03:10.'],
  'Salt marsh': ['Dental chart', 'The dentist found nothing wrong with Orr’s teeth.'],
  'Basalt flues': ['Hoist test', 'The tester heard three knocks with the cage on the ground.'],
  'Blue ice': ['Lamp receipt', 'The clerk issued a second lamp against the same brass tag.'],
  'Root vault': ['Pump log', 'Someone wrote “Hold boat” beside the pressure reading.'],
  'Low orbit': ['Pay envelope', 'Ren drew a little gate beside the school’s address.'],
  'Shatter belt': ['Packing slip', 'Someone traced a child’s foot on the back of the slip.'],
  'Red giant': ['Repair bill', 'Ren paid for new glass and asked us to leave the hands.'],
};

// A local detail for soldiers who actually crossed the service room.
const clues = new Map([
  [workplaces.wreck, 'The cut strap still runs through the buckle.'],
  [workplaces.cave, 'One brass tag reads “M Saye” and “J Saye.”'],
  [workplaces.derelict, 'A pencil lies beside three crooked lines on a pay envelope.'],
  [bypasses.wreck, 'Wristband nine reads “Hold boat.”'],
  [bypasses.cave, 'The note on a lunch tin reads “IOU one shift.”'],
  [bypasses.derelict, 'On the box of school shoes, only size four remains uncrossed.'],
  [outerWorks.wreck, 'The ninth slot in the tray of clips is empty.'],
  [outerWorks.cave, 'A file lies beside a brass tag scraped clean.'],
  [outerWorks.derelict, 'The clock wire joins the one marked “Defrost.”'],
]);

// No inferred connection goes in the archive. A drawing on the back of a requisition
// and its cuts on a support can be laid beside each other in either order.
const drawings: Record<ExpeditionPlan['site'], Fragment> = {
  wreck: ['Folded drawing', 'A child drew a blue gate with one broken hinge.'],
  cave: ['Rail support', 'Someone cut a crooked gate into the steel above the chisel.'],
  derelict: ['Carbon copy', 'A gate shows through the shipping label, down to the latch.'],
};
const keepsakes: Record<ExpeditionPlan['district'], Fragment> = {
  'Cinder coast': ['Sample locker', 'The lab kept eight tubes and a place for a ninth.'],
  'White shelf': ['Lab timer', 'The timer on the sample locker stopped at 02:56.'],
  'Salt marsh': ['Lab timer', 'At 02:53 the lab lost power with one sample missing.'],
  'Basalt flues': ['Lamp rack', 'Two cuts sit close together, the third a thumb away.'],
  'Blue ice': ['Lamp rack', 'Lamp seven has a dent just above the lens.'],
  'Root vault': ['Lamp rack', 'The charger stopped at 02:56 with one lamp still missing.'],
  'Low orbit': ['Bunk alarm', 'Someone set the alarm for 04:10 and closed half the curtain.'],
  'Shatter belt': ['Bunk slip', 'Ren crossed out a shoe size on the slip above the pillow.'],
  'Red giant': ['Bunk alarm', 'The alarm reads 04:13 and the slip says 04:10.'],
};

// A folded letter beside the one personal item the worker left upstairs.
const letters: Record<ExpeditionPlan['district'], Fragment> = {
  'Cinder coast': ['Pencil stub', 'Grandma, I drew the gate the way you said.'],
  'White shelf': ['Ward clock', 'Orr took his clock aboard, so whose is this?'],
  'Salt marsh': ['Spent fuse', 'The ward went dark but the call light stayed on.'],
  'Basalt flues': ['Notched hammer', 'Dad cut a notch for each of us on Mars.'],
  'Blue ice': ['Dented lamp', 'Keep the dent so I know which one to bring home.'],
  'Root vault': ['Pocket radio', 'A boy came over the pump channel asking for his grandma.'],
  'Low orbit': ['Pay envelope', 'Ren, the boy needs shoes more than I need back pay.'],
  'Shatter belt': ['School shoe', 'He sent one shoe so you could check the size.'],
  'Red giant': ['Cracked watch', 'Dad, why did the watch stop before the glass broke?'],
};

function caption([who, text]: Fragment, born: number): Performed {
  return { who, text, born, end: born + Math.max(4.8, text.length / 14) };
}

export class ShiftLog {
  private last?: NonNullable<MissionState['expedition']>;
  private active: Performed | null = null;
  private readonly pending: Performed[] = [];
  private seen = false;
  private readonly archive = new WeakMap<Performed, Source>();
  private discovery: Evidence | null = null;
  private relief: Performed | 'waiting' | null = null;
  // An inventory covers the field caption. Use exactly the same line beside
  // the contents while this particular soldier has the container open.
  inspection: Fragment | undefined;

  // A queued line only reaches the book when it actually becomes the current line.
  drain() {
    const found = this.discovery;
    this.discovery = null;
    return found;
  }

  private save(plan: ExpeditionPlan, kind: Source, room: string, { who, text }: Performed) {
    const { site, district, seed, province } = plan;
    const key =
      kind === 'desk' || kind === 'locker'
        ? papers(plan)!.key
        : kind === 'detail'
          ? room
          : kind === 'trace'
            ? site
            : kind === 'copy' || kind === 'keepsake' || kind === 'letter'
              ? district
              : district + '/' + excerptOf(seed);
    const print = site === 'wreck' ? 'pencil' : site === 'cave' ? 'cut' : 'carbon';
    this.discovery = {
      id: kind + '/' + key,
      kind,
      world: province.name,
      site: siteNames[site],
      district: locality(plan),
      room,
      who,
      text,
      ...(kind === 'trace' && { print }),
    };
  }
  private readonly locations = new WeakMap<Performed, string>();
  private observation: Performed | null = null;
  private readonly visited = new Set<string>();
  clear() {
    this.discovery = null;
    this.visited.clear();
    this.silence();
  }
  private silence() {
    delete this.last;
    this.active = null;
    this.pending.length = 0;
    this.seen = false;
    this.observation = null;
    this.relief = null;
    this.inspection = undefined;
  }
  // Personnel assigned to the freight entrance left a copy of the same marks.
  // Only a visible inspection on the correct floor enters this commander's book.
  pump(
    b: Bunker,
    world: string,
    run: Pick<MissionState, 'sortie' | 'p' | 't' | 'squad' | 'note' | 'dead' | 'hurt' | 'aim' | 'paused'>,
    behind: boolean,
  ) {
    this.discovery = null;
    if (
      behind ||
      !run.sortie ||
      run.sortie.outcome ||
      run.dead ||
      run.paused ||
      run.note ||
      run.squad?.out ||
      run.squad?.fall ||
      run.squad?.aid ||
      run.hurt > 0 ||
      run.aim > 0.5 ||
      run.sortie.use ||
      // Every deployed soldier has a pack. Only an open search occupies their hands.
      run.sortie.cargo?.source
    ) {
      this.observation = null;
      return null;
    }
    if (this.observation && this.observation.end > run.t && this.observation.born <= run.t) return this.observation;
    const clue = 'detail/pump-' + b.variant;
    if (this.visited.has(clue) || !viewing({ ...b.sign, nx: 0, nz: 1, floor: b.floor }, run.p)) return null;
    this.visited.add(clue);
    const text = [
      'A chipped cup hangs from copper rails beside a child’s drawing of the school gate.',
      'The spare battery and Saye’s empty lamp hook are both marked 07.',
      'Saye’s hook reads 02:56. A copper handset hangs beside the gate cut into the steel.',
    ][b.variant]!;
    const who = 'Pump 07';
    this.observation = caption([who, text], run.t);
    this.discovery = {
      id: clue,
      kind: 'detail',
      world,
      site: 'Pump shelter',
      district: b.district,
      room: 'Freight intake',
      who,
      text,
    };
    return this.observation;
  }
  read(
    plan: ExpeditionPlan | undefined,
    run: Pick<MissionState, 'expedition' | 't' | 'dead'> &
      Partial<Pick<MissionState, 'note' | 'aim' | 'hurt' | 'squad' | 'paused'>> & {
        p?: {
          x: number;
          z: number;
          yaw?: number;
          pitch?: number;
          motion?: Pick<NonNullable<MissionState['p']['motion']>, 'kind' | 'height'>;
        };
      },
    behind = false,
  ): Performed | null {
    this.discovery = null;
    this.inspection = undefined;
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
      return note;
    };
    const play = (event: 'entry' | 'opened' | 'leaving') => {
      const [seconds, who, text] = calls[plan.district][excerptOf(plan.seed)][event];
      const born = start();
      const note: Performed = {
        who,
        text,
        born,
        end: born + seconds,
        channel: event === 'opened' ? 'recording' : 'radio',
      };
      this.pending.push(note);
      if (event === 'opened') this.archive.set(note, 'recording');
    };
    const called = state.exit.phase === 'arriving' || state.exit.phase === 'closing';
    if (!this.seen && state.t >= 1.4) {
      this.seen = true;
      if (state.t < 6 && !documentReady(state)) play('entry');
    }
    if (old) {
      const lines = records[plan.district][excerptOf(plan.seed)];
      if (documentReady(state) && !documentReady(old)) tell(lines.powered, 'document');
      if (state.recovered && !old.recovered) tell(lines.recovered, 'roll');
      if (state.opened && !old.opened) play('opened');
      if (state.shortcut && !old.shortcut && !called && !state.returnLine?.cleared)
        tell(['Freight door', 'The route through freight is open.']);
      const justCalled = called && old.exit.phase === 'ready';
      if (justCalled && !state.opened) tell(['Entry pad', 'The transmat is on its way.']);
      if (called && state.opened && (justCalled || !old.opened)) play('leaving');
    }
    const paper = !behind && !run.squad?.out && !run.squad?.fall && examinedPaper(plan, state);
    if (paper) this.inspection = paper.note;
    if (paper && !run.paused && !this.visited.has(paper.kind)) {
      const { kind, note, point } = paper;
      // An interruption may discard this queue. Only a visible paper counts as read.
      const queued = (entry: Performed) => entry.end > run.t && this.archive.get(entry) === kind;
      const host = plan.rooms.find((r) => Math.abs(r.x - point.x) < r.w / 2 && Math.abs(r.z - point.z) < r.d / 2);
      if (host && !(this.active && queued(this.active)) && !this.pending.some(queued)) {
        this.locations.set(tell(note, kind), host.name);
      }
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
    // A paused player may return partway through a line. Do not credit a line
    // that expired unseen or send it to the page again on the following tick.
    const kind = this.active && this.archive.get(this.active);
    // The page discards catch-up frames. Keep the caption eligible until a
    // visible tick, and never spend a local observation on that replay.
    if (this.active && kind && !behind && !run.paused && !run.squad?.out && !run.squad?.fall) {
      this.archive.delete(this.active);
      const room = this.locations.get(this.active);
      if (room) {
        this.visited.add(kind);
        this.save(plan, kind, room, this.active);
      } else {
        const role = kind === 'document' ? 'relay' : kind === 'roll' ? 'roll' : 'box';
        const terminal = plan.rooms.find((r) => r.role === role);
        if (terminal) this.save(plan, kind, terminal.name, this.active);
      }
    }
    // A discovery never occupies the radio queue. Drop it as soon as another
    // soldier calls, the player comes under fire or the hands are busy.
    const busy =
      behind ||
      run.squad?.out ||
      run.squad?.fall ||
      run.squad?.aid ||
      run.paused ||
      run.note ||
      (run.aim ?? 0) > 0.5 ||
      (run.hurt ?? 0) > 0 ||
      state.use ||
      state.charge !== null;
    const { p } = run;
    if (this.active || !old || !p || busy || state.warning || called || state.opened) {
      this.observation = null;
      return this.active;
    }
    if (this.observation && this.observation.end > run.t) return this.observation;
    // The floor under the hoist is a regular escape route. Never read a copy from below.
    if (p.motion?.kind === 'ground') {
      const court = plan.rooms.find((r) => r.form === 'court');
      if (
        court &&
        !this.visited.has('letter') &&
        Math.abs(p.motion.height - deck - elevation(plan, court.z) - shaftTop) < 0.23
      ) {
        const locker = galleryEvidence(court, plan);
        const dx = p.x - locker.x,
          dz = p.z - locker.z;
        const range = Math.hypot(dx, dz);
        const front = dz * gallery(court, plan).approach;
        const facing = p.yaw === undefined || dz * Math.cos(p.yaw) - dx * Math.sin(p.yaw) > range * 0.72;
        if (front > 0.35 && range < 1.7 && facing && Math.abs(p.pitch ?? 0) < 0.84) {
          this.visited.add('letter');
          this.observation = caption(letters[plan.district], run.t);
          this.save(plan, 'letter', court.name, this.observation);
          return this.observation;
        }
      }
      const bay = plan.rooms.find((r) => r.crossing);
      const top = bay?.crossing?.pads.at(-1);
      if (
        bay &&
        top &&
        !this.visited.has(bay.name) &&
        Math.abs(p.x - top.x) < top.w / 2 &&
        Math.abs(p.z - top.z) < top.d / 2 &&
        Math.abs(p.motion.height - deck - elevation(plan, bay.z) - top.h) < 0.035
      ) {
        this.visited.add(bay.name);
        this.observation = caption(copies[plan.district], run.t);
        this.save(plan, 'copy', bay.name, this.observation);
        return this.observation;
      }
    }
    const mark = examining(plan, p);
    if (mark && !this.visited.has(mark.type)) {
      this.visited.add(mark.type);
      const line = mark.type === 'trace' ? drawings[plan.site] : keepsakes[plan.district];
      this.observation = caption(line, run.t);
      this.save(plan, mark.type, mark.room.name, this.observation);
      return this.observation;
    }
    const room = plan.rooms.find((r) => Math.abs(p.x - r.x) < 7 && Math.hypot(p.x - r.x, p.z - r.z) < 7);
    if (!room || this.visited.has(room.name)) return null;
    if (p.motion && (p.motion.kind !== 'ground' || Math.abs(p.motion.height - deck - elevation(plan, room.z)) > 0.08))
      return null;
    const text = clues.get(room.name);
    if (!text) return null;
    this.visited.add(room.name);
    this.observation = caption([room.name, text], run.t);
    this.save(plan, 'detail', room.name, this.observation);
    return this.observation;
  }
}
