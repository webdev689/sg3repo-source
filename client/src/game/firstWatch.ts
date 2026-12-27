// Guidance only. The existing desks, transfer and galaxy map own the actions.
import { districts } from '../../../shared/crew/districts.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { counters } from '../../../shared/crew/market.ts';
import type { Platform } from '../platform/platform.ts';
import type { Choice, Prefs } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';
import type { HomeFrame } from './homeInput.ts';
import { shopTarget, landingAnnouncement, type CityHud } from './courtDirectory.ts';

const stages = ['directory', 'supplies', 'envoy', 'board', 'map'] as const;
type Task = (typeof stages)[number];
type Stage = Task | 'welcome' | 'skipped' | 'complete';
const known = new Set<string>([...stages, 'welcome', 'skipped', 'complete']);
const market = shopTarget('convenience');
type Mode = Pick<HomeFrame, 'touch' | 'padMode'>;
export interface Objective {
  step: number;
  total: number;
  title: string;
  hint: string;
}

export class FirstWatch {
  private readonly platform: Pick<Platform, 'store' | 'menus'>;
  private readonly slot: () => number;
  private owner = '';
  private commander: { slot: number; alias: string; seed: number | undefined } | undefined;
  private generation = 0;
  private task: Stage | undefined;
  private faction = -1;
  private berth = '';
  private last = '';
  private showing = false;
  private prefs?: Prefs;

  constructor(platform: Pick<Platform, 'store' | 'menus'>, slot: () => number) {
    this.platform = platform;
    this.slot = slot;
  }

  /** The meeting saves Orbit before the player leaves for the Court. Remember the welcome at that
   * checkpoint in case the game closes during the meeting or the flight. Leave old orbit saves alone. */
  follow(profile: MissionFile, firstFlight = false) {
    if (profile.practice || profile.drill || !profile.cleared) {
      if (this.commander) {
        this.leave();
        this.commander = undefined;
        this.task = undefined;
        this.generation++;
      }
      return;
    }
    const { alias, pledge } = profile;
    const slot = this.slot(),
      seed = profile.intro?.seed;
    this.faction = pledge ? factions.indexOf(pledge) : -1;
    const old = this.commander;
    if (old?.slot === slot && old.alias === alias && old.seed === seed && (!firstFlight || this.task)) return;
    this.leave();
    this.commander = { slot, alias, seed };
    const key = JSON.stringify(['first-watch', slot, alias, seed]);
    this.owner = key;
    this.task = undefined;
    this.last = '';
    const request = ++this.generation;
    void this.platform.store.read(key).then((value) => {
      if (request !== this.generation) return;
      if (typeof value === 'string' && known.has(value)) this.task = value as Stage;
      else if (firstFlight) this.advance('welcome');
    });
  }

  private advance(task: Stage) {
    this.task = task;
    this.last = '';
    void this.platform.store.keep(this.owner, task);
  }

  get active() {
    return this.task !== undefined && this.task !== 'skipped' && this.task !== 'complete' && this.task !== 'welcome';
  }

  get modal() {
    return this.showing;
  }

  leave() {
    if (this.showing && this.prefs) this.platform.menus({ kind: 'menu', menu: null, prefs: this.prefs });
    this.showing = false;
    this.last = '';
  }

  /** Consume both opening and answering frames. A held skip, travel key or touch cannot act behind the letter. */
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

  /** Advance on selecting the right destination, or on finding the counter unaided. */
  city(city: CityHud) {
    if (this.task === 'directory' && city.cursor < 0 && city.target === market) this.advance('supplies');
  }

  meet(index: number, shop: boolean) {
    if (shop && (this.task === 'directory' || this.task === 'supplies') && counters[index] === 'convenience') {
      this.advance('envoy');
    } else if (!shop && this.task === 'envoy' && districts[index] && (this.faction < 0 || index === this.faction)) {
      this.advance('board');
    }
  }

  /** The next destination is a suggestion. The player can change or clear it at will. */
  get destination() {
    if (this.task === 'envoy') return this.faction;
    if (this.task === 'supplies') return market;
    return -1;
  }

  get suggestion() {
    return this.task === 'directory' ? market : this.destination;
  }

  deck(profile: MissionFile, mapOpen: boolean, berth = profile.planet) {
    this.berth = berth;
    this.follow(profile);
    if (this.task === 'board') this.advance('map');
    if (mapOpen && this.task === 'map') {
      this.advance('complete');
      this.platform.menus({ kind: 'news', text: 'You completed First Watch.' });
    }
  }

  objective(mode: Mode, city?: Pick<CityHud, 'target'>): Objective | undefined {
    if (!this.active) return;
    const current = city && this.task === 'map' ? 'board' : this.task;
    const step = stages.findIndex((stage) => stage === current) + 1;
    if (!step) return;
    const point = (title: string, hint: string) => ({ step, total: stages.length, title, hint });
    const { touch, padMode } = mode;
    const hold = touch ? 'Hold Vessel' : padMode ? 'Hold Y' : 'Hold N';
    if (!city) {
      if (!this.berth) return;
      if (this.task !== 'map') {
        if (this.berth !== 'Raum') return point('Return to Raum', 'Choose Raum on the galaxy map.');
        return point('Return to Sol Court', (touch ? 'Hold Sol Court' : hold) + ' to land.');
      }
      return point(
        'Open the galaxy map',
        touch ? 'Tap the map on the bridge.' : 'Face the map and press ' + (padMode ? 'A.' : 'E.'),
      );
    }
    const guide = touch ? 'Tap Directory' : padMode ? 'Press View' : 'Press Tab';
    const findMarket = guide + ', then select Market.';
    const place = districts[this.faction]?.name;
    switch (this.task) {
      case 'directory':
        return point('Find the Market', findMarket);
      case 'supplies':
        return point(
          'Talk to the Market seller',
          city.target === market ? 'Follow the compass to the counter.' : findMarket,
        );
      case 'envoy':
        return point(
          place ? 'Meet your faction’s envoy' : 'Meet a faction envoy',
          place && city.target === this.faction
            ? 'Follow the compass to ' + place + '.'
            : guide + ' for ' + (place ?? 'a faction hall') + '.',
        );
      case 'board':
      case 'map':
        return point('Board your vessel', hold + ' to return to the bridge.');
      case undefined:
      case 'welcome':
      case 'complete':
      case 'skipped':
        return;
    }
  }

  announce(objective: Objective, context = '') {
    const text = objective.title + '.\n' + objective.hint;
    if (context || this.last !== text)
      this.platform.menus({ kind: 'announce', text: context ? context + '\n' + text : text });
    this.last = text;
  }
}
