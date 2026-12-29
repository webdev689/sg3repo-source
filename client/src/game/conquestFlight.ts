// One continuous camera over the live projections. No captured frames: moving
// worlds, fronts and landing pins are drawn by the same paths as at rest.
import { camera } from './conquestProjection.ts';
import { tableAnchor } from './conquestTable.ts';
import { orbitAnchor } from './conquestOrbit.ts';
import { plot } from './conquestHud.ts';
import type { Bounds, ChartState, World } from './conquestTypes.ts';

const { abs, atan2, cos, exp, log, min, max, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const limit = (n: number) => min(1, max(0, n));
const ease = (n: number) => n * n * (3 - 2 * n);
const blend = (n: number, start: number, end: number) => ease(limit((n - start) / (end - start)));
type Globe = { id: string; x: number; y: number; radius: number; lon: number; lat: number; opacity: number };
export type Lens = {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  active: boolean;
  globe?: Globe;
};
export type Atmosphere = { sector: number; orbit: number };
export const still: Lens = { x: 0, y: 0, scale: 1, opacity: 1, active: true };
/** HUD anchors are CSS coordinates, while chart functions return local bounds. */
export function screenBounds(bounds: Bounds | undefined, lens: Lens): Bounds | undefined {
  if (!bounds) return;
  return {
    x: lens.x + bounds.x * lens.scale,
    y: lens.y + bounds.y * lens.scale,
    w: bounds.w * lens.scale,
    h: bounds.h * lens.scale,
  };
}
type Layer = { view: ChartState; lens: Lens };
type Scene = { layers: Layer[]; sky: Atmosphere; view: ChartState };
type Journey = {
  start: number;
  duration: number;
  source: Scene;
  world: World;
  origin: Globe | undefined;
  prior: number;
};
const levelOf = (view: ChartState) =>
  view.level === 0
    ? 'galaxy'
    : view.level === 1
      ? 'sector-' + view.sector.id
      : view.level === 2
        ? 'system-' + view.system.id
        : 'orbit-' + view.world.id;
const air = (view: ChartState): Atmosphere => ({ sector: view.level === 0 ? 0 : 1, orbit: view.level === 3 ? 1 : 0 });
function angle(a: number, b: number, t: number) {
  const delta = b - a;
  return a + atan2(sin(delta), cos(delta)) * t;
}
function subject(state: ChartState, box: Bounds, world: World): Globe | undefined {
  const mark = state.level < 2 ? tableAnchor(state, box, world) : orbitAnchor(state, box, world);
  if (!mark || mark.w <= 0) return;
  const radius = mark.w / 2;
  const { time } = state;
  const home = world.id === state.map.hub;
  const index =
    state.level === 2 ? state.data.worlds.filter((item) => item.system === state.system.id).indexOf(world) : 0;
  const lon =
    state.level === 3
      ? state.lon
      : state.level === 2
        ? world.kind === 'raum'
          ? 0.06 * sin(time * 0.21)
          : 0.088 * time + index * 0.37
        : home
          ? sin(time * 0.15) * 0.38
          : (world.seed % 8) + 0.083 * time;
  const lat = state.level === 3 ? state.lat : state.level === 2 ? 0.1 : home ? 0.44 : 0.18;
  return { id: world.id, x: mark.x + radius, y: mark.y + radius, radius, lon, lat, opacity: 1 };
}
function locate(layer: Layer, width: number, height: number, world: World) {
  const { view, lens } = layer;
  if (lens.globe?.id === world.id) return lens.globe;
  const mark = subject(view, plot(view, width, height), world);
  if (!mark) return;
  return {
    ...mark,
    x: mark.x * lens.scale + lens.x,
    y: mark.y * lens.scale + lens.y,
    radius: mark.radius * lens.scale,
    opacity: lens.opacity,
  };
}
function centered(width: number, height: number) {
  return { x: width * 0.5, y: height * 0.46 };
}
function route(source: Scene, state: ChartState, width: number, height: number): Journey {
  const entering = state.level > source.view.level;
  const world = entering ? state.world : source.view.world;
  let origin: Globe | undefined;
  let prior = 0;
  let weight = 0;
  for (const [i, layer] of source.layers.entries()) {
    const candidate = locate(layer, width, height, world);
    if (candidate && candidate.opacity >= weight) {
      weight = candidate.opacity;
      origin = candidate;
      prior = i;
    }
  }
  const distance = abs(state.level - source.view.level);
  const duration = (state.level === 3 || source.view.level === 3 ? 0.54 : 0.44) + 0.038 * max(0, distance - 1);
  return { source, start: state.time, duration, world, origin, prior };
}
function interpolate(first: Globe, last: Globe, t: number) {
  return {
    id: last.id,
    x: mix(first.x, last.x, t),
    y: mix(first.y, last.y, t),
    radius: exp(mix(log(first.radius), log(last.radius), t)),
    lon: angle(first.lon, last.lon, t),
    lat: mix(first.lat, last.lat, t),
    opacity: 1,
  };
}

function alignSurface(view: ChartState, width: number, height: number, globe: Globe, lens: Lens) {
  const site = subject(view, plot(view, width, height), view.world);
  if (!site) return;
  lens.scale = globe.radius / site.radius;
  lens.x = globe.x - site.x * lens.scale;
  lens.y = globe.y - site.y * lens.scale;
}

// Retain a single continuous mesh on both sides of the scale change. The hub
// is solved from the tracked planet so a turn never swings the target away.
function traverse(
  source: Scene,
  view: ChartState,
  world: World,
  globe: Globe,
  width: number,
  height: number,
  t: number,
  progress: number,
): Scene | undefined {
  const first = source.layers[0];
  if (!first || source.layers.length !== 1 || first.view.level > 1 || view.level > 1 || first.lens.scale !== 1) return;
  const fan = view.map.sectors.find((sector) => sector.territories.some((tile) => tile.worldId === world.id));
  const tile = fan?.territories.find((tile) => tile.worldId === world.id);
  if (
    !fan ||
    !tile ||
    (view.level === 1 && view.sector.id !== fan.id) ||
    (first.view.level === 1 && first.view.sector.id !== fan.id)
  )
    return;
  const a = camera(first.view, plot(first.view, width, height)),
    b = camera(view, plot(view, width, height));
  const deg = Math.PI / 180;
  const bearing = angle(a.axis(fan) * deg, b.axis(fan) * deg, t) / deg;
  const spread = mix(a.spread, b.spread, t),
    flat = mix(a.flat, b.flat, t);
  const radius = exp(mix(log(a.radius), log(b.radius), t));
  const theta = (bearing + tile.anchor[0] * spread) * deg,
    distance = radius * tile.anchor[1];
  const depth = mix(source.sky.sector, view.level, t);
  const framing = {
    sector: fan.id,
    bearing,
    spread,
    flat,
    radius,
    depth,
    x: globe.x - distance * cos(theta),
    y: globe.y - distance * flat * sin(theta),
  };
  const live = { ...view, level: progress < 0.49 ? first.view.level : view.level, framing };
  const lens = { ...still, active: progress > 0.66, globe };
  return { view, layers: [{ view: live, lens }], sky: { sector: depth, orbit: 0 } };
}

function travel(journey: Journey, view: ChartState, width: number, height: number, progress: number): Scene {
  const { source, origin, world, prior } = journey;
  const final = subject(view, plot(view, width, height), world);
  const inward = view.level > source.view.level;
  const t = ease(progress);
  const globe = origin && final ? interpolate(origin, final, t) : undefined;
  if (globe && view.level < 2 && source.view.level < 2) {
    const chart = traverse(source, view, world, globe, width, height, t, progress);
    if (chart) return chart;
  }
  const start = origin ?? centered(width, height),
    end = final ?? centered(width, height);
  const x = mix(start.x, end.x, t),
    y = mix(start.y, end.y, t);
  const sky = air(view);
  // Keep both fields near their natural magnification. The world itself
  // tracks the full logarithmic change in angular size, even on a direct jump.
  const change = origin && final ? max(-1.1, min(1.1, log(final.radius / origin.radius))) : inward ? 0.72 : -0.72;
  const grow = exp(change * t),
    shrink = exp(change * (t - 1));
  // Galaxy and sector use different angular spreads. Never show two
  // orientations of the same territory at once, even after a reversal.
  // The tracked globe has its own opacity and remains lit across the handoff.
  const plates = view.level < 2 && source.layers.some(({ view: old }) => old.level < 2);
  const fade = blend(progress, 0.14, plates ? 0.49 : 0.61),
    reveal = blend(progress, plates ? 0.49 : 0.37, 0.84);
  const layers: Layer[] = [];
  for (const [index, layer] of source.layers.entries()) {
    const { lens } = layer;
    const opacity = lens.opacity * (1 - fade);
    const track = globe && (index === prior || lens.globe?.id === globe.id);
    const keep = track
      ? (lens.globe?.id === globe?.id && lens.globe ? lens.globe.opacity : lens.opacity) *
        (1 - blend(progress, 0.49, 0.84))
      : (lens.globe?.opacity ?? 0) * (1 - fade);
    if (opacity < 0.002 && keep < 0.002) continue;
    const old = { ...layer.view, time: view.time, hover: '' };
    if (globe && track && old.level === 3) {
      old.lon = globe.lon;
      old.lat = globe.lat;
    }
    const departing: Lens = {
      scale: lens.scale * grow,
      x: x + (lens.x - start.x) * grow,
      y: y + (lens.y - start.y) * grow,
      opacity,
      active: false,
    };
    if (globe && track) {
      departing.globe = { ...globe, opacity: keep };
      if (old.level === 3) alignSurface(old, width, height, globe, departing);
    }
    // When the pilot changes destinations while zooming, the previous
    // subject is still in the air. Carry it out with its own field.
    if (!track && lens.globe) {
      const previous = lens.globe;
      departing.globe = {
        ...previous,
        x: x + (previous.x - start.x) * grow,
        y: y + (previous.y - start.y) * grow,
        radius: previous.radius * grow,
        opacity: previous.opacity * (1 - fade),
      };
    }
    layers.push({ view: old, lens: departing });
  }
  const arriving: Lens = {
    scale: shrink,
    x: x - end.x * shrink,
    y: y - end.y * shrink,
    opacity: reveal,
    active: reveal >= 0.5,
  };
  if (globe) arriving.globe = { ...globe, opacity: blend(progress, 0.26, 0.67) };
  // On the globe, all region polygons, markers and the drawn surface must
  // use the exact same tangent frame throughout the approach.
  const live = globe && view.level === 3 ? { ...view, lon: globe.lon, lat: globe.lat } : view;
  if (globe && view.level === 3) alignSurface(live, width, height, globe, arriving);
  layers.push({ view: live, lens: arriving });
  return {
    view,
    layers,
    sky: { sector: mix(source.sky.sector, sky.sector, t), orbit: mix(source.sky.orbit, sky.orbit, t) },
  };
}

export class ChartFlight {
  private shown?: Scene;
  private crossing: Journey | undefined;
  private width = 0;
  private height = 0;

  frame(state: ChartState, width: number, height: number, steady: boolean, present: boolean) {
    const before = this.shown;
    let run = this.crossing;
    const reset =
      steady ||
      !before ||
      state.time < before.view.time ||
      this.width !== width ||
      this.height !== height ||
      state.cinematic !== before.view.cinematic ||
      !!state.modal ||
      !!state.details ||
      !!before.view.modal ||
      !!before.view.details;
    if (reset) run = undefined;
    else if (levelOf(state) !== levelOf(before.view)) {
      // Mid-flight back or another dive inherits the last *displayed* pose.
      // Retain at most two source fields, never an unbounded trail of views.
      const layers = before.layers.filter(
        (layer) => layer.lens.opacity > 0.01 || (layer.lens.globe?.opacity ?? 0) > 0.02,
      );
      if (layers.length > 2) layers.sort((a, b) => b.lens.opacity - a.lens.opacity).length = 2;
      run = route({ ...before, layers }, state, width, height);
      const back = layers.find((item) => levelOf(item.view) === levelOf(state));
      if (back)
        run.duration *=
          1 - 0.72 * (back.view.framing ? 1 - abs(back.view.framing.depth - state.level) : back.lens.opacity);
    }
    const age = run ? limit((state.time - run.start) / run.duration) : 1;
    if (age >= 1) run = undefined;
    const view = { ...state };
    const frame = run ? travel(run, view, width, height, age) : undefined;
    if (present) {
      this.width = width;
      this.height = height;
      this.shown = frame ?? { view, layers: [{ view, lens: still }], sky: air(view) };
      this.crossing = run;
    }
    return frame && { ...frame, progress: age };
  }
}
