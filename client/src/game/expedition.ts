// The missions the player goes on from the deck: planned at the galaxy console, the transmat pads, the way down and
// back, and the mission while they are on it, alone or with the Company they are in, which they hear of wherever they
// are.
import type { Lead, Watch } from '../../../shared/commanders.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import type { Goer } from '../platform/briefing.ts';
import { ARMORY } from '../mission/arms/sheets.ts';
import { landing } from '../mission/operations/landings.ts';
import type { Province } from '../mission/operations/provinces.ts';
import { visitTo } from '../mission/operations/world.ts';
import type { Profile } from '../mission/run.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { WarLink } from '../net/warLink.ts';
import { type Rally, siteAt, type Start } from '../../../shared/rooms/rally.ts';
import { available } from '../../../shared/war/council.ts';
import type { Forces } from './missionPlan.ts';
import { loadArmies } from '../mission/hostiles/armies.ts';
import { loadMotors } from '../mission/vehicles/motorPool.ts';
import type { MissionNews } from '../platform/playerNews.ts';
import type { Choice } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import { missionOf } from '../mission/activeMission.ts';
import type { MissionInput } from '../rules/input.ts';
import type { MissionFile, MissionOptions } from '../rules/mission.ts';
import { Briefing } from './briefing.ts';
import { type Call, callOf, CompanyNews, type Elsewhere } from './companyCall.ts';
import type { DeckCompany } from './deckCompany.ts';
import { Departure } from './departure.ts';
import { forcesOn, groundOf, type Place, type Step } from './deployment.ts';
import { toldNews } from './frontWords.ts';
import type { GalaxyRoute } from './galaxyRoute.ts';
import type { Kit as Guns } from './menuState.ts';
import { PilotLead } from './pilotLead.ts';
import { MissionRoute, type Kit } from './missionRoute.ts';
import type { OrbitShips } from './orbitShips.ts';
import type { Shell } from './shell.ts';
import { type PadUse, TransmatPads } from './transmatPads.ts';

interface Parts {
  readonly platform: Platform;
  readonly shell: Shell;
  readonly guns: Guns['guns'];
  readonly load: () => Promise<Kit>;
  /** The player's file, whose soldier goes down where they have no crew. */
  readonly file: () => MissionFile | null;
  readonly options: () => MissionOptions;
  /** The galaxy console's chart, which keeps the landing site locked in and is shut once one is. */
  readonly chart: Pick<GalaxyRoute, 'landing' | 'settle' | 'shut'>;
  /** The room missions are flown from online, null for a page that plays alone, and the Company the player is in now,
   *  aboard its leader's vessel, where they are in one. */
  readonly squad: SquadLink | null;
  readonly company: () => Pick<DeckCompany, 'gathered' | 'leads' | 'flies'> | null | undefined;
  readonly war: WarLink | null;
  /** The AI commanders as the accounts last told of them, one of whom may plan the mission. */
  readonly watch?: () => Watch | undefined;
  /** Where a player is who could come to its pads. */
  readonly where: () => Elsewhere | null;
  /** Tells the player of it in a line. */
  readonly news: (words: string, player?: MissionNews) => void;
  /** What the player reads of that room. */
  readonly line: (line: SquadLink['line']) => void;
  /** The first of a mission, against what odds, and the deck once more. */
  readonly landed: (step: Step, odds: number) => void;
  readonly left: () => void;
  /** Joins the campaign again, whose file is read as it begins (`renewed`), and whether it is on the deck again. */
  readonly rejoin: () => void;
  /** A paid seat can read its settled crew while the results are still open. */
  readonly settled?: (receipt?: string) => void;
  /** They came back unpaid from the mission of `receipt`. */
  readonly pending?: (receipt: string) => void;
  readonly aboard: () => boolean;
}

/** The longest the way back is held for what the mission paid, seconds. */
const HELD = 6;

export class Expedition {
  readonly route: MissionRoute;
  readonly briefing: Briefing;
  private readonly departure: Departure;
  readonly pads: TransmatPads;
  private readonly parts: Parts;
  // Only pad departures can add to a commander's book. Keep practice URLs and
  // catch-up ticks on rejoin from granting discoveries.
  private owner: { alias: string; slot: number; online: boolean } | null = null;
  /** What the mission paid: yet to come, being read, or in the player's file. */
  private joining: { receipt: string; left: number } | null = null;
  private pay: 'due' | 'asked' | 'read' = 'due';
  /** The Company whose room the player hears from elsewhere, empty for their own, null while they hear none, and what
   *  they were told of it. */
  private heard: string | null = null;
  private readonly told = new CompanyNews((player) =>
    this.parts.platform.menus({ kind: 'amendNews', slot: 'mission', player }),
  );
  /** The mission the player went on last, and whether they were told what it did for the war. */
  private flown: Start | null = null;
  private counted = false;
  /** They came back from it before it was over. */
  private early = false;
  private readonly pilot: PilotLead;
  private course?: Lead;
  /** Whether a player in no Company has yet to ask their own room for a mission they lost with the page or the link. */
  private asks = true;

  /** Loads the troops in the field and the vehicles they can bring. */
  private readonly armies = (forces: Forces) => {
    const sides = 'theirs' in forces ? [forces.ours, forces.theirs] : [forces.ours];
    return Promise.all([loadArmies(sides, this.parts.shell.prefs.blood !== false), loadMotors()]);
  };

  constructor(parts: Parts) {
    const { platform, shell, guns, load, squad: room, war, chart } = parts;
    this.parts = parts;
    this.pilot = new PilotLead(parts.watch);
    this.route = new MissionRoute(platform, load);
    const pads = () => ({ room, leader: this.gathered ? parts.company()!.flies : null, leads: this.sets });
    this.briefing = new Briefing(platform, guns, pads, war, chart, this.armies);
    this.departure = new Departure({
      ...{ page: platform, plan: this.briefing, pads, armies: this.armies },
      down: ({ at, world, site }, begin, art) => {
        // Its music is made on the way down.
        this.music(landing(at)?.province);
        shell.resetInput();
        shell.bindings = platform.pad?.pressed ?? [];
        this.route.arrive(
          `Transmitting to ${world}, ${site}.`,
          () => {
            this.pay = 'due';
            this.briefing.unlock();
            this.pilot.flies();
            const file = parts.file();
            this.owner =
              file?.alias && !file.practice && !file.drill && file.intro?.commander !== false
                ? { alias: file.alias, slot: shell.out.commanders.slot, online: !shell.localCrew }
                : null;
            const first = begin(this.route, file).land(parts.options());
            if (this.borrowed) this.owner = null;
            parts.landed(first, first.odds);
          },
          art,
          () => {
            this.music();
            parts.squad?.leave();
            this.asks = true;
          },
        );
      },
    });
    const press = () => {
      const { departure } = this;
      if (this.lost) departure.follows(room!);
      else if (this.rally?.canRelieve) {
        const receipt = room?.reinforce();
        if (receipt) this.joining = { receipt, left: HELD };
      } else if (departure.active) departure.stop();
      else departure.begin();
    };
    this.pads = new TransmatPads(platform, ARMORY, () => this.use, this.route, press);
  }

  /** The planet the player goes down to, for its music; or they are off it. */
  private music(province?: Province) {
    this.parts.platform.sound.score({ kind: 'planet', planet: province ? visitTo(province) : null });
  }

  /** Whether the mission is the player's to choose: always alone, and in a Company theirs who leads it. */
  private get sets() {
    return !this.gathered || !!this.parts.company()?.leads;
  }
  private get gathered() {
    return !!this.parts.company()?.gathered;
  }

  private flew(start: Start): boolean {
    return (
      start.seed === this.flown?.seed &&
      start.number === this.flown.number &&
      start.planned.at === this.flown.planned.at
    );
  }

  /** The mission the player's own squad is still on, which they left or lost with the page that flew it: none that is
   *  over, as one they were paid for is. */
  private get lost(): Start | null {
    const { start = null, seat = null, paid = 0 } = this.rally ?? {};
    return seat !== null && start && start.number > paid && (this.early || !this.flew(start)) ? start : null;
  }

  private get borrowed() {
    const { start, company } = this.mission?.play ?? {};
    return !!company && start?.reserveFrom !== undefined && company.seat >= start.reserveFrom;
  }

  /** On a mission, or under the scan on the way to or from one: a campaign its room makes anew leaves it as it is. */
  get away() {
    return !!this.mission || this.route.state === 'crossing';
  }
  /** Neither on a mission nor on the way to or from one, nor ready for one on a pad. */
  get idle() {
    return !this.away && !this.departure.active;
  }

  /** What the player hears of the Company they are in, from wherever they are but its pads. */
  private get rally(): Rally | null {
    return (this.heard !== null && this.parts.squad?.rally) || null;
  }
  /** The mission whoever leads the player has chosen. */
  get call(): Call | null {
    const pilot = this.briefing.orders && this.pilot.commander;
    return this.sets && !pilot ? null : callOf(this.rally, pilot);
  }

  /** What a pad is good for now: shut, until all that is to be decided is locked in. */
  private get use(): PadUse {
    const { lost, call, departure } = this,
      { locked } = this.briefing,
      named = ({ site, world }: { readonly site: string; readonly world: string }) => `${site}, ${world}`.toUpperCase();
    if (departure.active) return { act: 'STOP', label: 'READY', detail: departure.waits.toUpperCase() };
    if (this.joining) return { act: '', label: 'RELIEF DUTY', detail: 'CHECKING SEAT' };
    const detailLoan = { label: 'RELIEF DUTY', detail: 'BORROWED KIT · NO PAY' };
    if (this.rally?.canRelieve) return { act: 'JOIN', ...detailLoan };
    if (lost?.reserveFrom !== undefined && (this.rally?.seat ?? -1) >= lost.reserveFrom)
      return { act: 'REJOIN', ...detailLoan };
    if (lost) return { act: 'REJOIN', label: 'TRANSMAT PAD', detail: named(siteAt(lost.planned.at)) };
    if (locked && this.sets) return { act: 'READY', label: 'TRANSMAT PAD', detail: named(locked.site) };
    if (call?.locked && !call.only) return { act: 'READY', label: 'TRANSMAT PAD', detail: named(call) };
    const detail = call?.only ? `${call.only} ONLY` : call ? 'LEADER CHOOSING' : 'NO MISSION';
    return { act: '', label: 'PADS CLOSED', detail: detail.toUpperCase() };
  }

  /** Whether there is a mission to go to a pad for. */
  get called() {
    return !!this.use.act;
  }

  /** The mission the player is on. */
  get mission() {
    return this.route.mission;
  }

  /** Straight down to a mission the page's address asks for. */
  goTo(place: Place, file: unknown, options: MissionOptions) {
    this.owner = null;
    this.music(place.province);
    const ground = groundOf(place, file);
    const forces = forcesOn(ground);
    if (forces) void this.armies(forces).catch(() => undefined);
    // Direct-address drills have no Company manifest. The pads always supply their own live roster.
    const squad = place.crew
      ? Array.from({ length: place.crew }, (_slot, i): Goer => {
          const recruit = openingRecruit('Kestrel', { seed: 220 + i, points: 0 });
          recruit.faction = 'Crimson';
          return {
            record: starfarerRecord(recruit, 'Kestrel')!,
            gun: { foundry: 'Crimson', variant: i * 2, sight: 0 },
          };
        })
      : undefined;
    const first = this.route.begin(place, file, ground, squad).land(options);
    this.parts.landed(first, first.odds);
  }

  /** A tick of the mission; nothing while the scan covers it, or once the player is on their way back. */
  tick(input: MissionInput): Step | undefined {
    const { mission } = this;
    if (!mission) return undefined;
    if (this.route.state === 'crossing') {
      // A room that was lost as the mission ended may have yet to be told the last of it, to pay for it.
      if (this.outcome) this.parts.squad?.tick({});
      return undefined;
    }
    // A room that has gone on without the player has no more to say, unless the mission had ended.
    const missed = !!mission.play.company && this.parts.squad?.state === 'over' && !this.outcome;
    const next = missed ? undefined : mission.tick(input);
    if (!next)
      this.returns(
        missed && this.parts.squad?.outOfStep
          ? 'Mission ended because your game fell out of step.'
          : missed
            ? 'The mission ended without you.'
            : 'Leaving the mission.',
      );
    if (this.owner && next?.run.expedition && !next.behind) {
      const page = mission.transcript.drain();
      if (page) this.parts.platform.menus({ kind: 'evidence', ...this.owner, page });
    }
    return next;
  }

  /** Each frame, with whether the player is on the deck, where the war is asked after, and whether they are at its
   *  galaxy map: the room is heard as long as they plan a mission, stand ready for one or are on it, or are in a
   *  Company. */
  frame(onDeck: boolean, seconds: number, choices: readonly Choice[], charting = false) {
    const { squad, line, war, shell } = this.parts;
    // Refresh the sky on the same clock as the chart. The room retains its own orders from launch.
    war?.frame(onDeck || !!this.mission);
    // What the player locked in is no more to go by once somebody else leads them.
    if (!this.sets) this.briefing.unlock();
    this.follows(onDeck && !charting);
    this.departure.frame(seconds, onDeck && !charting && this.pads.stands(shell), choices);
    this.listens();
    squad?.frame();
    if (this.joining) {
      const { receipt } = this.joining;
      if (!this.idle || !onDeck || charting || !this.pads.stands(shell)) this.joining = null;
      else if (this.lost?.receipt === receipt) {
        this.joining = null;
        this.departure.follows(squad!);
      } else if ((this.joining.left -= seconds) <= 0 || this.rally?.start?.receipt !== receipt) {
        this.joining = null;
        this.parts.news('Relief seat unavailable. Check the pad for openings.');
      }
    }
    // Elsewhere, a room out of reach for a while is nothing to read of.
    line(this.heard === null ? (squad?.line ?? null) : null);
    this.tells();
    if (this.borrowed || this.pay !== 'due' || !this.mission || !squad?.paid) return;
    this.pay = 'asked';
    this.parts.settled?.(this.mission.play.start?.receipt);
    this.parts.rejoin();
  }

  /** A course can be queued during warp before the player has a room to withdraw it. */
  private clearCourse() {
    if (!this.course) return;
    delete this.course;
    this.parts.platform.menus({ kind: 'amendNews', slot: 'mission', player: null });
  }

  /** Goes by what the AI commander who leads the player's party plans, until the player locks in a mission themselves.
   *  They take the vessel to its planet, once there is nothing else on the player's hands. */
  private follows(free: boolean) {
    const { shell, news } = this.parts,
      { briefing, pilot } = this,
      planet = shell.run?.profile.planet,
      plan = this.sets ? pilot.plan : undefined;
    if (this.course && (plan?.made !== this.course.made || plan.by !== this.course.by || briefing.locked || !this.idle))
      this.clearCourse();
    if (plan && planet && free && this.idle && !shell.route) {
      if (pilot.joined()) briefing.unlock();
      const course = briefing.locked ? null : pilot.course(planet);
      if (course) {
        shell.act({ warp: course });
        const leader = pilot.commander;
        if (leader) {
          this.told.forget();
          this.course = plan;
          news(`${leader.name} set a course for ${course}.`, {
            kind: 'mission',
            phase: 'course',
            by: leader.name,
            pilot: leader.id,
            ...siteAt(plan.at),
            mode: plan.kind,
            level: plan.level,
            hint: '',
            seconds: null,
          });
        }
      }
    }
    briefing.orders = plan && !briefing.locked && siteAt(plan.at).world === planet ? plan : undefined;
  }

  /** Tells the player what their last mission did for the war, once. */
  private tells() {
    const { squad, war, platform } = this.parts,
      told = squad?.rally?.told,
      start = this.mission?.play.start;
    // Each room numbers its own missions, and draws a seed for each.
    if (start && !this.flew(start)) {
      [this.flown, this.counted] = [start, false];
      const rally = squad?.rally,
        report = war?.war,
        mine = report?.ballot;
      // Only our own order, even aboard another commander's vessel. A reminder never awards a vote.
      if (
        !this.borrowed &&
        start.planned.cause &&
        rally &&
        !told &&
        war &&
        report &&
        mine &&
        !mine.counted &&
        rally.commanders.find((commander) => commander.player === rally.player)?.pledge === mine.faction
      ) {
        const round = report.councils?.[mine.faction],
          option = round?.choices.find((choice) => choice.region === mine.region);
        if (round && war.hour < round.ends && option && available(report, mine.faction, option))
          platform.menus({
            kind: 'news',
            text: `War Council / ${siteAt(mine.region).site}. Finish the main objective and extract to count your vote.`,
          });
      }
    }
    if (!told || this.counted || told.number !== this.flown?.number || told.at !== this.flown.planned.at) return;
    const { cause } = this.flown.planned;
    this.counted = true;
    war?.stale();
    platform.menus({ kind: 'news', ...toldNews(told, cause, siteAt(told.at).site) });
  }

  /** Hears the Company's room from elsewhere, and says there what the player has locked in. One in none asks their own
   *  once a page, and hears it as long as a mission of theirs waits there. */
  private listens() {
    const { squad, news } = this.parts;
    if (!squad) return;
    if (this.mission || this.route.state === 'crossing' || this.briefing.active || this.departure.active) {
      this.asks &&= !this.mission;
      this.told.forget();
      this.heard = null;
      return;
    }
    if (this.heard === '' && squad.rally && !this.lost) this.asks = false;
    const { orders } = this.briefing,
      where = this.gathered || this.asks || orders ? this.parts.where() : null,
      whose = where && (this.gathered ? this.parts.company()!.flies : '');
    if (whose !== this.heard) {
      if (this.heard !== null) {
        this.told.forget();
        squad.leave();
      }
      this.heard = whose;
    }
    // One who has just planned a mission or stood ready for it is in the room still.
    if (!where) return squad.leave();
    squad.watches(where, this.briefing.tells(squad.rally));
    const words = this.told.hears(squad.rally, where, !!this.lost, orders && this.pilot.commander);
    if (words) {
      delete this.course;
      news(words, this.told.card ?? undefined);
    }
  }

  /** The campaign has begun again, with the player's file as it is kept now. */
  renewed() {
    if (this.pay === 'asked') this.pay = 'read';
  }

  /** Each frame: the vessels in `orbit`, over the mission the player is on, in the sky they came down from aboard
   *  `flown`, or in the deck's windows. */
  vessels(orbit: OrbitShips, company: DeckCompany | null, flown: Profile | null, away: boolean) {
    const { mission } = this,
      { prefs } = this.parts.shell,
      home = mission && flown && (company?.below(flown) ?? flown),
      fleets = this.parts.war?.war?.fleets,
      planet = mission ? mission.play.sent.at.split('/')[0] : flown?.planet.trim().toLowerCase(),
      view = planet ? { planet, ...(fleets && { fleets }) } : undefined;
    if (!home) return orbit.frame(company?.aboardOf ?? null, prefs.steady, away, null, view);
    mission.field.home = home;
    orbit.frame(
      company && company.flies,
      prefs.steady,
      false,
      { pen: mission.pen, facing: mission.field.facing },
      view,
    );
  }

  /** One who was ready takes it back at once: a hidden page has no frame to say so in, and the room would count on. */
  shown(hidden: boolean) {
    if (!hidden || !this.departure.active) return;
    this.departure.stop();
    this.listens();
    this.parts.squad?.frame();
  }

  /** Off any mission and done planning one at once: the campaign starts anew. What was locked in is not dropped here,
   *  as the same commander may only have lost the room (`leaveChart`). */
  stop() {
    this.owner = null;
    this.music();
    this.route.stop();
    this.departure.stop();
    this.briefing.leave();
    this.parts.squad?.leave();
    this.joining = null;
    this.flown = null;
    this.asks = true;
    this.heard = null;
    this.clearCourse();
    this.told.forget();
  }

  private get outcome() {
    const { run } = this.parts.shell;
    return run && missionOf(run)?.outcome;
  }

  private returns(words: string) {
    const { shell, squad, left, aboard } = this.parts,
      company = this.mission?.play.company,
      // A Company that is still down there has yet to be paid.
      due = !this.borrowed && !!company && (!!this.outcome || (company.names.length === 1 && squad?.state !== 'over'));
    shell.closeMenu();
    // One that has ended is over for the room too, once it has their last turns.
    this.early = !this.outcome;
    if (this.early) squad?.returns();
    this.route.cross(
      words,
      () => {
        if (!this.borrowed) this.briefing.won += Number(this.outcome === 'out');
        const receipt = this.mission?.play.start?.receipt;
        if (due && this.pay === 'due' && receipt) this.parts.pending?.(receipt);
        this.route.leave();
        this.music();
        // A room that has not paid them may not have heard them go, and keeps the mission of one alone for them.
        this.asks ||= this.early && due && this.pay === 'due';
        squad?.leave();
        left();
      },
      (waited) => waited > HELD || (this.pay === 'due' ? !due : this.pay === 'read' && aboard()),
    );
  }
}
