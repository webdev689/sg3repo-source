// The missions the player goes on from the deck: the transmat pads and their briefing, the way down and back, and the
// mission while they are on it, alone or with the Company they are in.
import { careerOf } from '../../../shared/crew/commanderCareer.ts';
import { ARMORY } from '../mission/arms/sheets.ts';
import type { Profile } from '../mission/run.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { Platform } from '../platform/platform.ts';
import { vesselName } from '../platform/vesselName.ts';
import type { MissionFile, MissionInput, MissionOptions } from '../rules/mission.ts';
import { Briefing } from './briefing.ts';
import type { DeckCompany } from './deckCompany.ts';
import type { Place, Step } from './deployment.ts';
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
  /** The Company's room, and whether the player is in a Company now, aboard its leader's vessel. */
  readonly squad: SquadLink | null;
  readonly gathered: () => boolean;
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

  constructor(parts: Parts) {
    const { platform, shell, guns, load, landing, gathered } = parts;
    this.parts = parts;
    const squad = () => (gathered() ? parts.squad : null);
    this.route = new MissionRoute(platform, load);
    this.briefing = new Briefing(platform, guns, squad, ({ world, site }, begin) => {
      shell.resetInput();
      shell.bindings = platform.pad?.pressed ?? [];
      this.route.cross(`Transmitting to ${world}, ${site}.`, () => {
        const first = begin(this.route, parts.file()).land(parts.options());
        parts.landed(first, first.odds);
      });
    });
    const bound = () => landing() ?? (squad() ? 'company' : undefined);
    this.pads = new TransmatPads(platform, ARMORY, bound, this.route, () => this.briefing.open(shell, landing()));
  }

  /** The mission the player is on. */
  get mission() {
    return this.route.mission;
  }

  /** Straight down to a mission the page's address asks for. */
  goTo(place: Place, file: unknown, options: MissionOptions) {
    const first = this.route.begin(place, file).land(options);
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

  /** Each frame: the Company's room is heard as long as the player is at its pads or on its mission. */
  frame() {
    const { squad, line } = this.parts;
    squad?.frame();
    line(squad?.line ?? null);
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
    return (run?.sortie ?? run?.hold)?.outcome;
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
