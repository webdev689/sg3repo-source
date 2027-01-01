import { FACTIONS } from '../../../shared/war/war.ts';
import { fleetTarget } from './conquestFleets.ts';
import { localFleet } from './conquestFronts.ts';
import { ChartJourney, select } from './conquestJourney.ts';
import { plot } from './conquestHud.ts';
import { overlay, zoomStep } from './conquestMotion.ts';
import { chooseProposal, councilKey, inspectProposal, launched } from './conquestBallot.ts';
import { reportRow } from './conquestLog.ts';
import { unionKey, unionOrder } from './conquestUnion.ts';
import { groundSite, passage, refusal, type ChartState, type World } from './conquestTypes.ts';
import { type Fight, fightsOf } from './conquestWar.ts';
import type { ChartEvent } from './conquestPointer.ts';

export { initial, select } from './conquestJourney.ts';

const PAGE = 230;
const tool: Partial<Record<ChartState['modal'], string>> = {
  ...{ worlds: 'index', war: 'war', guide: 'legend', union: 'union' },
};
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
type Drag = {
  x: number;
  y: number;
  id: string;
  action: 'turn' | 'pan' | 'orbit' | 'scroll' | 'press';
  moved: boolean;
  order: string;
};

// These buttons keep the same id as their destination or authority changes.
// A release may only confirm the order that was visible before the press.
function order(state: ChartState) {
  const { level, world, at: berth, site, guest, modal, details, tools, proposal } = state;
  return [level, world.id, berth?.id, site, guest, modal, !!details, !!tools, !!state.cinematic, proposal].join('/');
}
function commits(id: string) {
  return id === 'ping' || id === 'warp' || id === 'land' || id.startsWith('dir-back-') || id.startsWith('dir-union-');
}

export class Navigation {
  readonly state: ChartState;
  closed = false;
  private drag: Drag | null = null;
  private x = 0;
  private y = 0;
  private readonly journey: ChartJourney;
  private width = 0;
  private height = 0;
  private lastWheel = -1;
  private savedScroll = 0;
  scrollMax = 0;
  briefPage = PAGE;
  get briefScroll() {
    return this.state.modal ? this.savedScroll : this.state.scroll;
  }
  constructor(state: ChartState) {
    this.state = state;
    this.journey = new ChartJourney(state);
  }
  resume() {
    this.closed = false;
    this.state.cinematic = false;
    this.lastWheel = -1;
    this.open('');
    this.journey.resume();
  }
  private visit(world: World, site?: number) {
    this.navigate(this.state.at === world ? 3 : 2, world, site);
  }
  private goTo(region: string) {
    const { state } = this;
    const fight = state.theater && fightsOf(state.theater).find(({ front }) => front.region === region);
    const world = state.data.worlds.find(({ id }) => id === fight?.planet);
    const site = world?.regions.findIndex(({ id }) => id === region);
    if (world && site !== undefined && site >= 0) this.visit(world, site);
  }
  /** A lost report must not leave a hidden input trap over the chart. */
  reportLost() {
    if (['war', 'council', 'fleets'].includes(this.state.modal)) this.directory('dir-close');
  }
  private navigate(level: ChartState['level'], world = this.state.world, site?: number) {
    this.journey.enter(level, this.state.details ? 0 : this.briefScroll, world, site);
    this.open('');
  }
  private back(level?: ChartState['level'], zooming = false) {
    this.open('');
    this.journey.back(level, zooming);
  }
  private open(modal: ChartState['modal']) {
    this.drag = null;
    if (this.state.details) this.state.scroll = 0;
    this.state.tools = this.state.details = false;
    if (modal && !this.state.modal) this.savedScroll = this.state.scroll;
    delete this.state.proposal;
    delete this.state.asking;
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
  private limitPan(w: number, h: number) {
    const { state } = this;
    state.panX = clamp(state.panX, -w * 0.65, w * 0.65);
    state.panY = clamp(state.panY, -h * 0.65, h * 0.65);
  }
  private zoom(dir: number) {
    this.drag = null;
    this.state.tools = false;
    if (this.state.cinematic && ((dir < 0 && this.state.zoom <= 0.78) || (dir > 0 && this.state.zoom >= 2.37))) return;
    const change = zoomStep(this.state, dir);
    if (change) {
      if (overlay(this.state)) this.directory('dir-close');
      if (change === 'up') this.back(undefined, true);
      else this.activate(change);
    } else if (this.width && this.height) {
      const { w, h } = plot(this.state, this.width, this.height);
      this.limitPan(w, h);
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
      if (jump && jump.id === id) this.visit(jump.world, jump.site);
      return;
    }
    if (state.modal === 'war') {
      if (id.startsWith('dir-front-')) this.goTo(id.slice(10));
      if (id === 'dir-all' || id === 'dir-log') {
        state.filter = id.slice(4);
        state.scroll = state.row = 0;
      }
      return;
    }
    if (state.modal === 'union') return unionOrder(state, id);
    if (state.modal !== 'worlds') return;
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
      if (world) this.navigate(2, world);
      return;
    }
    if (id === 'dir-clear') {
      state.query = '';
      state.filter = 'all';
    } else if (id === 'dir-all' || state.data.sectors.some((sector) => 'dir-' + sector.id === id))
      state.filter = id.slice(4);
    state.scroll = 0;
  }
  activate(id: string) {
    if (this.closed || this.state.plan) return;
    if (this.state.cinematic || id === 'cinematic') {
      if (id === 'cinematic' && !this.state.modal) {
        this.open('');
        this.state.cinematic = !this.state.cinematic;
      }
      return;
    }
    if (id !== 'tools') this.state.tools = false;
    if (!id) return;
    const state = this.state,
      index = Number(id.split('-').at(-1));
    if (state.modal) {
      if (id.startsWith('dir-')) return this.directory(id);
      if (!overlay(state) || ['menu-panel', 'warp', 'land', 'inspect', 'open-system'].includes(id)) return;
      const same = id === tool[state.modal];
      this.directory('dir-close');
      if (same) return;
    }
    if (id === 'rendezvous') {
      const call = state.signals?.incoming(state.data);
      if (call) this.visit(call.world, call.site);
      return;
    }
    if (id === 'ping') {
      if (state.signals?.canMark)
        state.signals.mark(state.world.id, state.level === 3 ? state.world.regions[state.site]?.id : undefined);
      return;
    }
    if (id === 'tools' || id === 'details') {
      const active = !state[id];
      this.open('');
      state[id] = active;
      return;
    }
    if (id.startsWith('system-')) {
      const system = id.slice(7);
      const world =
        state.world.system === system ? state.world : state.data.worlds.find((body) => body.system === system);
      if (world) this.navigate(2, world);
      return;
    }
    if (id === 'bridge') {
      this.closed = true;
      return;
    }
    if (/^level-[0-3]$/.test(id) && index <= state.level) {
      this.back(index as ChartState['level']);
      return;
    }
    if (id === 'up' || id === 'return') {
      if (state.level) this.back();
      else this.journey.centre();
      return;
    }
    if (id === 'land') {
      const site = groundSite(state);
      if (state.level !== 3 || !site || state.at !== state.world || refusal(state)) return;
      state.plan = site;
      return;
    }
    if (id === 'open-system') {
      this.navigate(2);
      return;
    }
    if (id === 'position' && state.at) {
      if (state.level === 3) this.journey.centre();
      else this.visit(state.at);
      return;
    }
    if (id === 'inspect') {
      if (state.level < 3 && passage(state) === 'inspect')
        this.visit(state.world, state.level === 2 ? state.site : undefined);
      return;
    }
    if (id === 'warp') {
      if (state.level === 3 || passage(state) !== 'warp') return;
      state.course = state.world.name;
      this.closed = true;
      return;
    }
    if (id.startsWith('sector-')) {
      const fan = state.map.sectors.find((item) => item.id === id.slice(7));
      if (!fan) return;
      const world =
        state.sector.id === fan.id && state.world.regions.length
          ? state.world
          : state.data.worlds.find((item) => item.id === fan.territories[0]?.worldId);
      if (world) this.navigate(1, world);
      return;
    }
    if (id.startsWith('cell-') || id.startsWith('planet-') || id.startsWith('world-')) {
      const world = state.data.worlds.find((item) => item.id === id.slice(id.indexOf('-') + 1));
      if (!world) return;
      if (state.world === world) {
        if (state.level === 2) this.activate(world === state.at ? 'inspect' : 'zoom-in');
        else this.navigate(2);
        return;
      }
      if (state.level === 3) this.navigate(2, world);
      else select(state, world);
      return;
    }
    if (state.level === 3 && id.startsWith('site-') && state.world.regions[index]) {
      state.site = index;
      this.journey.focus();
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
    if (id === 'union' && state.union) this.open('union');
    if (id === 'index') this.open('worlds');
    if (id === 'legend') this.open('guide');
    if (id === 'overlay') state.borders = !state.borders;
    if (id === 'camera' && state.level <= 1) this.journey.swivel();
    if (id === 'center') this.journey.centre();
    if (id === 'zoom-in' || id === 'zoom-out') this.zoom(id === 'zoom-in' ? 1 : -1);
    if (id === 'layer-cycle')
      state.layer = state.layer === 'terrain' ? 'power' : state.layer === 'power' ? 'lattice' : 'terrain';
    else if (id.startsWith('layer-')) state.layer = id.slice(6) as ChartState['layer'];
  }
  private key(key: string, shown = '') {
    const state = this.state;
    if (state.cinematic) {
      if (['escape', 'h', 'backspace', 'enter'].includes(key.toLowerCase())) this.activate('cinematic');
      else if (['+', '=', '-'].includes(key)) this.zoom(key === '-' ? -1 : 1);
      return;
    }
    if (key === 'Backspace' && (state.details || state.tools)) key = 'Escape';
    if (state.modal === 'worlds' && state.searchKeys && (key === 'Enter' || key === 'Escape')) {
      state.searchKeys = false;
      return;
    }
    if (key === 'Escape' || key === 'Enter') {
      if (state.tools) return this.activate('tools');
      if (state.details && key === 'Escape') return this.activate('details');
    }
    if (key === 'Escape') return this.activate(state.modal ? 'dir-close' : state.level ? 'up' : 'bridge');
    if (state.modal === 'council') {
      if (key === 'Enter' && order(state) !== shown) return;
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
      const step = Math.min(this.briefPage, PAGE);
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
    const lower = key.toLowerCase();
    if (lower === 'b') return this.activate('bridge');
    if (lower === 'i') return this.activate('details');
    if (lower === 'm') return this.activate('index');
    if (lower === '?') return this.activate('legend');
    if (lower === 'u') return this.activate('union');
    if (state.theater) {
      if (lower === 'f' && state.modal !== 'war') return this.activate('war');
      if (lower === 'c') return this.activate('council');
      if (lower === 'l') return this.activate('fleets');
    }
    if (state.modal === 'war' && state.theater) {
      this.report(key, fightsOf(state.theater));
      return;
    }
    if (state.modal === 'union') return unionKey(state, key);
    if (state.modal) return;
    if (key === ' ') return this.activate('position');
    if (lower === 'q' || lower === 'e') {
      if (state.level === 0) this.journey.spin(lower === 'q' ? -30 : 30);
      return;
    }
    const ids: Record<string, string> = {
      enter:
        state.level <= 1 ? 'open-system' : state.level === 2 ? passage(state) : groundSite(state) ? 'land' : 'return',
      h: 'cinematic',
      p: 'ping',
      j: 'rendezvous',
      t: 'camera',
      home: 'center',
      g: 'level-0',
      '+': 'zoom-in',
      '=': 'zoom-in',
      '-': 'zoom-out',
      backspace: 'up',
    };
    const action = ids[lower];
    if (action && (!commits(action) || order(state) === shown)) this.activate(action);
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
      if (next && next !== state.world) {
        select(state, next);
        this.journey.retarget();
      }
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
    this.width = width;
    this.height = height;
    const shown = order(state);
    const outside = () => this.x < 0 || this.y < 0 || this.x >= width || this.y >= height;
    let stale = false;
    let stage = plot(state, width, height);
    const inMap = (x: number, y: number, id = pick(x, y)) =>
      x >= stage.x &&
      x < stage.x + stage.w &&
      y >= stage.y &&
      y < stage.y + stage.h &&
      id !== 'menu-panel' &&
      !id.startsWith('dir-') &&
      (!state.modal || overlay(state));
    for (const event of events) {
      if (event.kind === 'blur') {
        this.drag = null;
        this.lastWheel = -1;
        state.hover = '';
        continue;
      }
      if (this.closed || state.plan) return;
      if (event.kind === 'key' && event.down) {
        if (event.repeat && (event.key !== 'Backspace' || state.modal !== 'worlds')) continue;
        this.drag = null;
        if (event.code) state.touched = false;
        this.key(event.key, shown);
        stale = true;
      }
      // Hit tests and gesture bounds both follow the current chart, even for two actions in a single frame.
      if (stale && (event.kind === 'wheel' || event.kind === 'pinch' || (event.kind === 'press' && event.down))) {
        refresh?.();
        stage = plot(state, width, height);
        stale = false;
      }
      if (event.kind === 'wheel' || event.kind === 'pinch') {
        if (outside()) continue;
        this.drag = null;
        state.hover = '';
        stale = true;
        const { x, y } = this;
        if (event.kind === 'pinch') {
          const { dx: across, dy: down } = event;
          if (inMap(x - across, y - down) && inMap(x + across, y + down)) this.zoom(event.dir);
        } else if (!inMap(x, y)) this.scroll(event.dy);
        else if (event.dy && state.time - this.lastWheel > 0.09) {
          this.zoom(event.dy > 0 ? -1 : 1);
          this.lastWheel = state.time;
        }
      }
      if (event.kind === 'press') {
        if (outside()) {
          this.drag = null;
          continue;
        }
        stale = !event.down;
        state.touched = event.touch;
        const id = state.cinematic ? '' : pick(this.x, this.y);
        if (event.down) {
          const action = !inMap(this.x, this.y, id)
            ? 'scroll'
            : id && !/^(cell|site|planet|sector)-/.test(id)
              ? 'press'
              : state.level === 3
                ? 'orbit'
                : state.level === 0 && state.zoom === 1
                  ? 'turn'
                  : 'pan';
          this.drag = { x: this.x, y: this.y, id, action, moved: false, order: shown };
        } else {
          const drag = this.drag;
          if (drag && !drag.moved && id === drag.id && (!commits(id) || order(state) === drag.order))
            this.activate(state.cinematic ? 'cinematic' : id);
          this.drag = null;
        }
      }
      if (event.kind !== 'move') continue;
      const drag = this.drag;
      this.x = event.x;
      this.y = event.y;
      // Pointer capture still delivers motion over the visible deck. Once a
      // gesture leaves the hologram, neither a release nor re-entry can commit it.
      if (outside()) {
        this.drag = null;
        state.hover = '';
        continue;
      }
      state.hover = pick(this.x, this.y);
      if (!drag) continue;
      const across = this.x - drag.x,
        downward = this.y - drag.y;
      if (!drag.moved && Math.hypot(across, downward) < 5) continue;
      drag.moved = true;
      if (drag.action !== 'press') state.tools = false;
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
          this.journey.spin((across * 225) / stage.w, true);
          break;
        case 'orbit':
          this.journey.orbit((across * 4) / stage.w, (downward * 4) / stage.h);
          break;
        case 'pan':
          state.panX += across;
          state.panY += downward;
          this.limitPan(stage.w, stage.h);
          break;
      }
    }
  }
  step(dt: number, reduced = false) {
    this.journey.step(dt, reduced);
  }
}
