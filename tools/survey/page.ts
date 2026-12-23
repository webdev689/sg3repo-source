// The survey: a standalone page that generates an Operations region, maps it, and flies through it. It plays no
// mission and reaches no server. `npm run survey` builds it into one file.
import { deploy, missionTypes, type Deployment as Order } from '../../client/src/mission/operations/deployments.ts';
import { coverAt, zones } from '../../client/src/mission/operations/districts.ts';
import { defaults, formations, setting, type Shape } from '../../client/src/mission/operations/geography.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import type { Site } from '../../client/src/mission/operations/layout.ts';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { orders, provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion, landmarkNames, type Region } from '../../client/src/mission/operations/regions.ts';
import { roadStyle } from '../../client/src/mission/operations/roadWear.ts';
import { planRoute } from '../../client/src/mission/operations/route.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { baseMap, drawMap, drawMini, drawProfile, roadInk, side, wardInk, type Route } from './chart.ts';
import { choice, find, lit, options, press, say, show } from './dom.ts';
import { Hands } from './hands.ts';
import type { Answer, Ask, Assets, Draw, Extent, Frame, Hit, ScanAsk } from './messages.ts';
import { notes } from './notes.ts';
import { heldPlace, planHold } from '../../client/src/mission/operations/holdPlan.ts';
import { Deployment, type Pick } from './deployment.ts';
import { opening, portrait, shapeOf } from './portrait.ts';
import { serve } from './served.ts';
import { SortiePage } from './sortiePage.ts';
import { Transmat } from './transmat.ts';
import { roadCamera, roadViews, routeCamera, shot, subject, title, viewGroups, viewKeys } from './views.ts';

declare const ASSETS: Assets;
declare const WORKER: string;

const button = (id: string) => find<HTMLButtonElement>(id);
const input = (id: string) => find<HTMLInputElement>(id);
const list = (id: string) => find<HTMLSelectElement>(id);
const canvas = (id: string) => find<HTMLCanvasElement>(id);
const pen = (id: string) => canvas(id).getContext('2d')!;
const whole = (value: string, most: number) => Math.max(0, Math.min(most, Math.floor(Number(value)) || 0));
const km = (metres: number) => (metres / 1000).toFixed(2) + ' km';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A line the eye is led along, by the slider or at its own pace. */
interface Rail {
  seconds: number;
  at(along: number): Camera;
  says(along: number): string;
}

let world = 5,
  region: Region | undefined,
  site: Order,
  cover: Uint8Array,
  base: HTMLCanvasElement | undefined;
let travel: 'drive' | 'foot' = 'drive',
  closed = -1,
  route: Route,
  selected: Site;
let view = 'city',
  along = 0.41,
  cam: Camera | undefined,
  rail: Rail | undefined,
  epoch = 0;
let mapped = true,
  free = false,
  walking = false,
  touring = false,
  testing = false,
  still = calm;
let worker: Worker | undefined,
  ready = false,
  busy = false,
  time = 0,
  fieldTime = 0;
let gaps: string[] = [];
const hits: Hit[] = [];

// The map and the brief.

function drawCharts() {
  if (!base) return;
  drawMap(pen('map'), site, base, { route, closed, selected: selected.kind, gaps });
  drawMini(pen('mini'), site, canvas('map'), cam);
}
function select(next: Site) {
  selected = next;
  for (const { kind } of site.sites) lit('site-' + kind, kind === next.kind);
  say('objective', orders[next.kind][1]);
  drawCharts();
}
function plan() {
  const open = planRoute(site, travel);
  route = closed < 0 ? open : planRoute(site, travel, closed);
  lit('drive', travel === 'drive');
  lit('foot', travel === 'foot');
  lit('close', closed >= 0);
  say('close', closed < 0 ? 'Close a road' : 'Reopen');
  say('far', km(route.distance));
  say('climb', '+' + Math.round(route.ascent) + ' m climb');
  const longer = Math.round(route.distance - open.distance);
  say(
    'outcome',
    closed >= 0
      ? longer > 0
        ? `Road closed. The way round adds ${longer} m.`
        : 'Road closed. The route does not use it.'
      : travel === 'drive'
        ? 'By road. Amber marks the route.'
        : 'By road and footpath. Dotted lines mark the footpaths.',
  );
  drawProfile(pen('profile'), route);
  select(selected);
}
/** Closes the main road whose loss sends the route furthest round, or opens the one that is closed. */
function closeRoad() {
  const cost = (index: number) => planRoute(site, travel, index).distance;
  const main = site.roads.flatMap((road, i) => (road.minor || road.street ? [] : [{ i, cost: cost(i) }]));
  closed = closed < 0 ? main.reduce((a, b) => (b.cost > a.cost ? b : a)).i : -1;
  plan();
}

/** The brief of the region and its order. The land, its damage and the closed road outlast a change of order. */
function brief() {
  if (!region) return;
  const { province, seed, shape } = region;
  site = deploy(region, list('mode').value as (typeof missionTypes)[number], whole(input('orderSeed').value, 99999));
  input('orderSeed').value = String(site.missionSeed);
  closed = site.brief.closed;
  selected = site.itinerary[1]!;
  const local = site.brief.mode !== 'Operations';
  show('local', local);
  show('journey', !local);
  say('detail', site.brief.detail);
  say('focus', 'Survey: ' + title(site.brief.view));
  say('sector', `${province.region} / ${province.name} / ${seed}`);
  const place = heldPlace(region);
  say('shape', place ? 'Walled place' : shape);
  say('blurb', place ? '200 m across, with a second wall round the middle and four gates in each.' : setting[shape]);
  const roads = site.roads.filter((road) => !road.street),
    spans = roads.filter(({ line }) => line.some((station) => station.bridge)).length;
  const yards = site.outskirts.length ? `, ${site.outskirts.length} gate yards` : '';
  say(
    'counts',
    `${km(roads.reduce((sum, road) => sum + road.length, 0))} of road, ${spans} crossings, ` +
      `${site.trails.length} footpaths${yards}`,
  );
  find('sites').replaceChildren(
    ...[...site.itinerary, ...site.sites.filter(({ priority }) => priority === 'Optional')].map((stop, i) =>
      choice('site-' + stop.kind, ['D', '1', '2', 'X'][i] ?? '+', orders[stop.kind][0], () => select(stop)),
    ),
  );
  find('places').replaceChildren(
    ...site.landmarks.map(({ kind }, i) =>
      choice('', String.fromCharCode(65 + i), landmarkNames[kind], () => visit(kind)),
    ),
  );
  const lengths = new Map<keyof typeof roadViews, number>();
  for (const road of roads) {
    const style = roadStyle(site, road, site.roads.indexOf(road));
    lengths.set(style, (lengths.get(style) ?? 0) + road.length);
  }
  find('surfaces').replaceChildren(
    ...[...lengths].map(([style, metres]) => {
      const made = choice('', '', `${style}, ${km(metres)}`, () => visit(roadViews[style]));
      made.style.color = roadInk[style];
      return made;
    }),
  );
  const city = site.landmarks.some((place) => place.city);
  show('wards', city);
  find('wards').replaceChildren(
    ...Object.entries(wardInk).map(([ward, ink]) => {
      const made = document.createElement('span');
      made.textContent = `■ ${ward}  `;
      made.style.color = ink;
      return made;
    }),
  );
  list('view').replaceChildren(
    ...viewGroups(site).map(([label, keys]) => {
      const group = document.createElement('optgroup');
      group.label = label;
      group.append(...keys.map((key) => new Option(title(key) + (key.endsWith('-foot') ? ', on foot' : ''), key)));
      return group;
    }),
  );
  if (!ready)
    for (const made of document.querySelectorAll<HTMLButtonElement>('#places button, #surfaces button'))
      made.disabled = true;
  plan();
  look(local ? site.brief.view : opening(shape));
}
/** Generates a region. The page says so first, as the work holds it for a second or two. */
function survey(seed: number, shape = list('formation').value as Shape, held = false, then = () => {}) {
  const province = provinces[world]!;
  list('world').value = String(world);
  list('formation').value = shape;
  input('seed').value = String(seed);
  show('loading', true);
  say('shape', 'Preparing the land');
  setTimeout(() => {
    region = generateRegion(province, seed, shape, Number(list('size').value) as Extent, held ? planHold : undefined);
    cover = zones(region);
    gaps = [];
    base = baseMap(region, Object.assign(document.createElement('canvas'), { width: side, height: side }));
    list('weather').options[3]!.text = province.storm;
    brief();
    then();
  }, 30);
}
/** The land of a mission: a world's region, at the smaller size. */
function prepare(pick: Pick) {
  const same = region && world === pick.world && region.seed === pick.seed && region.radius === 1024;
  if (same && region!.shape === shapeOf(pick) && !!heldPlace(region!) === pick.held) return mission.survey(region!);
  world = pick.world;
  list('size').value = '1024';
  survey(pick.seed, shapeOf(pick), pick.held, () => mission.survey(region!));
}

// The field.

function open(map: boolean) {
  if (!map && !ready) return;
  mapped = map;
  lit('toMap', map);
  lit('toField', !map);
  show('survey', map);
  show('field', !map);
  if (!map) return;
  tour(false);
  drawCharts();
}
function caption() {
  const key = subject(view),
    stop = site.sites.find(({ kind }) => kind === key);
  say('heading', title(view));
  say('sub', rail?.says(along) ?? (stop ? `${stop.priority} / ${Math.round(stop.y)} m` : site.province.region));
  say('note', stop ? orders[stop.kind][1] : (notes[key] ?? setting[site.shape]));
  show('slide', !!rail);
  input('slide').value = String(Math.round(along * 1000));
}
/** Goes to a view, on foot, in the air or on a rail, and lets go of whatever the eye was doing. */
function look(key: string, led?: Rail, from = 0.41) {
  epoch++;
  hits.length = 0;
  view = key;
  along = from;
  rail = led;
  if (!rail && key === 'gallery') {
    const top = site.landmarks.find(({ kind }) => kind === 'mine')?.y ?? site.brief.centre.y;
    const at = (t: number) => shot(site, 'gallery', t);
    rail = { seconds: 18, at, says: (t) => Math.round(top - at(t).y) + ' m below the hoist' };
    along = 0.065;
  }
  cam = rail?.at(along) ?? shot(site, key, along);
  list('view').value = key;
  test(['breach', 'dockyard', 'earth', 'rail'].includes(key));
  fly(false);
  tour(false);
  caption();
}
function visit(key: string) {
  look(key);
  open(false);
}
function fly(on: boolean) {
  free = on && view !== 'gallery';
  walking &&= free;
  lit('fly', free);
  say('fly', free ? 'Reset' : 'Fly');
  lit('walk', walking);
  document.body.classList.toggle('free', free);
  hands.release();
}
function tour(on: boolean) {
  touring = on;
  lit('tour', on);
  say('tour', on ? 'Stop' : 'Tour');
}
function test(on: boolean) {
  testing = on;
  show('test', !on);
  show('charges', on);
  show('sight', on);
  say('damage', 'Aim at the center, or tap a target');
}
function strike(kind: Hit['kind'], aim: Hit['aim'] = [0.5, 0.5]) {
  tour(false);
  if (kind === 'restore') hits.length = 0;
  if (hits.length < 12) hits.push({ kind, aim });
}
const stepView = (by: number) => {
  const keys = viewKeys(site);
  look(keys[(keys.indexOf(view) + by + keys.length) % keys.length]!);
};

/** Along a road at the driver's eye. */
function ride(index: number, from: number) {
  const { line, length } = site.roads[index]!;
  const says = (t: number) => `Road ${index + 1}, ${Math.round(t * length)} of ${Math.round(length)} m`;
  look(
    roadViews[roadStyle(site, site.roads[index]!, index)],
    { seconds: length / 14, at: (t) => roadCamera(line, t), says },
    from,
  );
}
/** Over the whole route, from above, with north kept up. */
function followRoute() {
  const { legs, distance: total } = route,
    at = routeCamera(site, route);
  const says = (t: number) => {
    let run = 0;
    const leg = legs.find((next) => (run += next.distance) >= t * total) ?? legs.at(-1)!;
    return `${travel === 'foot' ? 'On foot' : 'Panther'}, ${km(t * total)}, to ${orders[leg.to.kind][0]}`;
  };
  look('over', { seconds: total / 42, at, says }, 0);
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
  } else if (rail) tour(false);
  else {
    stepView(1);
    along = 0;
    tour(true);
  }
}

const hands = new Hands(canvas('render'), find('pad'), find('stick'), {
  moved: () => !mapped && !free && !mission.on && fly(true),
  tapped: (x, y) => testing && strike('shot', [x, y]),
  turned: ({ yaw, pitch }) => {
    if (!cam) return;
    if (free || view === 'gallery') tour(false);
    else fly(true);
    cam = { ...cam, yaw: cam.yaw + yaw, pitch: Math.max(-1.51, Math.min(1.35, cam.pitch + pitch)) };
  },
  key: (key) => {
    if (mission.on || deck.shown) return;
    if (key === 'm') open(!mapped);
    if (key === 'escape') hide(false);
    if (mapped) return;
    if (key === 'escape' && free) look(view);
    if (key === 'arrowleft') stepView(-1);
    if (key === 'arrowright') stepView(1);
    if (testing && key === 'b') strike('blast');
    if (testing && key === 'f') strike('shot');
  },
});

const transmat = new Transmat();
const down = (change: () => void) => {
  deck.inert = true;
  transmat.go(() => {
    deck.inert = false;
    change();
  });
};
const mission = new SortiePage(hands, calm, {
  ...{ down, field: () => open(false), planned: () => deck.planned(), map: () => deck.map() },
  ...{
    where: () => deck.where,
    who: () => deck.who,
    arrival: () => deck.arrival,
    left: (next) => deck.open(next ? 'brief' : 'planet'),
  },
});
/** Opens the survey of the land, on the region that is picked where none has been made. */
function tools() {
  open(true);
  if (region) return;
  world = deck.pick.world;
  survey(deck.pick.seed, shapeOf(deck.pick), deck.pick.held);
}
const deck = await Deployment.start(mission, calm, { prepare, down, tools }, serve(ASSETS.art));

function fromAbove(by: Camera): Camera {
  const edge = site.radius - 2,
    held = (value: number) => Math.max(-edge, Math.min(edge, value)),
    [x, z] = [held(by.x), held(by.z)];
  return { ...by, x, z, y: Math.max(Math.max(0, site.height(x, z)) + 1.75, Math.min(710, by.y)) };
}
function size() {
  const scale = Math.min(1.35, 1080 / innerWidth, 770 / innerHeight);
  return { width: Math.round(innerWidth * scale), height: Math.round(innerHeight * scale) };
}
function ask(dt: number): Draw {
  return {
    type: 'draw',
    ...size(),
    world,
    seed: site.seed,
    shape: site.shape,
    extent: site.radius as Extent,
    held: !!heldPlace(site),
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
    mission: mission.ask(transmat.covered ? 0 : dt),
  };
}
let last = 0,
  drawnOnce: Region | undefined,
  pictured: Pick | undefined;
function animate(now: number) {
  requestAnimationFrame(animate);
  if (transmat.frame(now, mission.arrived))
    worker!.postMessage({ type: 'scan', age: transmat.age, ...size(), steady: calm } satisfies ScanAsk);
  show('scan', transmat.age >= 0);
  // One bounded step to a picture, so nothing jumps when a region first uploads or a tab wakes.
  const dt = Math.max(0, Math.min(1 / 15, (now - last) / 1000));
  deck.frame(now);
  // Behind the map the land is drawn once, so it is ready for whoever goes down.
  const pick = deck.shown && deck.screen === 'planet' ? deck.pick : undefined,
    idle = !pick && mapped && drawnOnce === region;
  if (busy && !idle) return;
  last = now;
  if (idle || document.hidden || !ready || !(pick || base)) return;
  fieldTime += dt;
  if (!still) time += dt;
  busy = true;
  pictured = pick;
  if (pick) return worker!.postMessage(portrait(pick, fieldTime, calm));
  drawnOnce = region;
  if (free && cam) cam = fromAbove(hands.move(cam, dt, walking));
  if (touring) advance(dt);
  worker!.postMessage(ask(dt));
}
function framed(frame: Frame) {
  busy = false;
  if (pictured) return deck.pictured(pictured);
  if (frame.epoch !== epoch) return;
  show('loading', false);
  if (frame.mission && mission.on) mission.framed(frame.mission);
  const { broken, cuts } = frame.damage;
  if (frame.gaps.join() !== gaps.join()) gaps = frame.gaps;
  if (frame.walk && walking && cam) cam = { ...cam, x: frame.cam.x, y: frame.cam.y, z: frame.cam.z };
  if (frame.feedback)
    say('damage', `${frame.feedback}. ${broken} broken, ${cuts} ${cuts === 1 ? 'crater' : 'craters'}`);
  say('visibility', `${Math.round(frame.front * 100)}% front, sight to ${frame.visibility} m`);
  const place = free ? `${coverAt(site, cover, frame.cam.x, frame.cam.z)} / ${Math.round(frame.cam.y)} m` : site.shape;
  say('location', `${site.province.name} / ${place}`);
  drawMini(pen('mini'), site, canvas('map'), frame.cam);
}
function refused(why: string) {
  console.warn(why);
  ready = false;
  transmat.stop();
  deck.inert = false;
  deck.refuse('Playing a mission needs a browser with WebGPU');
  if (!deck.shown) open(true);
  say('refused', 'The 3D field needs a browser with WebGPU. The map and the routes work here.');
  show('refused', true);
  for (const id of ['toField', 'focus', 'visit', 'trace']) button(id).disabled = true;
}
function start() {
  if (!('gpu' in navigator)) return refused('This browser has no WebGPU');
  worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })));
  worker.addEventListener('error', ({ message }) => refused(message));
  worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
    if (data.type === 'frame') framed(data);
    if (data.type === 'scanned') transmat.drawn = data.age;
    if (data.type === 'error') refused(data.why);
    if (data.type === 'ready') {
      ready = true;
      for (const made of document.querySelectorAll<HTMLButtonElement>('#brief button')) made.disabled = false;
    }
  });
  const [drawn, hud, front] = [canvas('render'), canvas('hud'), canvas('scan')].map((c) =>
    c.transferControlToOffscreen(),
  );
  const ask = { type: 'start', canvas: drawn!, hud: hud!, front: front!, ...ASSETS } satisfies Ask;
  worker.postMessage(ask, [ask.canvas, ask.hud, ask.front]);
}

/** What the map holds under a press: a place, a crossing, a site, a road, or open ground. */
function onMap(at: XZ) {
  const near = (reach: number) => (spot: XZ) => distance(at, spot) < reach * site.radius;
  if (site.brief.mode !== 'Operations' && distance(at, site.brief.centre) < site.brief.radius * 0.55)
    return visit(site.brief.view);
  const place = site.landmarks.find((mark) => near(mark.city ? 0.03 : 0.045)(mark));
  if (place) return ready && visit(place.kind);
  const crossing = site.roads.findIndex(({ line }) => {
    const deck = line.filter((station) => station.bridge);
    return deck.length > 0 && near(0.045)(deck[Math.floor(deck.length / 2)]!);
  });
  if (crossing >= 0) {
    closed = closed === crossing ? -1 : crossing;
    return plan();
  }
  const stop = site.sites.find(near(0.06));
  if (stop && site.brief.mode === 'Operations') return select(stop);
  if (!ready) return;
  const stations = site.roads.flatMap(({ line, street }, i) =>
    street ? [] : line.map((station, j) => ({ i, t: j / (line.length - 1), far: distance(station, at) })),
  );
  const road = stations.reduce((a, b) => (b.far < a.far ? b : a));
  if (road.far < 0.03 * site.radius) ride(road.i, road.t);
  else {
    look('over');
    const y = Math.max(site.height(at.x, at.z), 0) + 54;
    cam = { ...at, y, yaw: Math.atan2(-at.x, at.z), pitch: -0.36, fov: 0.97 };
    fly(true);
  }
  open(false);
}
function hide(on: boolean) {
  document.body.classList.toggle('cinema', on);
  show('reveal', on);
}
function hold(on: boolean) {
  still = on;
  lit('hold', on);
  button('hold').setAttribute('aria-pressed', String(on));
  say('hold', on ? 'Resume weather' : 'Hold weather');
}

options(
  'world',
  [...provinces.keys()].map(String),
  provinces.map(({ name }) => name),
);
options('formation', formations);
options('mode', missionTypes);
press('toMap', () => open(true));
press('mini', () => open(true));
press('toField', () => open(false));
press('toDeck', () => (open(true), deck.open('planet')));
press('new', () => survey(Math.floor(Math.random() * 99999999)));
press('drive', () => ((travel = 'drive'), plan()));
press('foot', () => ((travel = 'foot'), plan()));
press('close', closeRoad);
press('trace', followRoute);
press('visit', () => visit(selected.kind));
press('focus', () => visit(site.brief.view));
press('reroll', () => ((input('orderSeed').value = String((site.missionSeed + 1) % 100000)), brief()));
press('prev', () => stepView(-1));
press('next', () => stepView(1));
press('fly', () => (free ? look(view) : fly(true)));
press('tour', () => {
  if (!touring && (along >= 1 || !rail)) along = 0;
  fly(false);
  tour(!touring);
});
press('hide', () => hide(true));
press('reveal', () => hide(false));
press('hold', () => hold(!still));
press('test', () => look(viewKeys(site).includes('breach') ? 'breach' : 'rail'));
press('blast', () => strike('blast'));
press('shot', () => strike('shot'));
press('restore', () => strike('restore'));
press('walk', () => {
  walking = !walking;
  fly(true);
});
canvas('mini').addEventListener('keydown', ({ key }) => key === 'Enter' && open(true));
canvas('map').addEventListener('click', ({ clientX, clientY }) => {
  const box = canvas('map').getBoundingClientRect(),
    metres = (part: number) => (part * 2 - 1) * site.radius;
  onMap({ x: metres((clientX - box.left) / box.width), z: metres((clientY - box.top) / box.height) });
});
list('world').addEventListener('change', () => {
  world = Number(list('world').value);
  survey(landing(`${provinces[world]!.id}/`)!.seed, defaults[provinces[world]!.terrain]);
});
input('seed').addEventListener('change', () => survey(whole(input('seed').value, 999999999)));
for (const id of ['formation', 'size']) list(id).addEventListener('change', () => survey(site.seed));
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

hold(still);
open(true);
await Promise.all(['30px Barlow', '16px DM', '14px Space'].map((face) => document.fonts.load(face)));
start();
deck.open('planet');
requestAnimationFrame(animate);
