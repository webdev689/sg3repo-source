// A mission planned at the galaxy console, over its chart: which one is flown from the region in view, how hard it is,
// where on its ground the squad lands and who goes. The page shows it (`page/briefingScreen.ts`); the ground is made
// here, where the mission itself is played, so the map is of the very ground they land on. Once it is all locked in,
// the transmat pads are open to it (`departure.ts`). Online the mission is a room's (`net/squadLink.ts`), the
// Company's or, for a player in none, their own: whoever leads there chooses, and the rest have the same mission from
// it.
import type { Lead } from '../../../shared/commanders.ts';
import { careerOf, hardestAt } from '../../../shared/crew/commanderCareer.ts';
import {
  type Flight,
  type Planned,
  type Rally,
  type Say,
  sameAssignment,
  sameField,
  siteAt,
} from '../../../shared/rooms/rally.ts';
import { frontAt, kindsOf } from '../../../shared/war/cause.ts';
import { type Holder, planetOf } from '../../../shared/war/galaxy.ts';
import { perksOf } from '../../../shared/war/perks.ts';
import { survey, type Surveyed } from '../mission/operations/missionAt.ts';
import type { BriefDrop, BriefingChoice, BriefingSaid, BriefWar, MissionKind } from '../platform/briefing.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { issuedPieces, ordnance } from '../platform/ordnance.ts';
import type { Choice } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { WarLink } from '../net/warLink.ts';
import type { MissionFile } from '../rules/mission.ts';
import { companyOf } from './briefingCompany.ts';
import { landsAt, mapOf } from './briefMaps.ts';
import { drill } from './deployment.ts';
import { frontTitle, holderColor, holderName, sideOf, timeLeft } from './frontWords.ts';
import type { GalaxyRoute } from './galaxyRoute.ts';
import type { Kit } from './menuState.ts';
import { type Forces, forcesOf, type Locked, type Named, type Own, same, type Site } from './missionPlan.ts';
import type { Shell } from './shell.ts';

/** The room missions are flown from, as planning one uses it. */
type Room = Pick<SquadLink, 'rally' | 'musters' | 'leave'>;
/** The pads as they are for the player now: the room that holds them, none where the page plays alone, who leads the
 *  Company they are in, null for one in none, and whether the mission is theirs to choose. */
export interface Pads<Held = Room> {
  readonly room: Held | null;
  readonly leader: string | null;
  readonly leads: boolean;
}
/** The galaxy console's chart, which keeps the landing site locked in. */
type Chart = Pick<GalaxyRoute, 'landing' | 'settle' | 'shut'>;
type Asked<Action extends BriefingChoice['action']> = Extract<BriefingChoice, { action: Action }>;

export class Briefing {
  /** Whether a mission is being planned, on the page's screen. */
  active = false;
  /** How many missions the squad has come back from with the work done, this visit. */
  won = 0;
  private readonly page: Pick<Platform, 'menus' | 'pad'>;
  private readonly guns: Kit['guns'];
  private readonly pads: () => Pads;
  private readonly link: Pick<WarLink, 'war' | 'hour'> | null;
  private readonly chart: Chart;
  /** Loads the soldiers the squad will meet. */
  private readonly armies: (forces: Forces) => Promise<unknown>;
  private readonly today: () => number;
  private site: Site | undefined;
  /** What was last picked, kept from one plan to the next. */
  private kind: MissionKind = 'open';
  private level = 1;
  /** The hardest the player's own level opens. */
  private hardest = 1;
  /** The mission the map is of, and what was made of it, nothing where that failed. */
  private named: Named | undefined;
  private made: Surveyed | undefined;
  /** Even a reused survey has a new map request on each visit. Only a fully displayed map can be locked. */
  private picture = 0;
  private shown = false;
  /** Another mission is wanted than the one made. */
  private asked = false;
  private drop: BriefDrop | undefined;
  /** The point somebody chose to land on; where the squad lands is the nearest it can to that. */
  private chosen: Planned['drop'] = null;
  /** Where the player would land, marked for whoever chooses. */
  private mark: Planned['drop'] = null;
  /** What the player last locked in, which stands for as long as the chart keeps its landing site, and what they set
   *  for the mission of whoever leads them. */
  private kept: Locked | undefined;
  private own: Own | undefined;
  /** What the AI commander who leads the player's party plans, for a player who has locked in nothing of their own. */
  orders: Lead | undefined;
  /** The room while a mission is planned, what it last said, and who stands on the player's pads, by id. */
  private squad: Room | null = null;
  private heard: Rally | null | undefined;
  private goers: readonly string[] = [];
  private led: boolean | undefined;
  /** Whose Company it is planned in, and the war as the page was last told of it. */
  private leader: string | null = null;
  private fought = '';

  constructor(
    page: Pick<Platform, 'menus' | 'pad'>,
    guns: Kit['guns'],
    pads: Briefing['pads'],
    link: Briefing['link'],
    chart: Chart,
    armies: Briefing['armies'],
    today = () => Math.floor(Date.now() / 86_400_000),
  ) {
    [this.page, this.guns, this.pads, this.link] = [page, guns, pads, link];
    [this.chart, this.armies, this.today] = [chart, armies, today];
  }

  private say(said: BriefingSaid | null) {
    this.page.menus({ kind: 'briefing', said });
  }

  /** The mission the player has locked in. */
  get locked(): Locked | undefined {
    const { kept, chart } = this;
    return kept && chart.landing?.at === kept.site.at ? kept : undefined;
  }

  /** The same, where it is at the landing site being planned: another one only looked at has nothing of it. */
  private get lockedHere(): Locked | undefined {
    const { locked, site } = this;
    return locked?.site.at === site?.at ? locked : undefined;
  }

  /** Nothing is locked in any more, and the pads are shut. */
  unlock() {
    this.kept = undefined;
    if (this.chart.landing) this.chart.settle();
  }

  /** What the player says of a mission once they are done planning it: the one they locked in, or who they take on the
   *  one whoever leads chose, and where they would land. */
  tells(rally: Rally | null): Pick<Say, 'flight' | 'locked' | 'squad' | 'mark'> {
    const { locked, own, orders } = this,
      planned = rally?.planned;
    if (locked) return { flight: locked.flight, locked: true, squad: locked.squad, mark: null };
    if (orders) {
      const { at, kind, level, ready } = orders;
      return { flight: { at, kind, level, drop: null }, locked: ready, squad: [], mark: null };
    }
    const squad = own && planned && sameAssignment(own.named, planned) ? own.squad : [];
    const mark = own && planned && sameField(own.named, planned) ? own.mark : null;
    return { flight: null, locked: false, squad, mark };
  }

  /** Plans the mission at `site`, the region in view on the chart. */
  open(shell: Shell, site: Site) {
    const { profile } = shell.run!,
      { name, call, soldier } = fieldIdentity(profile),
      gun = this.guns[profile.starter || 'Crimson'],
      fit = profile.armory,
      commanderLevel = careerOf(profile.haul?.bank.credits ?? 0).level,
      brought = profile.intro?.brought ?? issuedPieces,
      { room, leader } = this.pads();
    shell.release();
    this.hardest = hardestAt(commanderLevel);
    this.level = Math.min(this.level, this.hardest);
    this.picture++;
    this.shown = false;
    [this.active, this.site, this.asked, this.led] = [true, site, true, undefined];
    [this.squad, this.leader, this.heard, this.goers] = [room, leader, undefined, []];
    // One locked in there is gone on from.
    const from = this.lockedHere;
    [this.named, this.made, this.drop] = [from?.named, from?.made, from?.drop];
    [this.chosen, this.mark] = [from?.flight.drop ?? null, null];
    if (from) [this.kind, this.level] = [from.flight.kind, from.flight.level];
    else this.kind = this.flightTo(site).kind;
    const war = this.war(profile.pledge);
    this.fought = JSON.stringify(war);
    this.say({
      open: {
        ...{ shared: !!room, leads: this.leads, ...(war && { war }) },
        ...{ world: site.world, site: site.site, kind: this.kind, level: this.level, commanderLevel },
        ...{ locked: !!from, squad: from?.squad ?? this.own?.squad ?? [] },
        support: brought.map((id) => ordnance.find((piece) => piece.id === id)!.name),
        gun: { name: gun.name, icon: gun.icon, ...(fit && { fit }) },
        soldier: { name, call, record: soldier },
        ...{ commander: profile.alias, localCrew: shell.localCrew },
        ...{ steady: shell.prefs.steady, touch: shell.touchMode, reduced: shell.prefs.story },
      },
    });
    this.stands();
  }

  /** Makes the ground of a mission and shows it, with the landing on it where one is chosen. */
  private async show(named: Named) {
    const request = ++this.picture,
      before = this.made && same(this.named, named) ? this.made : undefined;
    this.shown = false;
    [this.asked, this.named, this.made, this.drop] = [false, named, undefined, undefined];
    try {
      // It holds the thread for a second or a few, behind the open screen.
      const made = before ?? survey(named),
        [map, chart] = mapOf(made);
      // Publish the ground, map and landing together. The Company can change the drop while the armies load.
      const troops = made.kind === 'expedition' ? undefined : this.armies(forcesOf(made));
      const [image, army] = await Promise.allSettled([createImageBitmap(chart.picture), troops]);
      const current = this.active && request === this.picture;
      if (!current || image.status === 'rejected' || army.status === 'rejected') {
        if (image.status === 'fulfilled') image.value.close();
        const words = this.leads
          ? 'The map did not load. Choose the mission again.'
          : 'The map did not load. Go back and view the mission again.';
        if (current) this.say({ failed: words });
        return;
      }
      this.drop = landsAt(made, this.chosen);
      [this.made, this.shown] = [made, true];
      this.say({ map: { ...map, picture: image.value }, drop: this.drop });
    } catch {
      const war = this.link?.war,
        front = war && frontAt(war, named.at),
        defense = named.kind !== 'hold' && (!war || (!!front && kindsOf(front).includes('hold'))),
        chooses = defense ? 'Choose Defense, or another landing site.' : 'Choose another landing site.',
        next = this.leads ? chooses : 'Wait for your leader to choose another.';
      this.say({ failed: `This site has no room for that mission. ${next}` });
    }
  }

  /** Whether the mission is still being planned, which the player may have left or locked in among `choices`. */
  holds(shell: Shell, choices: readonly Choice[]): boolean {
    // The button that leaves it does nothing on the chart.
    shell.bindings = this.page.pad?.pressed ?? [];
    const { room, leader } = this.pads();
    if (this.squad !== room || this.leader !== leader) return this.moved(shell);
    this.reports(shell);
    let aim: Asked<'aim' | 'drop' | 'mark'> | undefined,
      told = false;
    for (const choice of choices) {
      if (choice.kind !== 'briefing') continue;
      const { asked } = choice,
        { made } = this;
      if (asked.action === 'leave') return this.leave();
      if (asked.action === 'lock') {
        this.stood(asked.squad);
        if (this.locks(shell)) return false;
      } else if (asked.action === 'mission') {
        this.unlock();
        this.picture++;
        this.shown = false;
        this.level = Math.min(asked.level, this.hardest);
        [this.kind, this.asked, this.chosen] = [asked.mission, true, null];
        // One that failed is made again.
        this.made = undefined;
        [this.named, this.heard, told] = [undefined, undefined, true];
      } else if (asked.action === 'aim') aim = asked;
      else if (asked.action === 'drop' && made && 'plan' in made && this.leads) {
        this.unlock();
        [this.chosen, aim] = [{ x: asked.x, z: asked.z }, undefined];
        this.say({ drop: (this.drop = landsAt(made, this.chosen)) });
        told = true;
      } else if (asked.action === 'mark' && made && 'plan' in made && !this.leads) {
        const { x, z } = landsAt(made, asked);
        [this.mark, aim, told] = [{ x, z }, undefined, true];
        this.say({ drop: this.drop! });
      } else if (asked.action === 'unmark') [this.mark, told] = [null, true];
      else if (asked.action === 'stand') told = this.stood(asked.squad) || told;
    }
    if (told) this.stands();
    if (this.squad) this.musters(this.squad);
    else if (this.asked) {
      const { kind, level, won } = this;
      const sides = kind === 'conquest' ? drill(shell.run!.profile) : null;
      void this.show({ at: this.site!.at, kind, level, day: this.today(), won, cause: sides && { front: 0, sides } });
    }
    if (aim && this.made && 'plan' in this.made) this.say({ aim: landsAt(this.made, aim) });
    return true;
  }

  /** Others stand on the player's pads than did: what whoever leads had locked in was with those. */
  private stood(squad: readonly string[]): boolean {
    if (squad.join() === this.goers.join()) return false;
    this.goers = squad;
    if (this.lockedHere && this.lockedHere.squad.join() !== squad.join()) this.unlock();
    return true;
  }

  /** Everything is decided: the pads are open to it, or, for one who leads nobody, once whoever leads has said the
   *  same. Whether it could be. */
  private locks(shell: Shell): boolean {
    const { site, named, made, drop, chosen, squad, goers, mark, leads } = this,
      rally = squad?.rally;
    if (!this.shown || this.asked || !site || !named || !made || !drop) return false;
    if (squad && (!rally?.planned || rally.refused || !same(named, rally.planned))) return false;
    if (leads) {
      const flight: Flight = { at: named.at, kind: named.kind, level: named.level, drop: chosen };
      this.kept = { site, named, made, drop, flight, squad: goers };
      this.chart.settle(site);
    } else this.own = { named, squad: goers, mark };
    this.stands();
    this.leave();
    const open = leads || !!rally?.locked;
    this.chart.shut(
      shell,
      `${leads ? `Locked in: ${site.site}, ${site.world}.` : 'Your squad is set.'}${open ? ' Go to a transmat pad.' : ''}`,
    );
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
    const rally = this.squad?.rally;
    return rally ? !!rally.commanders.find(({ player }) => player === rally.player)?.leads : this.pads().leads;
  }

  /** The mission the player would go on from `site`: as they last picked it, or as its front has it. */
  private flightTo({ at }: Pick<Site, 'at'>): Flight {
    const front = this.link?.war && frontAt(this.link.war, at),
      kinds: readonly MissionKind[] = front ? kindsOf(front) : [this.kind];
    return { at, kind: kinds.includes(this.kind) ? this.kind : kinds[0]!, level: this.level, drop: null };
  }

  /** Tells the room who stands on the player's pads, and, of whoever leads, the mission they choose. */
  private stands() {
    const { squad, site, chosen: drop, mark, goers, leads } = this;
    squad?.musters('console', {
      ...{ locked: leads && !!this.lockedHere, ready: false, squad: goers, mark },
      flight: leads && site ? { ...this.flightTo(site), drop } : null,
    });
  }

  /** Goes by what the room says of the mission. */
  private musters(squad: Room): void {
    const { rally } = squad;
    if (rally === this.heard) return;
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
    const another = !!planned && !picking && (this.asked || !same(this.named, planned));
    // A mark is of the ground it was made on.
    if (another && this.mark && !sameField(this.named, planned)) {
      this.mark = null;
      this.stands();
    }
    const locked = this.lockedHere;
    if (locked && (rally?.refused || (planned && !picking && !sameAssignment(locked.named, planned)))) {
      this.unlock();
      this.stands();
    }
    // A player's own pads have nobody to wait for: until it has a mission, the room has yet to hear what they chose.
    const told = this.leader !== null || planned || rally?.start || rally?.refused ? rally : null;
    this.say({ company: companyOf(told) });
    if (!planned || picking) return;
    const moved = !leads && JSON.stringify(planned.drop) !== JSON.stringify(this.chosen);
    // The rest go by the mission as it is, and one of them who comes to lead goes on from it.
    if (!leads)
      [this.site, this.kind, this.level, this.chosen] = [siteAt(planned.at), planned.kind, planned.level, planned.drop];
    if (another) void this.show(planned);
    else if (moved && this.made && 'plan' in this.made)
      this.say({ drop: (this.drop = landsAt(this.made, this.chosen)) });
  }

  /** The player has joined a Company or left theirs, and with it, it may be, the vessel whose chart this is. */
  private moved(shell: Shell): boolean {
    const { site, led } = this;
    this.squad?.leave();
    this.leave();
    // A site their leader set is not one their own vessel is at.
    if (!site || led === false || !this.pads().leads) return false;
    this.open(shell, site);
    return true;
  }

  /** Off the screen, for the chart it was opened over. */
  leave(): false {
    if (this.active) this.say(null);
    this.picture++;
    [this.active, this.squad] = [false, null];
    return false;
  }
}
