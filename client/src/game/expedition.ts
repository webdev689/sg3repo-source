// The missions the player goes on from the deck: the transmat pads and their briefing, the way down and back, and the
// mission while they are on it, alone or with the Company they are in, whose pads they hear of wherever they are.
import { ARMORY } from '../mission/arms/sheets.ts';
import { landing } from '../mission/operations/landings.ts';
import type { Province } from '../mission/operations/provinces.ts';
import { visitTo } from '../mission/operations/world.ts';
import type { Profile } from '../mission/run.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { WarLink } from '../net/warLink.ts';
import { siteAt, type Start } from '../../../shared/rooms/rally.ts';
import type { Sides } from '../../../shared/war/cause.ts';
import { loadArmies } from '../mission/hostiles/armies.ts';
import { loadMotors } from '../mission/vehicles/motorPool.ts';
import type { ConquestGround } from '../mission/operations/conquestGround.ts';
import type { Platform } from '../platform/platform.ts';
import { missionOf } from '../mission/scene/missionHud.ts';
import type { MissionInput } from '../rules/input.ts';
import type { MissionFile, MissionOptions } from '../rules/mission.ts';
import { Briefing } from './briefing.ts';
import { callOf, CompanyNews, type Elsewhere } from './companyCall.ts';
import type { DeckCompany } from './deckCompany.ts';
import { groundOf, type Place, type Step } from './deployment.ts';
import { toldNews } from './frontWords.ts';
import type { ConsoleView } from './galaxyRoute.ts';
import type { Kit as Guns } from './menuState.ts';
import { MissionRoute, type Kit } from './missionRoute.ts';
import type { OrbitShips } from './orbitShips.ts';
import type { Shell } from './shell.ts';
import { type Destination, TransmatPads } from './transmatPads.ts';

interface Parts {
  readonly platform: Platform;
  readonly shell: Shell;
  readonly guns: Guns['guns'];
  readonly load: () => Promise<Kit>;
  /** The player's file, whose soldier goes down where they have no crew. */
  readonly file: () => MissionFile | null;
  readonly options: () => MissionOptions;
  /** The landing site set on the galaxy table's chart, and that the squad has gone down there. */
  readonly landing: () => ConsoleView['landing'];
  readonly spent: () => void;
  /** The room missions are flown from online, null for a page that plays alone, and the Company the player is in now,
   *  aboard its leader's vessel, where they are in one. */
  readonly squad: SquadLink | null;
  readonly company: () => Pick<DeckCompany, 'gathered' | 'leads' | 'flies'> | null | undefined;
  readonly war: WarLink | null;
  /** Where a player is who could come to its pads. */
  readonly where: () => Elsewhere | null;
  /** Tells the player of it in a line. */
  readonly news: (words: string) => void;
  /** What the player reads of that room. */
  readonly line: (line: SquadLink['line']) => void;
  /** The first of a mission, against what odds, and the deck once more. */
  readonly landed: (step: Step, odds: number) => void;
  readonly left: () => void;
  /** Joins the campaign again, whose file is read as it begins (`renewed`), and whether it is on the deck again. */
  readonly rejoin: () => void;
  readonly aboard: () => boolean;
}

/** The longest the way back is held for what the mission paid, seconds. */
const HELD = 6;

export class Expedition {
  readonly route: MissionRoute;
  readonly briefing: Briefing;
  readonly pads: TransmatPads;
  private readonly parts: Parts;
  /** What the mission paid: yet to come, being read, or in the player's file. */
  private pay: 'due' | 'asked' | 'read' = 'due';
  /** The Company whose room the player hears from elsewhere, empty for their own, null while they hear none, and what
   *  they were told of it. */
  private heard: string | null = null;
  private readonly told = new CompanyNews();
  /** The mission the player went on last, and whether they were told what it did for the war. */
  private flown: Start | null = null;
  private counted = false;
  /** Whether a player in no Company has yet to ask their own room for a mission they lost with the page. */
  private asks = true;

  /** Loads the soldiers of a fight's two sides, and the vehicles of both. */
  private readonly armies = ({ ours, theirs }: Sides) =>
    Promise.all([loadArmies([ours, theirs], this.parts.shell.prefs.blood !== false), loadMotors()]);

  constructor(parts: Parts) {
    const { platform, shell, guns, load, squad: room, war } = parts;
    this.parts = parts;
    this.route = new MissionRoute(platform, load);
    this.briefing = new Briefing(
      platform,
      guns,
      () => ({ room, leader: this.gathered ? parts.company()!.flies : null }),
      war,
      ({ at, world, site }, begin) => {
        // Its music is made on the way down.
        this.music(landing(at)?.province);
        shell.resetInput();
        shell.bindings = platform.pad?.pressed ?? [];
        this.route.cross(`Transmitting to ${world}, ${site}.`, () => {
          this.pay = 'due';
          parts.spent();
          const first = begin(this.route, parts.file()).land(parts.options());
          parts.landed(first, first.odds);
        });
      },
      this.armies,
    );
    const open = () => this.briefing.open(shell, this.sets ? parts.landing() : undefined);
    this.pads = new TransmatPads(platform, ARMORY, () => this.bound, this.route, open);
  }

  /** The planet the player goes down to, for its music; or they are off it. */
  private music(province?: Province) {
    this.parts.platform.sound.score({ kind: 'planet', planet: province ? visitTo(province) : null });
  }

  /** Whether where to land is the player's to set: always alone, and in a Company theirs who leads it. */
  private get sets() {
    return !this.gathered || !!this.parts.company()?.leads;
  }
  private get gathered() {
    return !!this.parts.company()?.gathered;
  }

  /** The mission the player's own squad is still on, which they lost with the page that flew it. */
  private get lost(): Start | null {
    const { start = null, seat = null } = (this.heard !== null && this.parts.squad?.rally) || {};
    return seat !== null && start?.seed !== this.flown?.seed ? start : null;
  }

  /** Where the pads lead now. */
  private get bound(): Destination {
    const { landing, squad } = this.parts,
      { lost } = this;
    if (lost) return { ...siteAt(lost.planned.at), joins: true };
    const call = this.heard === null ? null : callOf(squad?.rally ?? null);
    if (call && !call.only) return { world: call.world, site: call.site, joins: true };
    return (this.sets ? landing() : undefined) ?? (this.gathered ? 'company' : undefined);
  }

  /** Whether there is a mission to go to a pad for. */
  get called() {
    return !!this.bound && this.bound !== 'company';
  }

  /** The mission the player is on. */
  get mission() {
    return this.route.mission;
  }

  /** Straight down to a mission the page's address asks for. */
  goTo(place: Place, file: unknown, options: MissionOptions) {
    this.music(place.province);
    const ground = groundOf(place, file);
    if ('conquest' in ground) void this.armies((ground as ConquestGround).conquest.sides);
    const first = this.route.begin(place, file, ground).land(options);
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
    if (!next) this.returns(missed ? 'The mission ended without you.' : 'Leaving the mission.');
    return next;
  }

  /** Each frame, with whether the player is on the deck, where the war is asked after: the room is heard as long as
   *  they are at its pads or on its mission, or in a Company. */
  frame(onDeck: boolean) {
    const { squad, line, war } = this.parts;
    war?.frame(onDeck);
    this.listens();
    squad?.frame();
    // Elsewhere, a room out of reach for a while is nothing to read of.
    line(this.heard === null ? (squad?.line ?? null) : null);
    this.tells();
    if (this.pay !== 'due' || !this.mission || !squad?.paid) return;
    this.pay = 'asked';
    this.parts.rejoin();
  }

  /** Tells the player what their last mission did for the war, once. */
  private tells() {
    const { squad, war, platform } = this.parts,
      { told = null, start = null } = squad?.rally ?? {};
    // Each room numbers its own missions, and draws a seed for each.
    if (this.mission && start && start.seed !== this.flown?.seed) [this.flown, this.counted] = [start, false];
    if (!told || this.counted || told.number !== this.flown?.number) return;
    const { cause } = this.flown.planned;
    this.counted = true;
    war?.stale();
    platform.menus({ kind: 'news', ...toldNews(told, cause, siteAt(told.at).site) });
  }

  /** Hears the Company's room from elsewhere, and says there which landing site the player has set. One in none asks
   *  their own once a page, and hears it as long as a mission of theirs waits there. */
  private listens() {
    const { squad, landing, news } = this.parts;
    if (!squad) return;
    if (this.mission || this.route.state === 'crossing' || this.briefing.active) {
      this.asks &&= !this.mission;
      this.told.forget();
      this.heard = null;
      return;
    }
    if (this.heard === '' && squad.rally && !this.lost) this.asks = false;
    const where = this.gathered || this.asks ? this.parts.where() : null,
      whose = where && (this.gathered ? this.parts.company()!.flies : '');
    if (whose !== this.heard) {
      if (this.heard !== null) squad.leave();
      this.heard = whose;
    }
    if (!where) return;
    const site = this.sets ? landing() : undefined;
    squad.watches(where, site ? this.briefing.flightTo(site) : null);
    const words = this.told.hears(squad.rally, where, !!this.lost);
    if (words) news(words);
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
      home = mission && flown && (company?.below(flown) ?? flown);
    if (!home) return orbit.frame(company?.aboardOf ?? null, prefs.steady, away);
    mission.field.home = home;
    orbit.frame(company && company.flies, prefs.steady, false, { pen: mission.pen, facing: mission.field.facing });
  }

  shown(hidden: boolean) {
    if (hidden) this.briefing.hidden();
  }

  /** Off any mission and out of the briefing at once: another commander is played. */
  stop() {
    this.music();
    this.route.stop();
    this.briefing.leave();
    this.parts.squad?.leave();
    this.heard = null;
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
      due = !!company && (!!this.outcome || (company.names.length === 1 && squad?.state !== 'over'));
    shell.closeMenu();
    // One that has ended is over for the room too, once it has their last turns.
    if (!this.outcome) squad?.returns();
    this.route.cross(
      words,
      () => {
        this.briefing.won += Number(this.outcome === 'out');
        this.route.mission = undefined;
        this.music();
        squad?.leave();
        left();
      },
      (waited) => waited > HELD || (this.pay === 'due' ? !due : this.pay === 'read' && aboard()),
    );
  }
}
