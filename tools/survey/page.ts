// The survey: a standalone page that generates an Operations region, maps it, and flies through it. It plays no
// mission and reaches no server. `npm run survey` builds it into one file.
import { crossingOf, fieldTrip } from './fieldTrip.ts';
import { fieldCaption } from './tripCaption.ts';
import { compare } from './compare.ts';
import { review, setStudy, readout, studyCaption, type Stop } from './review.ts';
import type { VisualTier } from '../../client/src/mission/fieldPace.ts';
import { fromAbove } from './flight.ts';
import { fieldControls } from './fieldControls.ts';
import { fieldWorker, fieldAccess, fieldFailure } from './fieldWorker.ts';
import * as controls from './controls.ts';
import { herbarium } from './herbarium.ts';
import { deploy, missionTypes, type Deployment } from '../../client/src/mission/operations/deployments.ts';
import { defaults, formations } from '../../client/src/mission/operations/geography.ts';
import { type XZ } from '../../client/src/mission/operations/land.ts';
import type { Site } from '../../client/src/mission/operations/layout.ts';
import { heldPlace } from '../../client/src/mission/operations/holdPlan.ts';
import * as charts from './surveyMap.ts';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { drawMap, drawMini, type Route } from './chart.ts';
import { fieldMenu } from './fieldMenu.ts';
import { walkingViews, pointOnFoot } from './fieldStops.ts';
import { Hands } from './hands.ts';
import type { Assets, Draw, Extent, Frame, Hit } from './messages.ts';
import { siteNotes } from './notes.ts';
import { hasPlot, studySeed, shot, viewKeys } from './views.ts';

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
  rail: charts.Rail | undefined,
  epoch = 0;
let [showRoute, pickStart, free, walking, touring, testing] = [false, false, false, false, false, false];
let [ready, busy, returning, staging] = [false, false, false, false];
let [mapped, still] = [true, calm];
let [generation, time, fieldTime] = [0, 0, 0];
let gaps: string[] = [];
let chosen: Stop | undefined, tier: VisualTier | undefined;
const hits: Hit[] = [];
/** Lets go of every held key, wheel and unspent shot. */
const release = () => {
  hits.length = 0;
  field.pause();
  hands.release();
};

// The map and the brief.

function drawCharts() {
  if (!base) return;
  drawMap(pen('map'), site, base, { route, closed: actual, selected: selected.kind, gaps, showRoute });
  drawMini(pen('mini'), site, canvas('map'), cam);
}
function select(next: Site) {
  selected = next;
  for (const { kind } of site.sites) lit('site-' + kind, kind === next.kind);
  say('objective', siteNotes[next.kind]);
  drawCharts();
}
function plan() {
  if (!site || preparing) return;
  actual = trip.plan(site, time, closed);
  route = charts.displayPlan(site, travel, actual);
  select(selected);
}
/** Closes the main road whose loss sends the route furthest round, or opens the one that is closed. */
function closeRoad() {
  if (!site || preparing) return;
  manualClosure = true;
  closed = closed < 0 ? charts.closedRoad(site, travel) : -1;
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
  charts.describe(site, walled);
  trip.menu();
  fieldMenu(site, ready, select, visit);
  fieldAccess(ready, ready && !preparing && !!site);
  plan();
  look(site.brief.mode !== 'Operations' ? site.brief.view : ASSETS.study && hasPlot(site) ? 'growth' : 'verge');
}

let manualClosure = false;
const loadMap = charts.surveyLoader(walled);
let preparing = false;
/** Only the most recently requested survey can replace the map. */
function survey(seed: number, land = list('formation').value, study?: Stop) {
  if (preparing) autoStart = false;
  preparing = true;
  trip.stop();
  trip.silence();
  match.cancel();
  release();
  loadMap(
    world,
    seed,
    land,
    region,
    (next, nextCover, nextMap) => {
      const first = !base;
      if (region !== next || study) {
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
      brief();
      if (study) {
        look(study.view, undefined, 0.44);
        chosen = study;
        if (study.driver) {
          cam = shot(site, 'arterial', 0.44);
          rail = undefined;
        }
        if (study.exercise !== 'blackout') {
          walking = true;
          fly(true);
        } else rail = undefined;
        studyCaption(study);
        staging = true;
        fieldTime = time = 20;
      }
      if (ready && (first || study)) open(false);
    },
    (restored) => {
      world = restored;
      preparing = false;
      if (region) brief();
      fieldAccess(ready, ready && !!base);
      open(true);
    },
  );
}
function namedSite(at: string) {
  const site = landing(at);
  if (!site) return;
  list('size').value = '1024';
  survey(site.seed, site.shape);
}
const home = () => {
  const { id, terrain } = provinces[world]!;
  const sites = charts.worlds(world);
  if (ASSETS.study) survey(studySeed, defaults[terrain]);
  else namedSite(crossingOf(id) ?? sites[0]!);
};

// The field.

function open(map: boolean) {
  if (!map && (!ready || preparing || !site)) return;
  if (map) match.cancel();
  mapped = map;
  if (map) {
    trip.stop();
    trip.silence();
    hide(false);
  }
  controls.switchMap(map);
  controls.pickButton((pickStart = false));
  release();
  if (!map) return;
  tour(false);
  drawCharts();
}
const caption = () => charts.caption(site, view, rail, along);
/** Goes to a view, on foot, in the air or on a rail, and lets go of whatever the eye was doing. */
function look(key: string, led?: charts.Rail, from = 0.41) {
  trip.stop();
  epoch++;
  chosen = undefined;
  studyCaption();
  staging = returning = false;
  hits.length = 0;
  view = key;
  ({ along, rail, cam } = charts.firstView(site, key, led, from));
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
  controls.flightButtons(view, free, walking);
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
  controls.testButtons(view, on);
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
  look('over', charts.routeRail(site, route, travel), 0);
  open(false);
  tour(true);
}
function advance(dt: number) {
  const seconds = rail?.seconds ?? 6;
  along += dt / seconds;
  if (along < 1) {
    cam = rail?.at(along) ?? shot(site, view, along);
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
    if (find<HTMLDialogElement>('review').open || trip.active()) return;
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

const match = compare();
button('perf').addEventListener('click', match.cancel);
const field = fieldControls(hands, () => strike('shot'));
const trip = fieldTrip(
  () => {
    look('verge');
    open(false);
    field.driverView();
  },
  release,
  (chosen, at) => {
    world = chosen;
    charts.worlds(chosen);
    namedSite(at);
    autoStart = true;
  },
);
function ask(dt: number): Draw {
  // Enter only after the new worker and landing are ready. Opening the field clears stale held input.
  if (staging) {
    field.preset(chosen?.key === 'iron', !!chosen?.driver);
    staging = false;
  }
  return trip.request({
    type: 'draw',
    generation,
    ...field.request(dt, cam, region),
    tier,
    exercise: chosen?.exercise,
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
    walk: walking || chosen?.exercise === 'blackout',
    hit: hits.shift(),
  });
}
let autoStart = false;
let last = 0;
function animate(now: number) {
  requestAnimationFrame(animate);
  // One bounded step to a picture, so nothing jumps when a region first uploads or a tab wakes.
  const dt = Math.max(0, Math.min(1 / 15, (now - last) / 1000));
  if (busy && !mapped) return;
  if (find<HTMLDialogElement>('review').open) {
    last = now;
    return;
  }
  last = now;
  if (preparing || mapped || document.hidden || !ready || !base) return;
  if (autoStart) {
    autoStart = false;
    trip.start();
  }
  if (trip.blocked()) return;
  if (trip.check(site, time, closed)) plan();
  if (!match.frozen() && !staging) {
    fieldTime += dt;
    if (!still || trip.active()) time += dt;
    if (free && cam && !walking) cam = fromAbove(hands.move(cam, dt, false), region, view);
    if (touring) advance(dt);
  }
  busy = true;
  drawing.draw(match.request(ask(dt)));
}
function framed(frame: Frame) {
  busy = false;
  trip.persist(frame);
  if (preparing || frame.generation !== generation || frame.epoch !== epoch) return;
  match.result(frame);
  show('loading', false);
  if (frame.gaps.join() !== gaps.join()) {
    gaps = frame.gaps;
    drawCharts();
  }
  cam = field.received(frame, cam);
  trip.frame(frame, site, time, still && !trip.active(), !mapped && !document.hidden);
  fieldCaption(frame, site, cover, free);
  readout(frame, chosen, returning);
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
    show('retry', false);
    if (base && !preparing) open(false);
  },
  framed,
  (why, retry) => {
    ready = busy = false;
    field.resend();
    if (ASSETS.study) find<HTMLDetailsElement>('herbarium').open = true;
    open(true);
    fieldFailure(why, retry);
  },
);
press('retry', () => {
  show('retry', false);
  say('refused', 'Restarting the field…');
  field.resend();
  field.conserve();
  if (site) {
    gaps = [];
    epoch++;
    field.reset(walking);
    staging = !!chosen;
    drawCharts();
  }
  drawing.retry();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    trip.silence();
    release();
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
  const target = charts.pickOnMap(site, at);
  if (target.kind === 'closure') {
    manualClosure = true;
    closed = closed === target.index ? -1 : target.index;
    return plan();
  }
  if (target.kind === 'site') return select(target.site);
  if (!ready) return;
  if (target.kind === 'view') return visit(target.view);
  if (target.kind === 'road') {
    const { key, line } = charts.roadRail(site, target.index);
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
  controls.pickButton((pickStart = !pickStart));
});
press('showRoute', () => {
  controls.routeButton((showRoute = !showRoute));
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
function chooseStudy(stop: Stop, level: VisualTier | undefined) {
  tier = level;
  world = provinces.findIndex((p) => p.id === stop.id);
  setStudy(stop);
  open(true);
  survey(7321, stop.shape, stop);
  drawing.start();
}
press('elapsed', () => {
  if (returning || !chosen?.elapsed) return;
  returning = true;
  match.cancel();
  fieldTime += chosen.elapsed;
  time += chosen.elapsed;
  button('elapsed').disabled = true;
  say('elapsed', '29 min later');
});
const views = review(ASSETS.pictures ?? {}, chooseStudy, () => {
  open(true);
  autoStart = !base && !preparing && location.hash !== '#manual';
  if (!base && !preparing) home();
  drawing.start();
});
press('deck', () => {
  match.cancel();
  release();
  views();
});
if (ASSETS.study) {
  home();
  drawing.start();
} else views();
requestAnimationFrame(animate);
