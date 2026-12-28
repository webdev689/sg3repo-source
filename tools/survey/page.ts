import { journeys } from './drives.ts';
import { fieldTrip } from './fieldTrip.ts';
import { loadRegion } from './regionLoader.ts';
// The survey: a standalone page that generates an Operations region, maps it, and flies through it. It plays no
// mission and reaches no server. `npm run survey` builds it into one file.
import { fromAbove } from './flight.ts';
import { fieldControls } from './fieldControls.ts';
import { fieldWorker, fieldAccess, fieldUnavailable } from './fieldWorker.ts';
import * as controls from './controls.ts';
import { herbarium } from './herbarium.ts';
import { deploy, missionTypes, type Deployment } from '../../client/src/mission/operations/deployments.ts';
import { surveyCover } from './naturalViews.ts';
import { defaults, formations, type Shape } from '../../client/src/mission/operations/geography.ts';
import { type XZ } from '../../client/src/mission/operations/land.ts';
import type { Site } from '../../client/src/mission/operations/layout.ts';
import { heldPlace } from '../../client/src/mission/operations/holdPlan.ts';
import { describe, displayPlan, pickOnMap, routeRail, roadRail, closedRoad, worlds, type Rail } from './surveyMap.ts';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { orders, provinces } from '../../client/src/mission/operations/provinces.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { baseMap, drawMap, drawMini, side, type Route } from './chart.ts';
import { fieldMenu } from './fieldMenu.ts';
import { highwayRide, walkingViews, pointOnFoot } from './fieldStops.ts';
import { Hands } from './hands.ts';
import type { Assets, Draw, Extent, Frame, Hit } from './messages.ts';
import { fieldCaption, sayCaption, testCaption, flightCaption } from './tripCaption.ts';
import { hasPlot, plotRail, studySeed, shot, viewKeys } from './views.ts';

declare const ASSETS: Assets;
declare const WORKER: string;

const { hide, find, button, input, list, canvas, pen, say, press, lit, show, whole } = controls;

/** The landform whose region has a walled place to hold in it, for the list of them. */
const walled = 'Walled place';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let world = ASSETS.study ? 0 : provinces.findIndex((p) => p.id === 'spar'),
  region: Region,
  site: Deployment,
  cover: Uint8Array,
  base: HTMLCanvasElement | undefined;
let actual = -1;
let travel: 'drive' | 'foot' = 'drive',
  closed = -1,
  route: Route,
  selected: Site;
let view = 'city',
  along = 0.41,
  cam: Camera | undefined,
  rail: Rail | undefined,
  epoch = 0;
let showRoute = false,
  pickStart = false;
let mapped = true,
  free = false,
  walking = false,
  touring = false,
  testing = false,
  still = calm;
let ready = false,
  generation = 0,
  busy = false,
  time = 0,
  fieldTime = 0;
let gaps: string[] = [];
const hits: Hit[] = [];

// The map and the brief.

function drawCharts() {
  if (!base) return;
  drawMap(pen('map'), site, base, { route, closed: actual, selected: selected.kind, gaps, showRoute });
  drawMini(pen('mini'), site, canvas('map'), cam);
}
function select(next: Site) {
  selected = next;
  for (const { kind } of site.sites) lit('site-' + kind, kind === next.kind);
  say('objective', orders[next.kind][1]);
  drawCharts();
}
function plan() {
  if (!site || preparing) return;
  actual = trip.plan(site, time, closed);
  route = displayPlan(site, travel, actual);
  select(selected);
}
/** Closes the main road whose loss sends the route furthest round, or opens the one that is closed. */
function closeRoad() {
  if (!site || preparing) return;
  manualClosure = true;
  closed = closed < 0 ? closedRoad(site, travel) : -1;
  plan();
}

/** The brief of the region and its order. The land, its damage and the closed road outlast a change of order. */
function brief() {
  if (!region || preparing) return;
  site = deploy(region, list('mode').value as (typeof missionTypes)[number], whole(input('orderSeed').value, 99999));
  input('orderSeed').value = String(site.missionSeed);
  // A user-selected roadblock belongs to the survey. Only use the issued closure when there is no override.
  if (!manualClosure) closed = site.brief.closed;
  selected = site.itinerary[1]!;
  describe(site, walled);
  trip.menu();
  fieldMenu(site, ready, select, visit);
  fieldAccess(ready, ready && !preparing && !!site);
  plan();
  look(site.brief.mode !== 'Operations' ? site.brief.view : ASSETS.study && hasPlot(site) ? 'growth' : 'verge');
}

let manualClosure = false;
let pending = 0,
  preparing = false;
/** Only the most recently requested survey can replace the map. */
function survey(seed: number, land = list('formation').value) {
  if (pending) autoStart = false;
  trip.stop();
  trip.silence();
  const held = land === walled,
    shape = held ? 'Fallen city' : (land as Shape);
  list('world').value = String(world);
  list('formation').value = land;
  input('seed').value = String(seed);
  show('loading', true);
  controls.preparingMap(true);
  field.pause();
  hits.length = 0;
  hands.release();
  show('surveyError', false);
  say('shape', 'Preparing the land');
  const revision = ++pending;
  preparing = true;
  button('toField').disabled = true;
  void loadRegion(world, seed, shape, Number(list('size').value) as Extent, held)
    .then((next) => {
      if (!next || revision !== pending) return;
      const first = !base,
        province = next.province;
      const nextCover = surveyCover(next);
      const nextMap = baseMap(next, Object.assign(document.createElement('canvas'), { width: side, height: side }));
      if (region !== next) {
        generation++;
        field.resend();
        manualClosure = false;
        gaps = [];
      }
      region = next;
      preparing = false;
      button('toField').disabled = !ready;
      cover = nextCover;
      base = nextMap;
      list('weather').options[3]!.text = province.storm;
      controls.preparingMap(false);
      brief();
      if (ready && first) open(false);
    })
    .catch((error: unknown) => {
      if (revision !== pending) return;
      console.warn(error);
      preparing = false;
      controls.preparingMap(false);
      show('loading', false);
      // The previous survey remains drawable only with its own request parameters.
      if (region) {
        world = provinces.findIndex((p) => p.id === region.province.id);
        worlds(world);
        list('world').value = String(world);
        list('size').value = String(region.radius);
        input('seed').value = String(region.seed);
        list('formation').value = heldPlace(region) ? walled : region.shape;
        brief();
      }
      button('toField').disabled = !ready || !base;
      open(true);
      show('surveyError', true);
      say(
        'surveyError',
        region
          ? 'Could not load that landing. Returned to the previous map.'
          : 'Could not load the map. Choose another landing or seed.',
      );
    });
}

function namedSite(at: string) {
  const site = landing(at);
  if (!site) return;
  list('size').value = '1024';
  survey(site.seed, site.shape);
}
const home = () => {
  const { id, terrain } = provinces[world]!;
  const sites = worlds(world);
  if (ASSETS.study) survey(studySeed, defaults[terrain]);
  else namedSite(Object.keys(journeys).find((key) => key.startsWith(id + '/')) ?? sites[0]!);
};

// The field.

function open(map: boolean) {
  if (!map && (!ready || preparing || !site)) return;
  mapped = map;
  hits.length = 0;
  if (map) {
    trip.stop();
    trip.silence();
    hide(false);
  }
  field.pause();
  lit('toMap', map);
  lit('toField', !map);
  show('survey', map);
  show('field', !map);
  pickStart = false;
  lit('pickStart', false);
  say('pickStart', 'Walk from map');
  hands.release();
  if (!map) return;
  tour(false);
  drawCharts();
}
const caption = () => sayCaption(site, view, rail, along);
/** Goes to a view, on foot, in the air or on a rail, and lets go of whatever the eye was doing. */
function look(key: string, led?: Rail, from = 0.41) {
  trip.stop();
  epoch++;
  hits.length = 0;
  view = key;
  along = from;
  rail = led;
  if (!rail && key === 'arterial') {
    rail = highwayRide(site);
    along = 0;
  }
  if (!rail && key === 'growth') rail = plotRail(site);
  if (!rail && key === 'gallery') {
    const top = site.landmarks.find(({ kind }) => kind === 'mine')?.y ?? site.brief.centre.y;
    const at = (t: number) => shot(site, 'gallery', t);
    rail = { seconds: 18, at, says: (t) => Math.round(top - at(t).y) + ' m below the hoist' };
    along = 0.065;
  }
  cam = rail?.at(along) ?? shot(site, key, along);
  list('view').value = key;
  test(['breach', 'dockyard', 'earth', 'rail'].includes(key));
  walking = walkingViews.includes(key);
  fly(walking);
  tour(false);
  caption();
}
function visit(key: string) {
  if (!site || preparing) return;
  look(key);
  open(false);
}
function fly(on: boolean) {
  hits.length = 0;
  free = on && view !== 'gallery';
  walking &&= free;
  field.reset(walking);
  flightCaption(free, walking, view);
  hands.release();
}
function tour(on: boolean) {
  touring = on;
  lit('tour', on);
  say('tour', on ? 'Stop' : 'Tour');
}
function test(on: boolean) {
  hits.length = 0;
  testing = on;
  testCaption(on, view);
}
function strike(kind: Hit['kind'], aim: Hit['aim'] = [0.5, 0.5]) {
  tour(false);
  if (mapped || preparing || !ready || view === 'gallery') return;
  if (kind === 'restore') hits.length = 0;
  if (hits.length < 12) hits.push({ kind, aim });
}
const stepView = (by: number) => {
  const keys = viewKeys(site);
  look(keys[(keys.indexOf(view) + by + keys.length) % keys.length]!);
};

function followRoute() {
  if (!site || preparing) return;
  look('over', routeRail(site, route, travel), 0);
  open(false);
  tour(true);
}
function advance(dt: number) {
  const seconds = rail?.seconds ?? 6;
  along += dt / seconds;
  if (along < 1) {
    if (rail) cam = rail.at(along);
    else cam = shot(site, view, along);
    if (rail) caption();
  } else if (rail) {
    along = 1;
    cam = rail.at(1);
    caption();
    tour(false);
  } else {
    stepView(1);
    along = 0;
    tour(true);
  }
}

const hands = new Hands(canvas('render'), find('pad'), find('stick'), {
  moved: () => {
    if (!mapped && !preparing && !free) {
      tour(false);
      fly(true);
    }
  },
  tapped: (x, y) => {
    if (trip.active()) return;
    if (testing) strike('shot', [x, y]);
    else if (field.armed()) strike('shot');
  },
  turned: ({ yaw, pitch }) => {
    if (mapped || preparing || !cam || trip.active()) return;
    tour(false);
    if (!free && view !== 'gallery') fly(true);
    cam = {
      ...cam,
      yaw: cam.yaw + yaw,
      pitch: Math.max(walking ? -1.28 : -1.51, Math.min(walking ? 1.26 : 1.35, cam.pitch + pitch)),
    };
  },
  key: (key) => {
    if (trip.active()) return;
    if (key === 'm') open(!mapped);
    if (key === 'escape' && document.body.classList.contains('cinema')) return hide(false);
    if (mapped || preparing) return;
    if (key === 'escape' && free) look(view);
    if (key === 'arrowleft') stepView(-1);
    if (key === 'arrowright') stepView(1);
    if (testing && key === 'b') strike('blast');
    field.key(key);
  },
});

const field = fieldControls(hands, () => strike('shot'));
const trip = fieldTrip(
  () => {
    look('verge');
    open(false);
    field.driverView();
  },
  () => {
    hands.release();
    field.pause();
  },
  (chosen, at) => {
    world = chosen;
    worlds(chosen);
    namedSite(at);
    autoStart = true;
  },
);
function ask(dt: number): Draw {
  return trip.request({
    type: 'draw',
    generation,
    ...field.request(dt, cam, region),
    world,
    seed: region.seed,
    shape: region.shape,
    extent: region.radius as Extent,
    held: !!heldPlace(region),
    mode: site.brief.mode,
    missionSeed: site.missionSeed,
    closed,
    view,
    along,
    cam,
    epoch,
    time,
    fieldTime,
    weather: Number(list('weather').value),
    still,
    steady: calm,
    walk: walking,
    hit: hits.shift(),
  });
}
let autoStart = !ASSETS.study && location.hash !== '#manual';
let last = 0;
function animate(now: number) {
  requestAnimationFrame(animate);
  // One bounded step to a picture, so nothing jumps when a region first uploads or a tab wakes.
  const dt = Math.max(0, Math.min(1 / 15, (now - last) / 1000));
  if (busy && !mapped) return;
  last = now;
  if (preparing || mapped || document.hidden || !ready || !base) return;
  if (autoStart) {
    autoStart = false;
    trip.start();
  }
  if (trip.blocked()) return;
  if (trip.check(site, time, closed)) plan();
  fieldTime += dt;
  if (!still || trip.active()) time += dt;
  if (free && cam && !walking) cam = fromAbove(hands.move(cam, dt, false), region, view);
  if (touring) advance(dt);
  busy = true;
  drawing.draw(ask(dt));
}
function framed(frame: Frame) {
  busy = false;
  trip.persist(frame);
  if (preparing || frame.epoch !== epoch) return;
  show('loading', false);

  if (frame.gaps.join() !== gaps.join()) {
    gaps = frame.gaps;
    drawCharts();
  }
  cam = field.received(frame, cam);
  trip.frame(frame, site, time, still && !trip.active(), !mapped && !document.hidden);
  fieldCaption(frame, site, cover, free);
  drawMini(pen('mini'), site, canvas('map'), frame.cam);
}
const drawing = fieldWorker(
  canvas('render'),
  ASSETS,
  WORKER,
  (fallback) => {
    if (fallback) field.conserve();
    ready = true;
    fieldAccess(ready, ready && !preparing && !!site);
    show('refused', false);
    if (base && !preparing) open(false);
  },
  framed,
  (why, retry) => {
    console.warn(why);
    ready = busy = false;
    if (ASSETS.study) find<HTMLDetailsElement>('herbarium').open = true;
    open(true);
    fieldAccess(ready, ready && !preparing && !!site);
    fieldUnavailable(retry);
  },
);
press('retry', () => {
  show('retry', false);
  say('refused', 'Restarting the field…');
  field.resend();
  field.conserve();
  if (site) {
    gaps = [];
    look(view);
    drawCharts();
  }
  drawing.start();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    trip.silence();
    hands.release();
    hits.length = 0;
    field.pause();
  }
});

/** What the map holds under a press: a place, a crossing, a site, a road, or open ground. */
function onMap(at: XZ) {
  if (!base || preparing) return;
  if (ready && pickStart) {
    look('verge');
    cam = pointOnFoot(at, selected, site);
    say('heading', 'Map starting point');
    say('note', 'Stand near the selected point, facing the current objective.');
    open(false);
    return;
  }
  const target = pickOnMap(site, at);
  if (target.kind === 'closure') {
    manualClosure = true;
    closed = closed === target.index ? -1 : target.index;
    return plan();
  }
  if (target.kind === 'site') return select(target.site);
  if (!ready) return;
  if (target.kind === 'view') return visit(target.view);
  if (target.kind === 'road') {
    const { key, line } = roadRail(site, target.index);
    look(key, line, target.t);
  } else {
    look('over');
    const y = Math.max(site.height(at.x, at.z), 0) + 54;
    cam = { ...at, y, yaw: Math.atan2(-at.x, at.z), pitch: -0.36, fov: 0.97 };
    fly(true);
  }
  open(false);
}
controls.listWorlds(provinces, [...formations, walled], missionTypes);
press('pickStart', () => {
  if (preparing || !ready || !site) return;
  pickStart = !pickStart;
  lit('pickStart', pickStart);
  say('pickStart', pickStart ? 'Tap the map to walk' : 'Walk from map');
});
press('showRoute', () => {
  showRoute = !showRoute;
  lit('showRoute', showRoute);
  button('showRoute').setAttribute('aria-pressed', String(showRoute));
  say('showRoute', showRoute ? 'Hide route' : 'Show route');
  drawCharts();
});
press('ride', () => {
  if (preparing || !ready || !site) return;
  visit('arterial');
  tour(true);
});
press('toMap', () => open(true));
press('mini', () => open(true));
press('toField', () => open(false));
press('new', () => survey(Math.floor(Math.random() * 99999999)));
press('drive', () => ((travel = 'drive'), plan()));
press('foot', () => ((travel = 'foot'), plan()));
press('close', closeRoad);
press('trace', followRoute);
press('visit', () => selected && visit(selected.kind));
press('focus', () => site && visit(site.brief.view));
press('reroll', () => site && ((input('orderSeed').value = String((site.missionSeed + 1) % 100000)), brief()));
press('prev', () => stepView(-1));
press('next', () => stepView(1));
press('fly', () => {
  if (free && !walking) return look(view);
  walking = false;
  epoch++;
  tour(false);
  fly(true);
});
press('tour', () => {
  if (!touring && (along >= 1 || !rail)) along = 0;
  fly(false);
  tour(!touring);
});
press('hide', () => hide(true));
press('reveal', () => hide(false));
press('hold', () => controls.weatherButton((still = !still)));
press('test', () => test(!testing));
press('blast', () => strike('blast'));
press('shot', () => strike('shot'));
press('restore', () => strike('restore'));
press('walk', () => {
  if (view === 'gallery') return;
  walking = !walking;
  epoch++;
  if (walking && cam) cam = { ...cam, pitch: Math.max(-0.34, Math.min(0.25, cam.pitch)) };
  tour(false);
  fly(true);
});
controls.mapGesture(
  () => open(true),
  () => region?.radius ?? 1024,
  onMap,
);
list('world').addEventListener('change', () => {
  world = Number(list('world').value);
  home();
});
list('namedSite').addEventListener('change', () => namedSite(list('namedSite').value));
input('seed').addEventListener('change', () => survey(whole(input('seed').value, 2147483647)));
for (const id of ['formation', 'size'])
  list(id).addEventListener('change', () => survey(whole(input('seed').value, 2147483647)));
for (const id of ['mode', 'orderSeed']) find(id).addEventListener('change', brief);
list('view').addEventListener('change', () => {
  look(list('view').value);
  list('view').blur();
});
input('slide').addEventListener('input', () => {
  tour(false);
  fly(false);
  along = Number(input('slide').value) / 1000;
  cam = rail?.at(along) ?? cam;
  caption();
});

if (ASSETS.study) {
  document.title = 'Stargrim / Field flora';
  list('weather').value = '.04';
  void herbarium(find<HTMLDetailsElement>('herbarium'), ASSETS).catch((error: unknown) => console.warn(error));
}
controls.weatherButton(still);
open(true);
await Promise.allSettled(['30px Barlow', '16px DM', '14px Space'].map((face) => document.fonts.load(face)));
home();
drawing.start();
requestAnimationFrame(animate);
