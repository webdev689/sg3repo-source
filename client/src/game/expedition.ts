// The missions the player goes on from the deck: the transmat pads and their briefing, the way down and back, and the
// mission while they are on it, alone or with the Company they are in.
import { ARMORY } from '../mission/arms/sheets.ts';
import type { Profile } from '../mission/run.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { WarLink } from '../net/warLink.ts';
import { siteAt } from '../../../shared/rooms/rally.ts';
import type { Sides } from '../../../shared/war/cause.ts';
import { loadArmies } from '../mission/hostiles/armies.ts';
import { loadMotors } from '../mission/vehicles/motorPool.ts';
import type { ConquestGround } from '../mission/operations/conquestGround.ts';
import type { Platform } from '../platform/platform.ts';
import { missionOf } from '../mission/scene/missionHud.ts';
import type { MissionInput } from '../rules/input.ts';
import type { MissionFile, MissionOptions } from '../rules/mission.ts';
import { Briefing } from './briefing.ts';
import type { DeckCompany } from './deckCompany.ts';
import { groundOf, type Place, type Step } from './deployment.ts';
import { toldWords } from './frontWords.ts';
import type { ConsoleView } from './galaxyRoute.ts';
import type { Kit as Guns } from './menuState.ts';
import { MissionRoute, type Kit } from './missionRoute.ts';
import type { OrbitShips } from './orbitShips.ts';
import type { Shell } from './shell.ts';
import { TransmatPads } from './transmatPads.ts';

interface Parts {
  readonly platform: Platform;
  readonly shell: Shell;
  readonly guns: Guns['guns'];
  readonly load: () => Promise<Kit>;
  /** The player's file, whose soldier goes down where they have no crew. */
  readonly file: () => MissionFile | null;
  readonly options: () => MissionOptions;
  /** The landing site set on the galaxy table's chart. */
  readonly landing: () => ConsoleView['landing'];
  /** The room missions are flown from online, null for a page that plays alone. And whoever leads the Company the
   *  player is in, aboard whose vessel they are; null for one in none. */
  readonly squad: SquadLink | null;
  readonly leader: () => string | null;
  readonly war: WarLink | null;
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
  /** The last mission whose part in the war the player was told of: the room says it again in all it tells. */
  private told = '';

  /** Loads the soldiers of a fight's two sides, and the vehicles of both. */
  private readonly armies = ({ ours, theirs }: Sides) =>
    Promise.all([loadArmies([ours, theirs], this.parts.shell.prefs.blood !== false), loadMotors()]);

  constructor(parts: Parts) {
    const { platform, shell, guns, load, landing, squad: room, leader, war } = parts;
    this.parts = parts;
    this.route = new MissionRoute(platform, load);
    this.briefing = new Briefing(
      platform,
      guns,
      () => ({ room, leader: leader() }),
      war,
      ({ world, site }, begin) => {
        shell.resetInput();
        shell.bindings = platform.pad?.pressed ?? [];
        this.route.cross(`Transmitting to ${world}, ${site}.`, () => {
          this.pay = 'due';
          const first = begin(this.route, parts.file()).land(parts.options());
          parts.landed(first, first.odds);
        });
      },
      this.armies,
    );
    const bound = () => landing() ?? (leader() !== null ? 'company' : undefined);
    this.pads = new TransmatPads(platform, ARMORY, bound, this.route, () => this.briefing.open(shell, landing()));
  }

  /** The mission the player is on. */
  get mission() {
    return this.route.mission;
  }

  /** Straight down to a mission the page's address asks for. */
  goTo(place: Place, file: unknown, options: MissionOptions) {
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
   *  they are at its pads or on its mission. */
  frame(onDeck: boolean) {
    const { squad, line, war } = this.parts;
    war?.frame(onDeck);
    squad?.frame();
    line(squad?.line ?? null);
    this.tells();
    if (this.pay !== 'due' || !this.mission || !squad?.paid) return;
    this.pay = 'asked';
    this.parts.rejoin();
  }

  /** Tells the player what their last mission did for the war, once. */
  private tells() {
    const { squad, war, platform } = this.parts,
      { told = null, start = null } = squad?.rally ?? {};
    const which = told && [told.number, told.at, told.bar].join();
    if (!told || !which || which === this.told) return;
    this.told = which;
    war?.stale();
    const flown = start?.number === told.number ? start.planned.cause : null;
    platform.menus({ kind: 'news', text: toldWords(told, flown, siteAt(told.at).site) });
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
    this.route.stop();
    this.briefing.leave();
    this.parts.squad?.leave();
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
        squad?.leave();
        left();
      },
      (waited) => waited > HELD || (this.pay === 'due' ? !due : this.pay === 'read' && aboard()),
    );
  }
}
