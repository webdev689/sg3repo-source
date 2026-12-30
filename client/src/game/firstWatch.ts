// First Watch observes real interactions. Only the local guide record belongs to it.
import { districts } from '../../../shared/crew/districts.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { counters } from '../../../shared/crew/market.ts';
import { atelierClerk } from '../platform/marketSigns.ts';
import type { Platform } from '../platform/platform.ts';
import type { Choice, Menu, Paused, Prefs } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';
import type { HomeFrame } from './homeInput.ts';
import type { Shell } from './shell.ts';
import type { GalaxyRoute } from './galaxyRoute.ts';
import type { ChartState } from './conquestTypes.ts';
import type { Commander } from './deckStation.ts';
import { departuresTarget, shopTarget, landingAnnouncement, type CityHud } from './courtDirectory.ts';
import { deckBearing, stationHint, type WatchStation } from './watchDeck.ts';
import { watchChart } from './watchChart.ts';

const stages = [
  'directory',
  'supplies',
  'envoy',
  'departures',
  'board',
  'crew',
  'range',
  'operations',
  'map',
  'intel',
] as const;
type Task = (typeof stages)[number];
const noCrew: Task[] = stages.filter((stage) => stage !== 'crew');
const noShip: Task[] = stages.filter((stage) => stage !== 'operations' && stage !== 'range');
const basic: Task[] = noShip.filter((stage) => stage !== 'crew');
type Stage = Task | 'welcome' | 'skipped' | 'complete';
const known = new Set<string>([...stages, 'welcome', 'skipped', 'complete']);
const market = shopTarget('atelier');
type Mode = Pick<HomeFrame, 'touch' | 'padMode'>;
type Action = NonNullable<Paused['firstWatch']>;
type DeckVisit = {
  berth?: string;
  crew?: boolean;
  operations?: boolean;
  chart?: ChartState | undefined;
  guest?: boolean;
  assigned?: boolean;
  briefing?: boolean;
  mode?: Mode;
  actor?: Commander;
};
export interface Objective {
  step: number;
  total: number;
  title: string;
  hint: string;
  detail: string;
}

export class FirstWatch {
  private readonly platform: Pick<Platform, 'store' | 'menus'>;
  private readonly slot: () => number;
  private owner = '';
  private commander: { slot: number; alias: string; seed: number | undefined } | undefined;
  private generation = 0;
  private task: Stage | undefined;
  private stopped = false;
  private loaded = false;
  private pendingWelcome = false;
  private faction = -1;
  private vessel = false;
  private berth = '';
  private guest = false;
  private assigned = false;
  private actor: Commander | undefined;
  private scouted: { chart: ChartState; world: ChartState['world'] } | undefined;
  private last = '';
  private showing = false;
  private prefs?: Prefs;

  constructor(platform: Pick<Platform, 'store' | 'menus'>, slot: () => number) {
    this.platform = platform;
    this.slot = slot;
  }

  private owns(profile: MissionFile) {
    const old = this.commander;
    return !!old && old.slot === this.slot() && old.alias === profile.alias && old.seed === profile.intro?.seed;
  }

  /** The meeting saves Orbit before the flight. Old orbit saves can opt in from Settings. */
  follow(profile: MissionFile, firstFlight = false) {
    if (profile.practice || profile.drill || !profile.cleared) {
      if (this.commander) {
        this.leave();
        this.commander = undefined;
        this.task = undefined;
        this.loaded = false;
        this.generation++;
      }
      return;
    }
    const { alias, pledge } = profile;
    this.faction = pledge ? factions.indexOf(pledge) : -1;
    this.vessel = !!profile.intro;
    // The meeting checkpoint and the flight can arrive in either order while the same read is pending.
    if (this.owns(profile)) {
      if (firstFlight && !this.task) {
        if (this.loaded) this.advance('welcome');
        else this.pendingWelcome = true;
      }
      return;
    }
    this.leave();
    const slot = this.slot(),
      seed = profile.intro?.seed;
    this.commander = { slot, alias, seed };
    const key = JSON.stringify(['first-watch', slot, alias, seed]);
    this.owner = key;
    this.task = undefined;
    this.loaded = this.stopped = false;
    this.pendingWelcome = firstFlight;
    this.berth = '';
    const request = ++this.generation;
    void this.platform.store.read(key).then((value) => {
      if (request !== this.generation) return;
      this.loaded = true;
      if (typeof value === 'string' && known.has(value)) this.task = value as Stage;
      else if (typeof value === 'string' && value.startsWith('paused/') && stages.includes(value.slice(7) as Task)) {
        this.task = value.slice(7) as Task;
        this.stopped = true;
      } else if (this.pendingWelcome) this.advance('welcome');
      this.pendingWelcome = false;
    });
  }

  private advance(task: Stage, stopped = false) {
    this.task = task;
    this.stopped = stopped;
    this.last = '';
    void this.platform.store.keep(this.owner, stopped ? 'paused/' + task : task);
  }

  get active() {
    return (
      !this.stopped &&
      this.task !== undefined &&
      this.task !== 'skipped' &&
      this.task !== 'complete' &&
      this.task !== 'welcome'
    );
  }

  get modal() {
    return this.showing;
  }

  private action(profile: MissionFile): Action | undefined {
    if (!this.loaded || !this.owns(profile) || profile.practice || profile.drill || !profile.cleared || this.showing)
      return;
    if (this.stopped) return 'resume';
    if (this.active) return 'stop';
    return this.task === 'complete' ? 'replay' : 'start';
  }

  present(menu: Menu, profile: MissionFile): Menu {
    if (menu.kind === 'operations' && (this.station === 'operations' || this.station === 'range') && this.owns(profile))
      return { ...menu, reviewOrdnance: true };
    if (menu.kind !== 'paused') return menu;
    const firstWatch = this.action(profile);
    return firstWatch && (menu.context === 'city' || menu.context === 'vessel') ? { ...menu, firstWatch } : menu;
  }

  change(action: Action, profile: MissionFile) {
    if (this.action(profile) !== action) return false;
    const saved = this.task;
    if ((action === 'stop' || action === 'resume') && saved) this.advance(saved, action === 'stop');
    else this.advance('directory');
    if (this.stopped) this.platform.menus({ kind: 'news', text: 'Resume First Watch in Settings.' });
    return true;
  }

  leave() {
    if (this.showing && this.prefs) this.platform.menus({ kind: 'menu', menu: null, prefs: this.prefs });
    this.showing = false;
    this.scouted = undefined;
    this.last = '';
  }

  /** Consume opening and answering frames so a held key or touch cannot act behind the letter. */
  welcome(prefs: Prefs, choices: readonly Choice[], mode: Mode) {
    if (this.task !== 'welcome') return false;
    this.prefs = prefs;
    if (!this.showing) {
      this.showing = true;
      this.platform.menus({ kind: 'menu', menu: { kind: 'welcome' }, prefs });
    } else {
      const answer = choices.find((choice) => choice.kind === 'welcome');
      if (answer) {
        this.leave();
        this.advance(answer.guide ? 'directory' : 'skipped');
        const text = landingAnnouncement(mode);
        const first = this.objective(mode, { target: -1 });
        if (first) this.announce(first, text);
        else this.platform.menus({ kind: 'announce', text });
      }
    }
    return true;
  }

  city(city: CityHud) {
    if (this.active && this.task === 'directory' && city.cursor < 0 && city.target === market) this.advance('supplies');
  }

  meet(index: number, shop: boolean) {
    if (!this.active) return false;
    if (shop && (this.task === 'directory' || this.task === 'supplies') && counters[index] === 'atelier') {
      this.advance('envoy');
    } else if (!shop && this.task === 'envoy' && districts[index] && (this.faction < 0 || index === this.faction)) {
      this.advance('departures');
      return true;
    }
    return false;
  }

  /** Both stops are optional. The player can board directly or go straight to Operations. */
  visitDepartures() {
    if (!this.active || this.task !== 'departures') return false;
    this.advance('board');
    return true;
  }

  visitRange() {
    if (this.onDeck && this.task === 'range') this.advance('operations');
  }

  get destination() {
    if (!this.active) return -1;
    if (this.task === 'departures') return departuresTarget;
    if (this.task === 'envoy') return this.faction;
    if (this.task === 'supplies') return market;
    return -1;
  }

  get suggestion() {
    return this.active && this.task === 'directory' ? market : this.destination;
  }

  /** A saved letter may be waiting in the Court even though a reload put the commander in orbit. */
  get onDeck() {
    return !!this.berth && !this.assigned && (this.active || this.task === 'welcome');
  }

  get station(): WatchStation | null | undefined {
    if (!this.onDeck) return;
    // The player can bypass the range. Face the live Operations prompt without giving up the saved stop.
    if (this.task === 'range' && this.actor && deckBearing(this.actor, 'operations').ready) return 'operations';
    if (this.task === 'crew' || this.task === 'range' || this.task === 'operations') return this.task;
    if (this.task === 'map' || this.task === 'intel' || (this.berth !== 'Raum' && !this.guest)) return 'table';
    return null;
  }

  get atStation() {
    const station = this.station;
    return !!station && !!this.actor && deckBearing(this.actor, station).ready;
  }

  aboard(shell: Shell, galaxy: GalaxyRoute, berth: string, crew: boolean, assigned: boolean, briefing: boolean) {
    const { p: actor, profile } = shell.run!;
    const { yaw, pitch } = shell.facing() ?? actor;
    this.deck(profile, {
      // A returning commander can reach orbit before the room confirms their pledge. Crew opens after it.
      berth: shell.route === 'foundry' ? '' : berth,
      crew,
      assigned,
      briefing,
      operations: shell.refit.open,
      guest: galaxy.berth.guest,
      chart: galaxy.openChart,
      mode: { touch: shell.touchMode, padMode: shell.padMode },
      actor: { x: actor.x, y: actor.y, z: actor.z, yaw, pitch, ...(actor.motion && { motion: actor.motion }) },
    });
  }

  deck(profile: MissionFile, visit: DeckVisit = {}) {
    this.follow(profile);
    this.berth = visit.berth ?? profile.planet;
    this.guest = !!visit.guest;
    this.assigned = !!visit.assigned;
    this.actor = visit.actor;
    if (this.onDeck && this.active) {
      const hasCrew = this.faction >= 0;
      const next = this.vessel ? 'range' : 'map';
      if (this.task === 'board' || this.task === 'departures') this.advance(hasCrew ? 'crew' : next);
      if (this.task === 'crew' && (!hasCrew || visit.crew)) this.advance(next);
      if ((this.task === 'range' || this.task === 'operations') && (!this.vessel || visit.operations))
        this.advance('map');
      if (this.task === 'map' && visit.chart && !visit.briefing) this.advance('intel');
    }
    // Keep the next step in the open report only. It is advice, never a queued travel order.
    const chart = visit.chart;
    if (
      this.scouted &&
      (!chart?.details ||
        visit.briefing ||
        this.assigned ||
        !this.berth ||
        this.task !== 'complete' ||
        chart !== this.scouted.chart ||
        chart.world !== this.scouted.world)
    )
      this.scouted = undefined;
    if (!chart) return;
    const goal = this.scouted
      ? 'scouted'
      : !this.onDeck || visit.briefing
        ? undefined
        : this.task === 'crew' || this.task === 'range' || this.task === 'operations' || this.task === 'intel'
          ? this.task
          : 'court';
    const { done, hint } = watchChart(chart, visit.mode ?? { touch: false }, goal);
    if (done) {
      this.advance('complete');
      this.scouted = { chart, world: chart.world };
      const text = 'You completed First Watch.';
      this.platform.menus({ kind: 'news', text });
      this.speak(hint, text);
    } else if (hint) this.speak(hint);
  }

  objective(mode: Mode, city?: Pick<CityHud, 'target' | 'speaker'>): Objective | undefined {
    if (city ? !this.active : !this.onDeck) return;
    const saved = this.task === 'welcome' ? 'directory' : this.task;
    const errand =
      city && (saved === 'crew' || saved === 'range' || saved === 'operations' || saved === 'map' || saved === 'intel');
    const current = errand ? 'board' : saved;
    if (!current || current === 'skipped' || current === 'complete') return;
    const path = this.faction < 0 ? (this.vessel ? noCrew : basic) : this.vessel ? stages : noShip;
    const step = path.indexOf(current) + 1;
    if (!step) return;
    const point = (title: string, hint: string, detail: string) => ({ step, total: path.length, title, hint, detail });
    const { touch, padMode } = mode;
    const hold = touch ? 'Hold Vessel' : padMode ? 'Hold Y' : 'Hold N';
    if (!city) {
      const station = this.station;
      if (station && (station !== 'table' || current === 'map' || current === 'intel')) {
        const hint = stationHint(station, touch, !!padMode, this.actor);
        if (current === 'crew') return point('Check your crew', hint, 'Select a Starfarer for Storage & loadout.');
        if (current === 'range' && station === 'operations')
          return point('Open Operations', hint, 'Or try the firing range opposite Crew.');
        if (current === 'range') return point('Firing range (optional)', hint, 'Or open Operations by the hangar.');
        if (current === 'operations') return point('Open Operations', hint, 'Call your four selections from Orbitals.');
        return current === 'intel'
          ? point('Return to the galaxy map', hint, 'Open Intel on a planet with ground.')
          : point(
              'Open the galaxy map',
              hint,
              this.guest ? 'Your leader chooses where to travel.' : 'Scout landing sites without warping.',
            );
      }
      if (this.berth !== 'Raum')
        return point(
          'Return to Raum',
          this.guest ? 'Ask your leader to return to Raum.' : 'Choose Raum on the galaxy map.',
          'Sol Court is on Raum.',
        );
      return point(
        'Return to Sol Court',
        (touch ? 'Hold Sol Court' : hold) + ' to land.',
        this.task === 'welcome' ? 'Your welcome letter is waiting.' : 'Your tour continues on the ground.',
      );
    }
    const guide = touch ? 'Tap Directory' : padMode ? 'Press View' : 'Press Tab';
    const findMarket = guide + ', then select Shard Atelier.';
    const speak = touch ? 'Tap the prompt to speak.' : 'Press ' + (padMode ? 'A' : 'E') + ' to speak.';
    if (current === 'directory') {
      if (city.speaker !== market)
        return point(
          'Find Shard Atelier',
          findMarket,
          touch
            ? 'Tap View to switch cameras.'
            : padMode
              ? 'Press R3 to switch cameras.'
              : 'Press V to switch cameras.',
        );
      return point('Meet ' + atelierClerk, speak, 'Browse today’s cosmetics for free.');
    }
    if (current === 'supplies')
      return point(
        'Meet ' + atelierClerk,
        city.speaker === market ? speak : city.target === market ? 'Follow the compass to the counter.' : findMarket,
        city.speaker === market ? 'Outfits, glyphs and finishes cost Shards.' : 'Preview today’s outfit for free.',
      );
    if (current === 'envoy') {
      const hall = this.faction < 0 ? city.target : this.faction;
      const place = districts[hall]?.name;
      const near =
        city.speaker !== undefined && !!districts[city.speaker] && (this.faction < 0 || city.speaker === this.faction);
      const hint = near
        ? speak
        : place && city.target === hall
          ? 'Follow the compass to ' + place + '.'
          : guide + ' for ' + (place ?? 'a faction hall') + '.';
      return point(
        this.faction >= 0 ? 'Meet your faction’s envoy' : 'Meet a faction envoy',
        hint,
        near ? 'Open Trade & requests for daily jobs.' : 'Check ID & gear before recruiting.',
      );
    }
    if (current === 'departures') {
      const hint =
        city.speaker === departuresTarget
          ? touch
            ? 'Tap the prompt to read the board.'
            : 'Press ' + (padMode ? 'A' : 'E') + ' to read the board.'
          : city.target === departuresTarget
            ? 'Follow the pin to the notice board.'
            : guide + ' for Departures.';
      return point('Departures (optional)', hint, hold + ' to board instead.');
    }
    return point(
      'Board your vessel',
      hold + ' to return to the bridge.',
      errand ? 'Your tour continues aboard ship.' : 'You can return to Sol Court from Raum.',
    );
  }

  private speak(text: string, context = '') {
    if (context || this.last !== text)
      this.platform.menus({ kind: 'announce', text: context ? context + '\n' + text : text });
    this.last = text;
  }

  announce({ title, hint, detail }: Objective, context = '') {
    this.speak(title + '.\n' + hint + '\n' + detail, context);
  }
}
