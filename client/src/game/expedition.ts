// The missions the player goes on from the deck: the transmat pads and their briefing, the way down and back, and the
// mission while they are on it, alone or with the Company they are in.
import { careerOf } from '../../../shared/crew/commanderCareer.ts';
import { ARMORY } from '../mission/arms/sheets.ts';
import type { Profile } from '../mission/run.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { WarLink } from '../net/warLink.ts';
import type { Told } from '../../../shared/rooms/rally.ts';
import type { Sides } from '../../../shared/war/cause.ts';
import { loadArmies } from '../mission/hostiles/armies.ts';
import { loadMotors } from '../mission/vehicles/motorPool.ts';
import type { ConquestGround } from '../mission/operations/conquestGround.ts';
import type { Platform } from '../platform/platform.ts';
import { siteAt } from '../mission/operations/landings.ts';
import { missionOf } from '../mission/scene/missionHud.ts';
import { vesselName } from '../platform/vesselName.ts';
import type { MissionFile, MissionInput, MissionOptions } from '../rules/mission.ts';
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
  /** The room every mission is flown in, a player in no Company by themselves; null for a page that plays alone. And
   *  whoever leads the Company they are in, aboard whose vessel they are; null for one in none. */
  readonly squad: SquadLink | null;
  readonly leader: () => string | null;
  readonly war: WarLink | null;
  /** What the player reads of that room. */
  readonly line: (line: SquadLink['line']) => void;
  /** The first of a mission, against what odds, and the deck once more. */
  readonly landed: (step: Step, odds: number) => void;
  readonly left: () => void;
}

export class Expedition {
  readonly route: MissionRoute;
  readonly briefing: Briefing;
  readonly pads: TransmatPads;
  private readonly parts: Parts;
  /** The last mission whose part in the war the player was told of. */
  private told: Told | null = null;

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
    if (!mission || this.route.state === 'crossing') return undefined;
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
    const { told = null, start = null } = squad?.rally ?? {};
    if (!told || told === this.told) return;
    this.told = told;
    this.parts.war?.stale();
    const flown = start?.number === told.number ? start.planned.cause : null;
    this.parts.platform.menus({ kind: 'news', text: toldWords(told, flown, siteAt(told.at).site) });
  }

  /** Each frame: the vessels in `orbit`, over the mission the player is on, in the sky they came down from aboard
   *  `flown`, or in the deck's windows. */
  vessels(orbit: OrbitShips, company: DeckCompany | null, flown: Profile | null, away: boolean) {
    const { mission } = this,
      { prefs } = this.parts.shell,
      home = mission && flown && (company?.below(flown) ?? flown);
    if (!home) return orbit.frame(company?.aboardOf ?? null, prefs.steady, away);
    const { livery = 0, modules = 0 } = home.intro ?? {},
      ship = { vessel: vesselName(home.intro), livery, modules, pledge: home.pledge ?? null };
    orbit.frame(company && company.flies, prefs.steady, false, {
      pen: mission.pen,
      ...{ facing: mission.field.facing, ship, level: careerOf(flown.haul?.bank?.credits ?? 0).level },
    });
  }

  shown(hidden: boolean) {
    if (hidden) this.briefing.hidden(this.parts.shell);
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
    this.parts.shell.closeMenu();
    this.route.cross(words, () => {
      this.briefing.won += Number(this.outcome === 'out');
      this.route.mission = undefined;
      this.parts.squad?.leave();
      this.parts.left();
    });
  }
}
