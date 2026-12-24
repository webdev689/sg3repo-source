// The briefing a transmat pad opens: which mission is flown from the landing site the chart has set, how hard it is and
// where on its ground the squad lands. The page shows it (`page/briefingScreen.ts`); the ground is made here, where the
// mission itself is played, so the map is of the very ground they land on.
import { generateRegion, type Region } from '../mission/operations/regions.ts';
import { arrivals } from '../platform/difficulty.ts';
import { groundChart, type GroundChart } from '../mission/operations/groundChart.ts';
import { holdGround, holdWithin, type HoldGround } from '../mission/operations/holdGround.ts';
import { type Landing, landing } from '../mission/operations/landings.ts';
import type { MissionGround } from '../mission/operations/missionGround.ts';
import { sortieGround } from '../mission/operations/sortieGround.ts';
import { campRadius, dropAt, edge, firstDrop, planSortie, type SortiePlan } from '../mission/operations/sortiePlan.ts';
import type { BriefDrop, BriefingChoice, BriefingSaid, BriefMap, Goer, MissionKind } from '../platform/briefing.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import type { Choice } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import type { Place } from './deployment.ts';
import type { ConsoleView } from './galaxyRoute.ts';
import type { Kit } from './menuState.ts';
import type { Shell } from './shell.ts';

type Site = NonNullable<ConsoleView['landing']>;
type Made =
  | { readonly kind: 'open'; readonly level: number; readonly seed: number; readonly plan: SortiePlan }
  | { readonly kind: 'hold'; readonly level: number; readonly seed: number; readonly ground: HoldGround };
type Mapped = Omit<BriefMap, 'picture'>;

/** How far round a walled place its map shows, metres past the mission's edge. */
const rim = 14;
/** Two of the plainest frags and a stack of Medpatches, which every mission lends (`operation.rs`). */
const issue = { frags: 2, patches: 3 };

/** A mission's own seed at a landing site: another each day (UTC), and once one there is won. */
export function missionSeed(site: Pick<Landing, 'seed'>, day: number, won: number) {
  return (Math.imul(site.seed ^ Math.imul(day + 1, 0x9e3779b1), 0x85ebca6b) ^ Math.imul(won + 1, 0xc2b2ae35)) >>> 1;
}

function openMap({ plan, level }: Extract<Made, { kind: 'open' }>): [Mapped, GroundChart] {
  const { ground, parts, centre, camps, jobs, exit } = plan,
    chart = groundChart(ground, ground.within, parts);
  return [
    {
      ...{ kind: 'open', level, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: centre, reach: edge, gates: [], exit, arrival: arrivals[level]! },
      camps: camps.map(({ x, z, size }) => ({ x, z, size, reach: campRadius[size] })),
      jobs: jobs.map((job) => {
        const { task, name, x, z } = job;
        if (task === 'carry') return { task, name, x, z, to: job.to };
        if (task === 'machine') return { task, name, x, z };
        const { nests, size } = camps[job.camp]!;
        return { task, name, x, z, nests: nests.length, size };
      }),
    },
    chart,
  ];
}

function holdMap({ ground, level }: Extract<Made, { kind: 'hold' }>): [Mapped, GroundChart] {
  const { samples, parts, hold, place } = ground,
    chart = groundChart(samples, holdWithin(hold), parts);
  return [
    {
      ...{ kind: 'hold', level, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: { x: place.x, z: place.z }, camps: [], gates: hold.gates, exit: hold.exit },
      reach: Math.max(...hold.gates.map(({ x, z }) => Math.hypot(x - place.x, z - place.z))) + rim,
      jobs: [{ task: 'hold', name: 'Walled place', ...hold.core }],
      arrival: arrivals[level]!,
    },
    chart,
  ];
}

export class Briefing {
  /** Whether the player is at the briefing, on the page's screen. */
  active = false;
  /** How many missions the squad has come back from with the work done, this visit. */
  won = 0;
  private readonly page: Pick<Platform, 'menus' | 'pad'>;
  private readonly guns: Kit['guns'];
  private readonly down: (place: Place, ground: MissionGround, to: Site, squad: readonly Goer[]) => void;
  private readonly today: () => number;
  private site: Site | undefined;
  /** What was last picked, kept from one briefing to the next. */
  private kind: MissionKind = 'open';
  private level = 1;
  private region: { readonly at: string; readonly of: Region } | undefined;
  private made: Made | undefined;
  /** Another mission is wanted than the one made. */
  private asked = false;
  private drop: BriefDrop | undefined;

  constructor(
    page: Pick<Platform, 'menus' | 'pad'>,
    guns: Kit['guns'],
    down: Briefing['down'],
    today = () => Math.floor(Date.now() / 86_400_000),
  ) {
    [this.page, this.guns, this.down, this.today] = [page, guns, down, today];
  }

  private say(said: BriefingSaid | null) {
    this.page.menus({ kind: 'briefing', said });
  }

  open(shell: Shell, site: Site) {
    const { profile } = shell.run!,
      { name, call, soldier } = fieldIdentity(profile),
      gun = this.guns[profile.starter || 'Crimson'],
      fit = profile.armory;
    shell.release();
    [this.active, this.site, this.drop, this.asked] = [true, site, undefined, true];
    this.say({
      open: {
        ...{ world: site.world, site: site.site, kind: this.kind, level: this.level, ...issue },
        gun: { name: gun.name, icon: gun.icon, ...(fit && { fit }) },
        soldier: { name, call, record: soldier },
        ...{ commander: profile.alias, localCrew: shell.localCrew },
        ...{ steady: shell.prefs.steady, touch: shell.touchMode },
      },
    });
  }

  /** The ground of the mission asked for. It holds the thread for a second at most, behind the open briefing. */
  private make(site: Site) {
    const { kind, level } = this,
      land = landing(site.at)!;
    if (kind === 'hold') return { kind, level, seed: land.seed, ground: holdGround(land.province, land.seed, level) };
    if (this.region?.at !== site.at)
      this.region = { at: site.at, of: generateRegion(land.province, land.seed, land.shape) };
    const seed = missionSeed(land, this.today(), this.won);
    return { kind, level, seed, plan: planSortie(this.region.of, seed, level) };
  }

  private show(site: Site) {
    [this.asked, this.made] = [false, undefined];
    try {
      const made = (this.made = this.make(site)),
        [map, chart] = made.kind === 'open' ? openMap(made) : holdMap(made),
        drop = (this.drop =
          made.kind === 'open' ? firstDrop(made.plan) : { ...landed(made.ground), moved: 0, fixed: true });
      createImageBitmap(chart.picture).then(
        // One asked for since has its own map on the way.
        (picture) =>
          this.active && this.made === made ? this.say({ map: { ...map, picture }, drop }) : picture.close(),
        () => this.active && this.say({ failed: 'The map did not load. Choose the mission again.' }),
      );
    } catch {
      this.say({ failed: 'No landing here today. Choose the walled place, or another landing site.' });
    }
  }

  /** Whether the briefing still has the player, who may have left it or gone down among `choices`. */
  holds(shell: Shell, choices: readonly Choice[]): boolean {
    // The button that leaves it does nothing on the deck.
    shell.bindings = this.page.pad?.pressed ?? [];
    let aim: Extract<BriefingChoice, { x: number }> | undefined;
    for (const choice of choices) {
      if (choice.kind !== 'briefing') continue;
      const { asked } = choice,
        open = this.made?.kind === 'open' ? this.made : undefined;
      if (asked.action === 'leave') {
        this.leave();
        shell.handBack();
        return false;
      }
      if (asked.action === 'mission') [this.kind, this.level, this.asked] = [asked.mission, asked.level, true];
      else if (asked.action === 'aim') aim = asked;
      else if (asked.action === 'drop' && open) this.say({ drop: (this.drop = dropAt(open.plan, asked)) });
      else if (asked.action === 'go' && !this.asked && this.made && this.drop) {
        this.descend(this.made, this.drop, asked.squad);
        return false;
      }
    }
    if (this.asked) this.show(this.site!);
    else if (aim && this.made?.kind === 'open') this.say({ aim: dropAt(this.made.plan, aim) });
    return true;
  }

  private descend(made: Made, drop: BriefDrop, squad: readonly Goer[]) {
    const { kind, level, seed } = made,
      site = this.site!,
      { province, shape } = landing(site.at)!;
    this.leave();
    this.down(
      { province, shape, kind, level, seed },
      made.kind === 'open' ? sortieGround(made.plan, seed, drop) : made.ground,
      site,
      squad,
    );
  }

  leave(): void {
    if (this.active) this.say(null);
    this.active = false;
  }
}

const landed = ({ hold: { landing: spot } }: HoldGround) => ({ x: spot.x, z: spot.z, asked: { x: spot.x, z: spot.z } });
