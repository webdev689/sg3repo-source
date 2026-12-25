// The briefing a transmat pad opens: which mission is flown from the landing site the chart has set, how hard it is and
// where on its ground the squad lands. The page shows it (`page/briefingScreen.ts`); the ground is made here, where the
// mission itself is played, so the map is of the very ground they land on. Online the mission is a room's
// (`net/squadLink.ts`), the Company's or, for a player in none, their own: whoever leads there chooses, and the rest
// have the same mission from it.
import { careerOf, hardestAt } from '../../../shared/crew/commanderCareer.ts';
import { type Flight, type Planned, type Rally, siteAt } from '../../../shared/rooms/rally.ts';
import { frontAt, kindsOf } from '../../../shared/war/cause.ts';
import { type Holder, planetOf } from '../../../shared/war/galaxy.ts';
import type { Sides } from '../../../shared/war/cause.ts';
import { perksOf } from '../../../shared/war/perks.ts';
import { arrivals } from '../platform/difficulty.ts';
import { groundChart, type GroundChart } from '../mission/operations/groundChart.ts';
import { landsBy } from '../mission/operations/conquestPlan.ts';
import { letters } from '../platform/postMark.ts';
import { missionNames } from '../platform/warWords.ts';
import { holdWithin } from '../mission/operations/holdGround.ts';
import type { XZ } from '../mission/operations/land.ts';
import { landing } from '../mission/operations/landings.ts';
import { groundFor, survey, type Surveyed } from '../mission/operations/missionAt.ts';
import { campRadius, dropAt, edge, firstDrop } from '../mission/operations/sortiePlan.ts';
import type {
  BriefDrop,
  BriefingChoice,
  BriefingSaid,
  BriefMap,
  BriefWar,
  Goer,
  MissionKind,
} from '../platform/briefing.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { issuedPieces, ordnance } from '../platform/ordnance.ts';
import type { Choice } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { WarLink } from '../net/warLink.ts';
import type { MissionFile } from '../rules/mission.ts';
import { companyOf } from './briefingCompany.ts';
import { drill, type Deployment } from './deployment.ts';
import { frontTitle, holderColor, holderName, sideOf, timeLeft } from './frontWords.ts';
import type { ConsoleView } from './galaxyRoute.ts';
import type { Kit } from './menuState.ts';
import type { MissionRoute } from './missionRoute.ts';
import { together } from './sharedPlay.ts';
import type { Shell } from './shell.ts';

type Site = NonNullable<ConsoleView['landing']>;
type Mapped = Omit<BriefMap, 'picture'>;
type Named = Omit<Planned, 'drop'>;
type Gone = Extract<BriefingChoice, { action: 'go' }>;
/** The room missions are flown from, as the briefing uses it. */
type Room = Pick<SquadLink, 'rally' | 'musters' | 'bound' | 'lands' | 'tick' | 'leave'>;
/** The pads as they are for the player now: the room that holds them, none where the page plays alone, and who leads
 *  the Company they are in, null for one in none. */
export interface Pads {
  readonly room: Room | null;
  readonly leader: string | null;
}
/** Puts the squad down on a mission, with what a mission is played with and the player's file. */
export type Begin = (route: Pick<MissionRoute, 'begin' | 'play'>, file: MissionFile | null) => Deployment;

/** How far round a walled place its map shows, metres past the mission's edge. */
const rim = 14;

function openMap({ plan, level }: Extract<Surveyed, { kind: 'open' }>): [Mapped, GroundChart] {
  const { ground, parts, centre, camps, jobs, exit } = plan,
    chart = groundChart(ground, ground.within, parts),
    places = jobs.flatMap((job) => (job.task === 'nest' ? [] : job.task === 'carry' ? [job, job.to] : [job])),
    holds = ({ x, z }: XZ) => places.some((place) => place.x === x && place.z === z);
  return [
    {
      ...{ kind: 'open', level, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: centre, reach: edge, gates: [], posts: [], exit, arrival: arrivals[level]! },
      camps: camps.map(({ x, z, size }) => ({ x, z, size: holds({ x, z }) ? 'job' : size, reach: campRadius[size] })),
      jobs: jobs.map((job) => {
        if (job.task !== 'nest') return job;
        const { nests, size } = camps[job.camp]!,
          { task, x, z } = job;
        return { task, x, z, nests: nests.length, size };
      }),
    },
    chart,
  ];
}

function conquestMap({ plan, level }: Extract<Surveyed, { kind: 'conquest' }>): [Mapped, GroundChart] {
  const { ground, parts, centre, posts, exit } = plan,
    chart = groundChart(ground, ground.within, parts);
  return [
    {
      ...{ kind: 'conquest', level, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: centre, reach: edge, gates: [], camps: [], jobs: [], exit, arrival: arrivals[level]! },
      posts: posts.map(({ x, z, name, holder }, n) => ({ x, z, name, holder, letter: letters[n]! })),
    },
    chart,
  ];
}

function holdMap({ ground, level }: Extract<Surveyed, { kind: 'hold' }>): [Mapped, GroundChart] {
  const { samples, parts, hold, place } = ground,
    chart = groundChart(samples, holdWithin(hold), parts);
  return [
    {
      ...{ kind: 'hold', level, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: { x: place.x, z: place.z }, camps: [], gates: hold.gates, posts: [], exit: hold.exit },
      reach: Math.max(...hold.gates.map(({ x, z }) => Math.hypot(x - place.x, z - place.z))) + rim,
      jobs: [{ task: 'hold', name: missionNames.hold, ...hold.core }],
      arrival: arrivals[level]!,
    },
    chart,
  ];
}

const same = (one: Named | undefined, other: Named) =>
  !!one &&
  (['at', 'kind', 'level', 'day', 'won'] as const).every((key) => one[key] === other[key]) &&
  // Which side they are on is part of the ground.
  JSON.stringify(one.cause?.sides) === JSON.stringify(other.cause?.sides);

export class Briefing {
  /** Whether the player is at the briefing, on the page's screen. */
  active = false;
  /** How many missions the squad has come back from with the work done, this visit. */
  won = 0;
  private readonly page: Pick<Platform, 'menus' | 'pad'>;
  private readonly guns: Kit['guns'];
  private readonly pads: () => Pads;
  private readonly link: Pick<WarLink, 'war' | 'hour'> | null;
  private readonly down: (to: Site, begin: Begin) => void;
  /** Loads the soldiers of a fight's two sides. */
  private readonly armies: (sides: Sides) => Promise<unknown>;
  private readonly today: () => number;
  private site: Site | undefined;
  /** What was last picked, kept from one briefing to the next. */
  private kind: MissionKind = 'open';
  private level = 1;
  /** The hardest the player's own level opens. */
  private hardest = 1;
  /** The mission the map is of, and what was made of it, nothing where that failed. */
  private named: Named | undefined;
  private made: Surveyed | undefined;
  /** Another mission is wanted than the one made. */
  private asked = false;
  private drop: BriefDrop | undefined;
  /** The point somebody chose to land on; where the squad lands is the nearest it can to that. */
  private chosen: Planned['drop'] = null;
  /** Where the player would land, marked for whoever chooses. */
  private mark: Planned['drop'] = null;
  /** The room while the player is at its pads, what it last said, who the player stands on theirs, and whether they are
   *  ready. */
  private squad: Room | null = null;
  private heard: Rally | null | undefined;
  private goers: readonly Goer[] = [];
  private ready = false;
  private led: boolean | undefined;
  /** Whose Company the pads were opened for, and the war as the page was last told of it. */
  private leader: string | null = null;
  private fought = '';

  constructor(
    page: Pick<Platform, 'menus' | 'pad'>,
    guns: Kit['guns'],
    pads: Briefing['pads'],
    link: Briefing['link'],
    down: Briefing['down'],
    armies: Briefing['armies'],
    today = () => Math.floor(Date.now() / 86_400_000),
  ) {
    [this.page, this.guns, this.pads, this.link] = [page, guns, pads, link];
    [this.down, this.armies, this.today] = [down, armies, today];
  }

  private say(said: BriefingSaid | null) {
    this.page.menus({ kind: 'briefing', said });
  }

  /** Opens it for the landing site set, which in a Company only whoever leads needs. */
  open(shell: Shell, site?: Site) {
    const { profile } = shell.run!,
      { name, call, soldier } = fieldIdentity(profile),
      gun = this.guns[profile.starter || 'Crimson'],
      fit = profile.armory,
      commanderLevel = careerOf(profile.haul?.bank.credits ?? 0).level,
      brought = profile.intro?.brought ?? issuedPieces;
    shell.release();
    this.hardest = hardestAt(commanderLevel);
    this.level = Math.min(this.level, this.hardest);
    [this.active, this.site, this.named, this.asked] = [true, site, undefined, true];
    [this.drop, this.chosen, this.mark, this.led] = [undefined, null, null, undefined];
    const { room, leader } = this.pads(),
      war = this.war(profile.pledge);
    [this.squad, this.leader] = [room, leader];
    [this.heard, this.goers, this.ready] = [undefined, [], false];
    if (site) this.kind = this.flightTo(site).kind;
    this.fought = JSON.stringify(war);
    this.say({
      open: {
        ...{ shared: !!room, ...(war && { war }) },
        ...{ world: site?.world ?? '', site: site?.site ?? '' },
        ...{ kind: this.kind, level: this.level, commanderLevel },
        support: brought.map((id) => ordnance.find((piece) => piece.id === id)!.name),
        gun: { name: gun.name, icon: gun.icon, ...(fit && { fit }) },
        soldier: { name, call, record: soldier },
        ...{ commander: profile.alias, localCrew: shell.localCrew },
        ...{ steady: shell.prefs.steady, touch: shell.touchMode },
      },
    });
    this.stands();
  }

  /** Makes the ground of a mission and shows it, with the landing on it where one is chosen. */
  private show(named: Named) {
    [this.asked, this.named, this.made] = [false, named, undefined];
    try {
      // It holds the thread for a second at most, behind the open briefing.
      const made = (this.made = survey(named)),
        [map, chart] = made.kind === 'open' ? openMap(made) : made.kind === 'hold' ? holdMap(made) : conquestMap(made);
      this.drop = landsAt(made, this.chosen);
      // Nobody goes down to a fight before its soldiers are there to be seen.
      Promise.all([createImageBitmap(chart.picture), made.kind === 'conquest' && this.armies(made.plan.sides)]).then(
        // One asked for since has its own map on the way.
        ([picture]) =>
          this.active && this.made === made
            ? this.say({ map: { ...map, picture }, drop: this.drop! })
            : picture.close(),
        () => this.active && this.say({ failed: 'The map did not load. Choose the mission again.' }),
      );
    } catch {
      this.say({ failed: 'This site has no room for that mission. Choose Defense, or another landing site.' });
    }
  }

  /** Whether the briefing still has the player, who may have left it or gone down among `choices`. */
  holds(shell: Shell, choices: readonly Choice[]): boolean {
    // The button that leaves it does nothing on the deck.
    shell.bindings = this.page.pad?.pressed ?? [];
    const { room, leader } = this.pads();
    if (this.squad !== room || this.leader !== leader) return this.moved(shell);
    this.reports(shell);
    let aim: Extract<BriefingChoice, { x: number }> | undefined,
      told = false;
    for (const choice of choices) {
      if (choice.kind !== 'briefing') continue;
      const { asked } = choice,
        { made } = this;
      if (asked.action === 'leave') return this.gone(shell);
      if (asked.action === 'mission') {
        this.level = Math.min(asked.level, this.hardest);
        [this.kind, this.asked, this.chosen] = [asked.mission, true, null];
        // One that failed is made again.
        [this.named, this.heard, this.ready, told] = [undefined, undefined, false, true];
      } else if (asked.action === 'aim') aim = asked;
      else if (asked.action === 'drop' && made && made.kind !== 'hold' && this.leads) {
        [this.chosen, aim] = [{ x: asked.x, z: asked.z }, undefined];
        this.say({ drop: (this.drop = landsAt(made, this.chosen)) });
        told = true;
      } else if (asked.action === 'mark' && made && made.kind !== 'hold' && !this.leads) {
        const { x, z } = landsAt(made, asked);
        [this.mark, aim, told] = [{ x, z }, undefined, true];
        this.say({ drop: this.drop! });
      } else if (asked.action === 'unmark') [this.mark, told] = [null, true];
      else if (asked.action === 'stand') {
        [this.goers, this.ready] = [asked.squad, asked.ready && !this.squad?.rally?.start];
        told = true;
      } else if (asked.action === 'rejoin' && this.squad?.rally?.start)
        return this.follows(this.squad, this.squad.rally);
      else if (asked.action === 'go' && !this.squad && !this.asked && this.made && this.drop) {
        this.descend(this.made, this.drop, asked);
        return false;
      }
    }
    if (told) this.stands();
    if (this.squad) {
      if (!this.musters(this.squad)) return false;
    } else if (this.asked) {
      const { kind, level, won } = this;
      const sides = kind === 'conquest' ? drill(shell.run!.profile) : null;
      this.show({ at: this.site!.at, kind, level, day: this.today(), won, cause: sides && { front: 0, sides } });
    }
    if (aim && this.made && this.made.kind !== 'hold') this.say({ aim: landsAt(this.made, aim) });
    return true;
  }

  /** What the war has for the landing site and a commander of `pledge`, or for the Company's; undefined before it is
   *  known, and for a page that plays alone. */
  private war(pledge: MissionFile['pledge']): BriefWar | undefined {
    const { site, link } = this,
      war = link?.war;
    if (!war) return undefined;
    const all = this.squad?.rally?.commanders.map((each) => each.pledge) ?? [pledge],
      front = site && frontAt(war, site.at),
      own = front && sideOf(front, all[0] ?? null);
    const side = (holder: Holder, which: 'attack' | 'defend') => ({
      ...{ name: holder === null && which === 'attack' ? 'You' : holderName(holder) },
      ...{ color: holderColor(holder), own: own === which },
    });
    return {
      perks: perksOf(war, all),
      front: front
        ? {
            ...{ kinds: kindsOf(front), title: frontTitle(front, war.axis?.planet === planetOf(site.at)?.id) },
            ...{ sides: [side(front.attacker, 'attack'), side(front.defender, 'defend')], bar: front.bar },
            left: front.ends === null ? null : timeLeft(front.ends - link.hour),
          }
        : null,
    };
  }

  /** Tells the page how the front goes, as it changes. */
  private reports(shell: Shell) {
    const war = this.war(shell.run!.profile.pledge),
      now = JSON.stringify(war);
    if (now === this.fought) return;
    this.fought = now;
    if (war) this.say({ war });
  }

  /** Whether the mission is the player's to choose: always alone, and in a Company theirs who leads it. */
  private get leads() {
    const { squad } = this,
      rally = squad?.rally;
    return !squad || (!!rally?.led && rally.commanders[0]?.player === rally.player);
  }

  /** The mission the player would go on from `site`: as they last picked it, or as its front has it. */
  flightTo({ at }: Pick<Site, 'at'>): Flight {
    const front = this.link?.war && frontAt(this.link.war, at),
      kinds: readonly MissionKind[] = front ? kindsOf(front) : [this.kind];
    return { at, kind: kinds.includes(this.kind) ? this.kind : kinds[0]!, level: this.level, drop: null };
  }

  /** Tells the room who stands on the player's pads, and, of whoever leads, the mission they choose. */
  private stands() {
    const { squad, site, chosen: drop, mark, ready, goers } = this,
      chooses = site && (!squad?.rally || this.leads);
    squad?.musters({
      ...{ ready, squad: goers.map(({ record }) => record.id), mark },
      flight: chooses ? { ...this.flightTo(site), drop } : null,
    });
  }

  /** Goes by what the room says; false once the player is on their way down with the rest. */
  private musters(squad: Room): boolean {
    const { rally } = squad;
    if (rally === this.heard) return true;
    this.heard = rally;
    const planned = rally?.planned,
      { leads, site } = this;
    if (rally && this.led !== leads) {
      this.led = leads;
      if (leads) {
        // Whoever leads marks nothing: they land the squad. One who comes to it has the mission there was, no harder
        // than their own level opens.
        this.mark = null;
        this.level = Math.min(this.level, this.hardest);
      }
      this.stands();
    }
    // What whoever leads has just picked is shown once the room has it, as the rest are told of it.
    const mine = { at: site?.at, kind: this.kind, level: this.level };
    const picking =
      leads && this.asked && !!site && (['at', 'kind', 'level'] as const).some((key) => planned?.[key] !== mine[key]);
    const another = !!planned && !picking && !same(this.named, planned);
    // Nobody is held to a mission they have not seen.
    const unseen = this.ready && another && !!this.named;
    const stale = another && !!this.mark;
    if (unseen || stale || (this.ready && rally?.refused)) {
      this.ready &&= !unseen && !rally?.refused;
      if (stale) this.mark = null;
      this.stands();
    }
    if (rally?.start && rally.seat !== null && this.ready) return this.follows(squad, rally);
    // A player's own pads have nobody to wait for: until it has a mission, the room has yet to hear what they chose.
    const told = this.leader !== null || planned || rally?.start || rally?.refused ? rally : null;
    this.say({ company: companyOf(told, this.ready, unseen) });
    if (!planned || picking) return true;
    const moved = !leads && JSON.stringify(planned.drop) !== JSON.stringify(this.chosen);
    // The rest go by the mission as it is, and one of them who comes to lead goes on from it.
    if (!leads)
      [this.site, this.kind, this.level, this.chosen] = [siteAt(planned.at), planned.kind, planned.level, planned.drop];
    if (another) this.show(planned);
    else if (moved && this.made && this.made.kind !== 'hold')
      this.say({ drop: (this.drop = landsAt(this.made, this.chosen)) });
    return true;
  }

  private descend(made: Surveyed, drop: BriefDrop, { squad, supplies }: Pick<Gone, 'squad' | 'supplies'>) {
    const { kind, level, seed } = made,
      site = this.site!,
      { province, shape } = landing(site.at)!;
    this.leave();
    this.down(site, (route, file) =>
      route.begin(
        { province, shape, kind, level, seed },
        file && { ...file, supplies },
        groundFor(made, drop.asked),
        squad,
      ),
    );
  }

  /** Down with the Company, or after it, to the mission its room has begun. */
  private follows(squad: Room, { start, seat }: Rally): false {
    const { planned } = start!,
      made = this.made && same(this.named, planned) ? this.made : undefined;
    if (planned.kind === 'conquest') void this.armies(planned.cause!.sides!).catch(() => undefined);
    squad.bound(start!);
    this.squad = null;
    this.leave();
    this.down(siteAt(planned.at), (route, file) =>
      route.play(
        (_rules, shared) => together(squad, shared!, start!, seat!, file),
        groundFor(made ?? survey(planned), planned.drop),
      ),
    );
    return false;
  }

  /** The player has joined a Company or left theirs: the pads are others. */
  private moved(shell: Shell): boolean {
    const { site, led } = this;
    this.leave();
    // A site their leader set is not one their own vessel is at.
    if (this.pads().leader === null && (!site || led === false)) return this.gone(shell);
    this.open(shell, site);
    return true;
  }

  /** Nobody goes down while they look away. */
  hidden() {
    if (!this.ready) return;
    this.ready = false;
    this.stands();
  }

  private gone(shell: Shell): false {
    this.leave();
    shell.handBack();
    return false;
  }

  leave(): void {
    if (this.active) this.say(null);
    this.squad?.leave();
    [this.active, this.squad] = [false, null];
  }
}

/** Where a squad lands that asked for a point, or for none. A walled place has a landing of its own, by its machine,
 *  and in a fight for posts they land by one their side has. */
function landsAt(made: Surveyed, asked: Planned['drop']): BriefDrop {
  if (made.kind === 'open') return asked ? dropAt(made.plan, asked) : firstDrop(made.plan);
  if (made.kind === 'hold') {
    const { x, z } = made.ground.hold.landing;
    return { x, z, asked: { x, z }, moved: 0, fixed: true };
  }
  const { x, z, post } = landsBy(made.plan, asked),
    moved = asked ? Math.hypot(asked.x - x, asked.z - z) : 0;
  return { x, z, post, asked: asked ?? { x, z }, moved, why: 'You land by a post your side holds' };
}
