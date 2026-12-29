import { focusSite } from './conquestOrbit.ts';
import { preferredSite, type ChartState, type Campaign, type Topology, type World } from './conquestTypes.ts';

export function initial(data: Campaign, map: Topology): ChartState {
  const world = data.worlds[0]!;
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
  state.tools = state.details = false;
  delete state.inspectedRegion;
  state.world = world;
  state.system = state.data.systems.find((system) => system.id === world.system)!;
  state.sector = state.data.sectors.find((sector) => sector.id === state.system.sector)!;
  state.site = world === state.at ? localSite(state) : 0;
  state.lift = 0;
  state.scroll = 0;
  state.hover = '';
}

function localSite(state: ChartState) {
  // A guest may still have a previous landing while the leader has chosen another.
  const choice = state.guest && state.chosen;
  if (choice) {
    const index = state.world.regions.findIndex((region) => region.id === choice.at);
    if (index >= 0) return index;
  }
  return preferredSite(state);
}

type Level = ChartState['level'];
function view(state: ChartState) {
  const { world, site, inspectedRegion, level, panX, panY, zoom, yaw, overhead, lat, lon } = state;
  return { world, site, inspectedRegion, level, panX, panY, zoom, yaw, overhead, lat, lon };
}
type Frame = {
  view: ReturnType<typeof view>;
  target: string | undefined;
  scroll: number;
  turn: number;
  tilt: number;
};

/** Keep only views the player visited. A chart return must never roll back
 * the berth, mission, war, report or authority to an earlier frame. */
export class ChartJourney {
  private readonly state: ChartState;
  private history: Frame[] = [];
  private berth: World | null = null;
  private turn = 0;
  private tilt = 0;
  private rotation: { lon: number; lat: number } | null = null;
  constructor(state: ChartState) {
    this.state = state;
  }

  resume() {
    const { state } = this;
    this.history = [];
    // Resolve the bearing only after the vessel reaches the requested orbit.
    // This moves the camera once and never chooses a mission or changes a leader's orders.
    const { at: berth, course, inspectedRegion } = state;
    const arrival =
      inspectedRegion &&
      berth &&
      course === berth.name &&
      !state.guest &&
      !berth.regions.some(({ id }) => id === state.landing?.at || id === state.chosen?.at)
        ? berth.regions.findIndex(({ id }) => id === inspectedRegion)
        : -1;
    delete state.inspectedRegion;
    delete state.course;
    delete state.plan;
    if (state.at && (state.at !== this.berth || state.at.regions.length)) select(state, state.at);
    if (arrival >= 0) state.site = arrival;
    this.berth = state.at;
    state.yaw = this.turn = 0;
    state.overhead = this.tilt = 0;
    this.show(state.at?.regions.length ? 3 : 0);
  }
  private show(level: Level) {
    this.state.level = level;
    this.rotation = null;
    this.centre();
  }
  enter(level: Level, scroll: number, world = this.state.world, site?: number) {
    const { state, turn, tilt } = this;
    const change = state.level !== level || (level === 2 && state.system.id !== world.system);
    if (change || world !== state.world) {
      // A return to a familiar location via a shortcut must not make a loop.
      this.history = this.history.filter(
        ({ view }) =>
          !(view.level === state.level && view.world === state.world) &&
          !(view.level === level && view.world === world),
      );
      this.history.push({ view: view(state), target: state.zoomTarget, scroll, turn, tilt });
    }
    if (world !== state.world) select(state, world);
    if (site !== undefined && world.regions[site]) {
      state.site = site;
      if (world !== state.at) state.inspectedRegion = world.regions[site].id;
    } else if (level === 3) state.site = localSite(state);
    else if (level === 2) delete state.inspectedRegion;
    if (change) this.show(level);
    else if (level === 3) this.focus();
    else this.retarget();
  }
  back(level?: Level, zooming = false) {
    const { state, history } = this;
    const index = history.findLastIndex(
      ({ view }) =>
        (level === undefined ? !zooming || view.level < state.level : view.level === level) &&
        (view.level !== 3 || state.at === view.world),
    );
    const frame = history[index];
    if (!frame) {
      // A fresh chart can start in orbit, with no previous visit to restore.
      const parent = level ?? (state.level === 3 ? 2 : state.level === 2 && state.world.regions.length ? 1 : 0);
      this.history = history.filter(({ view }) => view.level < parent);
      this.show(parent === 1 && !state.world.regions.length ? 0 : parent);
      return;
    }
    history.length = index;
    const { world, site, inspectedRegion } = state;
    if (frame.view.world !== world) select(state, frame.view.world);
    Object.assign(state, frame.view);
    if (world === state.world && state.level !== 3) {
      state.site = site;
      if (inspectedRegion) state.inspectedRegion = inspectedRegion;
      else delete state.inspectedRegion;
    }
    state.scroll = frame.scroll;
    this.turn = frame.turn;
    this.tilt = frame.tilt;
    this.rotation = null;
    if (frame.target) state.zoomTarget = frame.target;
    else delete state.zoomTarget;
    // Zooming out should not re-enter a parent at the magnification that
    // opened its child. The explicit Back command restores the exact scale.
    if (zooming && state.zoom > 1) this.resetScale();
  }
  private resetScale() {
    const { state } = this;
    state.zoom = 1;
    delete state.zoomTarget;
    state.panX = state.panY = 0;
  }
  centre() {
    const { state } = this;
    this.resetScale();
    this.turn = 360 * Math.round(state.yaw / 360);
    if (state.level === 3) this.focus();
  }
  retarget() {
    const { state } = this;
    if (state.zoom !== 1) state.zoomTarget = state.world.id;
    state.panX = state.panY = 0;
  }
  swivel() {
    this.tilt = 1 - this.tilt;
    this.centre();
  }
  spin(degrees: number, immediate = false) {
    const { state } = this;
    if (immediate) this.turn = state.yaw += degrees;
    else {
      if (state.zoom !== 1) this.centre();
      this.turn += degrees;
    }
  }
  focus() {
    this.rotation = focusSite(this.state.world, this.state.site);
  }
  orbit(across: number, down: number) {
    this.rotation = null;
    this.state.lon -= across;
    this.state.lat = Math.max(-1.52, Math.min(1.52, this.state.lat - down));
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
