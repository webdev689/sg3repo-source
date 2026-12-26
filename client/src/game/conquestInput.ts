import { FACTIONS } from '../../../shared/war/war.ts';
import { fleetTarget } from './conquestFleets.ts';
import { localFleet } from './conquestFronts.ts';
import { focusSite } from './conquestOrbit.ts';
import { layout } from './conquestHud.ts';
import { chooseProposal, councilKey, inspectProposal, launched } from './conquestBallot.ts';
import { reportRow } from './conquestLog.ts';
import {
  groundSite,
  passage,
  refusal,
  type ChartState,
  type Campaign,
  type Topology,
  type World,
} from './conquestTypes.ts';
import { barred, type Fight, fightsOf } from './conquestWar.ts';
import type { ChartEvent } from './conquestPointer.ts';

const PAGE = 230;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export function initial(data: Campaign, map: Topology): ChartState {
  const world = data.worlds.find((body) => body.id === 'nacre') ?? data.worlds[0]!;
  const system = data.systems.find((star) => star.id === world.system)!;
  return {
    data,
    map,
    world,
    system,
    sector: data.sectors.find((sector) => sector.id === system.sector)!,
    at: data.worlds.find((body) => body.id === map.hub)!,
    level: 0,
    layer: 'terrain',
    site: 0,
    time: 0,
    yaw: 0,
    overhead: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    lift: 1,
    hover: '',
    lon: 0,
    lat: 0,
    borders: true,
    modal: '',
    scroll: 0,
    query: '',
    filter: 'all',
  };
}
export function select(state: ChartState, world: World) {
  state.world = world;
  state.system = state.data.systems.find((system) => system.id === world.system)!;
  state.sector = state.data.sectors.find((sector) => sector.id === state.system.sector)!;
  state.site = 0;
  state.lift = 0;
  state.scroll = 0;
  state.hover = '';
}
type Drag = { x: number; y: number; id: string; action: 'turn' | 'pan' | 'orbit' | 'scroll' | 'press'; moved: boolean };
export class Navigation {
  readonly state: ChartState;
  closed = false;
  private drag: Drag | null = null;
  private x = 0;
  private y = 0;
  private turn = 0;
  private tilt = 0;
  private rotation: { lon: number; lat: number } | null = null;
  private lastWheel = -1;
  private savedScroll = 0;
  scrollMax = 0;
  briefPage = PAGE;
  get briefScroll() {
    return this.state.modal ? this.savedScroll : this.state.scroll;
  }
  constructor(state: ChartState) {
    this.state = state;
  }
  /** Opens on the planet the vessel is at, or, over Raum, on every front. */
  resume() {
    const { state } = this;
    this.closed = false;
    this.drag = null;
    delete state.course;
    if (state.at?.regions.length) {
      select(state, state.at);
      // On the mission already chosen, or on a front of the planet's that the player may fly at: they came for that.
      const { theater, world, landing, chosen } = state;
      const flown = landing?.at ?? chosen?.at;
      const set = world.regions.findIndex(({ id }) => id === flown && !(theater && barred(theater, id)));
      const here = theater ? fightsOf(theater).filter(({ planet }) => planet === world.id) : [];
      const best = here.find(({ front }) => !barred(theater!, front.region)) ?? here[0];
      state.site = set >= 0 ? set : best ? this.siteOf(best) : 0;
    }
    this.navigate(state.at?.regions.length ? 3 : 0);
    this.state.yaw = this.turn = 0;
    this.state.overhead = this.tilt = 0;
  }
  private siteOf({ front }: Fight) {
    return Math.max(
      0,
      this.state.world.regions.findIndex(({ id }) => id === front.region),
    );
  }
  /** Leads to a front: to its region where the vessel is at its planet, else to the planet, to warp there. */
  private goTo(region: string) {
    const { state } = this;
    const fight = state.theater && fightsOf(state.theater).find(({ front }) => front.region === region);
    const world = state.data.worlds.find(({ id }) => id === fight?.planet);
    if (!fight || !world) return;
    select(state, world);
    state.site = this.siteOf(fight);
    this.navigate(state.at === world ? 3 : 2);
  }
  private centre() {
    const state = this.state;
    state.zoom = 1;
    delete state.zoomTarget;
    state.panX = 0;
    state.panY = 0;
    this.turn = 360 * Math.round(state.yaw / 360);
    if (state.level === 3) this.rotation = focusSite(state.world, state.site);
  }
  private navigate(level: ChartState['level']) {
    const state = this.state;
    if (level === 1 && !state.world.regions.length) {
      const first = state.map.sectors.find((fan) => fan.id === state.sector.id)?.territories[0];
      const world = state.data.worlds.find((item) => item.id === first?.worldId);
      if (world) select(state, world);
    }
    state.level = level;
    this.rotation = null;
    state.systemsOpen = false;
    this.open('');
    this.centre();
  }
  private open(modal: ChartState['modal']) {
    if (modal) this.savedScroll = this.state.scroll;
    delete this.state.proposal;
    if (modal === 'council') inspectProposal(this.state);
    Object.assign(this.state, {
      modal,
      hover: '',
      query: '',
      searchKeys: false,
      filter: 'all',
      scroll: 0,
      row: modal === 'fleets' ? FACTIONS.indexOf(this.state.theater?.pledge ?? FACTIONS[0]!) : 0,
    });
    this.scrollMax = 0;
  }
  private zoom(dir: number) {
    const state = this.state;
    const old = state.zoom;
    if (old === 1) state.zoomTarget = state.world.id;
    const next = clamp(Math.round((old - 1) / 0.23) + dir, -1, 6);
    state.zoom = next < 0 ? 0.78 : 1 + next * 0.23;
    state.panX *= state.zoom / old;
    state.panY *= state.zoom / old;
    if (state.zoom === 1) {
      delete state.zoomTarget;
      state.panX = state.panY = 0;
    }
  }
  private directory(id: string) {
    const state = this.state;
    if (id === 'dir-close') {
      this.open('');
      state.scroll = this.savedScroll;
      return;
    }
    if (state.modal === 'council') {
      const region = [launched(state.theater), launched(state.theater, true)].find(
        (place) => place && id === 'dir-order-' + place,
      );
      if (region) this.goTo(region);
      else chooseProposal(state, id);
      return;
    }
    if (state.modal === 'fleets') {
      const row = FACTIONS.findIndex((faction) => id === 'dir-fleet-' + faction);
      if (row >= 0 && state.theater?.war.fleets) state.row = row;
      const jump = fleetTarget(state);
      if (jump && jump.id === id) {
        select(state, jump.world);
        state.site = jump.site;
        this.navigate(state.at === jump.world ? 3 : 2);
      }
      return;
    }
    if (id === 'dir-find') {
      state.searchKeys = !state.searchKeys;
      return;
    }
    if (id.startsWith('dir-key-')) {
      this.key(id.slice(8));
      return;
    }
    if (id.startsWith('dir-world-')) {
      const world = state.data.worlds.find((item) => item.id === id.slice(10));
      if (world) {
        select(state, world);
        this.navigate(2);
      }
      return;
    }
    if (id.startsWith('dir-front-')) {
      this.goTo(id.slice(10));
      return;
    }
    if (state.modal === 'war' && (id === 'dir-all' || id === 'dir-log')) {
      state.filter = id.slice(4);
      state.scroll = state.row = 0;
      return;
    }
    if (state.modal === 'worlds') {
      if (id === 'dir-clear') {
        state.query = '';
        state.filter = 'all';
      } else if (id === 'dir-all' || state.data.sectors.some((sector) => 'dir-' + sector.id === id))
        state.filter = id.slice(4);
      state.scroll = 0;
    }
  }
  activate(id: string) {
    if (!id || this.closed) return;
    const state = this.state,
      index = Number(id.split('-').at(-1));
    if (state.modal) {
      if (id.startsWith('dir-')) this.directory(id);
      return;
    }
    if (id === 'toggle-systems') {
      state.systemsOpen = !state.systemsOpen;
      return;
    }
    if (id.startsWith('system-')) {
      const system = id.slice(7);
      const world =
        state.world.system === system ? state.world : state.data.worlds.find((body) => body.system === system);
      if (world) {
        select(state, world);
        this.navigate(2);
      }
      return;
    }
    if (id === 'bridge') {
      this.closed = true;
      state.systemsOpen = false;
      return;
    }
    if (id.startsWith('level-') && index <= state.level) {
      this.navigate(index as ChartState['level']);
      return;
    }
    if (id === 'up') {
      if (state.level) this.navigate((state.level - 1) as ChartState['level']);
      else this.centre();
      return;
    }
    if (id === 'land') {
      const site = groundSite(state);
      if (!site || state.at !== state.world || refusal(state)) return;
      state.plan = site;
      return;
    }
    if (id === 'return') {
      this.navigate(0);
      return;
    }
    if (id === 'open-system') {
      this.navigate(2);
      return;
    }
    if (id === 'position' && state.at) {
      select(state, state.at);
      this.navigate(2);
      return;
    }
    if (id === 'inspect') {
      if (state.level === 2 && passage(state) === 'inspect') this.navigate(3);
      return;
    }
    if (id === 'warp') {
      if (state.level !== 2 || passage(state) !== 'warp') return;
      state.course = state.world.name;
      delete state.landing;
      this.closed = true;
      return;
    }
    if (id.startsWith('sector-')) {
      const fan = state.map.sectors.find((item) => item.id === id.slice(7));
      if (!fan) return;
      if (state.sector.id !== fan.id || !state.world.regions.length)
        select(
          state,
          state.data.worlds.find((item) => item.id === fan.territories[0]?.worldId)!,
        );
      this.navigate(1);
      return;
    }
    if (id.startsWith('cell-') || id.startsWith('planet-') || id.startsWith('world-')) {
      const world = state.data.worlds.find((item) => item.id === id.slice(id.indexOf('-') + 1));
      if (!world) return;
      if (state.world === world) {
        if (state.level === 2) this.activate('inspect');
        else this.navigate(2);
        return;
      }
      select(state, world);
      if (state.level === 3) this.navigate(2);
    }
    if (id.startsWith('site-') && state.world.regions[index]) {
      state.site = index;
      this.rotation = focusSite(state.world, index);
      return;
    }
    if (id.startsWith('front-')) {
      this.goTo(id.slice(6));
      return;
    }
    if (id === 'fleets' && state.theater) this.open('fleets');
    if (id.startsWith('fleet-here-') && state.level >= 2) {
      const local = localFleet(state);
      if (local && id === local.id) {
        this.open('fleets');
        state.row = FACTIONS.indexOf(local.faction);
      }
    }
    if (id === 'council' && state.theater) this.open('council');
    if (id === 'war' && state.theater) this.open('war');
    if (id === 'index') this.open('worlds');
    if (id === 'legend') this.open('guide');
    if (id === 'overlay') state.borders = !state.borders;
    if (id === 'camera' && state.level <= 1) {
      this.tilt = 1 - this.tilt;
      this.centre();
    }
    if (id === 'center') this.centre();
    if (id === 'zoom-in' || id === 'zoom-out') this.zoom(id === 'zoom-in' ? 1 : -1);
    if (id.startsWith('layer-')) state.layer = id.slice(6) as ChartState['layer'];
  }
  private key(key: string) {
    const state = this.state;
    if (state.modal === 'worlds' && state.searchKeys && (key === 'Enter' || key === 'Escape')) {
      state.searchKeys = false;
      return;
    }
    if (!state.modal && key === 'Escape' && state.systemsOpen) {
      state.systemsOpen = false;
      return;
    }
    if (!state.modal && (key.toLowerCase() === 'b' || (key === 'Escape' && state.level === 0))) {
      this.activate('bridge');
      return;
    }
    if (key === 'Escape') {
      this.activate(state.modal ? 'dir-close' : 'up');
      return;
    }
    if (state.modal === 'council') {
      const region = launched(state.theater, key.toLowerCase() === 'r');
      if (region && ['r', 'f'].includes(key.toLowerCase())) this.goTo(region);
      else councilKey(state, key);
      return;
    }
    if (state.modal === 'fleets') {
      const next = ['ArrowDown', 'ArrowRight', 'PageDown'].includes(key);
      if (next || ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(key))
        state.row = ((state.row ?? 0) + (next ? 1 : -1) + FACTIONS.length) % FACTIONS.length;
      if (key === 'Enter') this.activate(fleetTarget(state)?.id ?? '');
      return;
    }
    if (key === 'PageDown' || key === 'PageUp') {
      const step = state.modal ? PAGE : Math.min(this.briefPage, PAGE);
      this.scroll(key === 'PageDown' ? step : -step);
      return;
    }
    if (state.modal === 'worlds') {
      if (key === 'Backspace') state.query = state.query.slice(0, -1);
      else if (key.length === 1 && state.query.length < 64) state.query += key;
      else return;
      state.scroll = 0;
      return;
    }
    if (state.modal === 'war' && state.theater) {
      this.report(key, fightsOf(state.theater));
      return;
    }
    if (state.modal) return;
    const lower = key.toLowerCase();
    if (lower === 'q' || lower === 'e') {
      if (state.level === 0) {
        if (state.zoom !== 1) this.centre();
        this.turn += lower === 'q' ? -30 : 30;
      }
      return;
    }
    const ids: Record<string, string> = {
      enter:
        state.level <= 1 ? 'open-system' : state.level === 2 ? passage(state) : groundSite(state) ? 'land' : 'return',
      m: 'index',
      f: 'war',
      c: 'council',
      l: 'fleets',
      t: 'camera',
      home: 'center',
      '+': 'zoom-in',
      '=': 'zoom-in',
      '-': 'zoom-out',
      backspace: 'up',
    };
    if (ids[lower]) this.activate(ids[lower]);
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const dir = key === 'ArrowRight' ? 1 : -1;
      if (state.level === 3) {
        const total = state.world.regions.length;
        if (total) this.activate('site-' + ((state.site + dir + total) % total));
        return;
      }
      const group = state.map.sectors.find((item) => item.id === state.sector.id);
      const worlds = state.data.worlds.filter(
        (item) =>
          state.level === 0 ||
          (state.level === 2
            ? item.system === state.system.id
            : group?.territories.some((tile) => tile.worldId === item.id)),
      );
      const next = worlds[(worlds.indexOf(state.world) + worlds.length + dir) % worlds.length];
      if (next) select(state, next);
    }
  }
  /** The arrows go up and down the war report, and Enter to the front they are on. */
  private report(key: string, fights: readonly Fight[]) {
    const state = this.state;
    if (key.toLowerCase() === 'f') this.activate(state.filter === 'log' ? 'dir-all' : 'dir-log');
    if (state.filter === 'log') return;
    const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[key];
    if (dir) {
      const was = state.row ?? 0;
      state.row = clamp(was + dir, 0, fights.length - 1);
      this.scroll((state.row - was) * reportRow);
    }
    if (key === 'Enter') this.activate('dir-front-' + fights[state.row ?? 0]?.front.region);
  }
  private scroll(delta: number) {
    this.state.scroll = clamp(this.state.scroll + delta, 0, this.scrollMax);
  }
  input(
    events: readonly ChartEvent[],
    pick: (x: number, y: number) => string,
    width: number,
    height: number,
    refresh?: () => void,
  ) {
    const state = this.state;
    let stale = false;
    const { stage } = layout(width, height);
    const inMap = () => this.x < stage.x + stage.w && this.y >= stage.y && this.y < stage.y + stage.h;
    for (const event of events) {
      if (event.kind === 'blur') {
        this.drag = null;
        state.hover = '';
        continue;
      }
      if (this.closed) return;
      if (event.kind === 'key' && event.down && (!event.repeat || event.key === 'Backspace')) {
        this.key(event.key);
        stale = true;
      }
      if (event.kind === 'wheel') {
        stale = true;
        if (state.modal || !inMap()) this.scroll(event.dy);
        else if (state.time - this.lastWheel > 0.09) {
          this.zoom(event.dy > 0 ? -1 : 1);
          this.lastWheel = state.time;
        }
      }
      if (event.kind === 'press') {
        // A slow frame can contain both opening the keyboard and typing the first letter.
        // Refresh the hit regions before another press, without submitting another frame.
        if (event.down && stale) refresh?.();
        stale = !event.down;
        state.touched = event.touch;
        const id = pick(this.x, this.y);
        if (event.down) {
          const action =
            state.modal || !inMap()
              ? 'scroll'
              : id && !/^(cell|site|planet|sector)-/.test(id)
                ? 'press'
                : state.level === 3
                  ? 'orbit'
                  : state.level === 0 && state.zoom === 1
                    ? 'turn'
                    : 'pan';
          this.drag = { x: this.x, y: this.y, id, action, moved: false };
        } else {
          if (this.drag && !this.drag.moved && id === this.drag.id) this.activate(id);
          this.drag = null;
        }
      }
      if (event.kind !== 'move') continue;
      const drag = this.drag;
      this.x = event.x;
      this.y = event.y;
      state.hover = pick(this.x, this.y);
      if (!drag) continue;
      const across = this.x - drag.x,
        downward = this.y - drag.y;
      if (!drag.moved && Math.hypot(across, downward) < 5) continue;
      drag.moved = true;
      drag.x = this.x;
      drag.y = this.y;
      state.hover = '';
      switch (drag.action) {
        case 'press':
          break;
        case 'scroll':
          this.scroll(-downward);
          break;
        case 'turn':
          this.turn = state.yaw += (across * 225) / stage.w;
          break;
        case 'orbit':
          this.rotation = null;
          state.lon -= (across * 4) / stage.w;
          state.lat = clamp(state.lat - (downward * 4) / stage.h, -1.52, 1.52);
          break;
        case 'pan':
          state.panX = clamp(state.panX + across, -stage.w * 0.65, stage.w * 0.65);
          state.panY = clamp(state.panY + downward, -stage.h * 0.65, stage.h * 0.65);
          break;
      }
    }
  }
  step(dt: number, reduced = false) {
    const state = this.state;
    state.time += dt;
    const mix = reduced ? 1 : 1 - Math.exp(-dt * 8);
    state.yaw += (this.turn - state.yaw) * mix;
    state.overhead += (this.tilt - state.overhead) * mix;
    if (Math.abs(this.turn - state.yaw) < 0.001) state.yaw = this.turn;
    if (Math.abs(this.tilt - state.overhead) < 0.001) state.overhead = this.tilt;
    state.lift = reduced ? 1 : Math.min(1, state.lift + dt / 0.47);
    if (this.rotation) {
      const gap = this.rotation.lon - state.lon,
        dist = Math.atan2(Math.sin(gap), Math.cos(gap));
      state.lon += dist * mix;
      state.lat += (this.rotation.lat - state.lat) * mix;
      if (Math.abs(dist) + Math.abs(this.rotation.lat - state.lat) < 0.0001) this.rotation = null;
    }
  }
}
