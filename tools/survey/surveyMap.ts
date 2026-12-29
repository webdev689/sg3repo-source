// The map describes and selects from the same finished deployment used by the field worker.
import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import type { Site } from '../../client/src/mission/operations/layout.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { heldPlace } from '../../client/src/mission/operations/holdPlan.ts';
import { histories } from '../../client/src/mission/operations/geology.ts';
import { setting, type Shape } from '../../client/src/mission/operations/geography.ts';
import { planRoute } from '../../client/src/mission/operations/route.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { input, preparingMap, button, options, lit, say, pen, show, label, km, list } from './controls.ts';
import { baseMap, side, drawProfile, type Route } from './chart.ts';
import { roadStyle } from '../../client/src/mission/operations/roadWear.ts';
import { provinces, facilities } from '../../client/src/mission/operations/provinces.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { loadRegion } from './regionLoader.ts';
import { surveyCover } from './naturalViews.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import type { Extent } from './messages.ts';
import { highwayRide } from './fieldStops.ts';
import { fronts, notes, siteNotes } from './notes.ts';
import { subject, plotRail, shot, title, roadCamera, roadViews, routeCamera } from './views.ts';

type Picked =
  | { kind: 'view'; view: string }
  | { kind: 'closure'; index: number }
  | { kind: 'site'; site: Site }
  | { kind: 'road'; index: number; t: number }
  | { kind: 'ground' };
export function pickOnMap(site: Deployment, at: XZ): Picked {
  const near = (reach: number) => (spot: XZ) => distance(at, spot) < reach * site.radius;
  if (site.brief.mode !== 'Operations' && distance(at, site.brief.centre) < site.brief.radius * 0.55)
    return { kind: 'view', view: site.brief.view };
  const place = site.landmarks.find((mark) => near(mark.city ? 0.03 : 0.045)(mark));
  if (place) return { kind: 'view', view: place.kind };
  const crossing = site.roads.findIndex(({ line }) => {
    const deck = line.filter((station) => station.bridge);
    return deck.length > 0 && near(0.045)(deck[Math.floor(deck.length / 2)]!);
  });
  if (crossing >= 0) return { kind: 'closure', index: crossing };
  const stop = site.sites.find(near(0.06));
  if (stop && site.brief.mode === 'Operations') return { kind: 'site', site: stop };
  // A map tap needs only the nearest station. Do not allocate an object for every station on every road.
  let closest = 0.03 * site.radius,
    result: Picked = { kind: 'ground' };
  for (const [index, { line, street }] of site.roads.entries()) {
    if (street || line.length < 2) continue;
    for (let i = 0; i < line.length; i++) {
      const d = distance(line[i]!, at);
      if (d >= closest) continue;
      closest = d;
      result = { kind: 'road', index, t: i / (line.length - 1) };
    }
  }
  return result;
}

export function displayPlan(site: Deployment, travel: 'drive' | 'foot', closed: number) {
  const open = planRoute(site, travel);
  const route = closed < 0 ? open : planRoute(site, travel, closed);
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
        ? 'By road. Show the route to trace the three legs.'
        : 'By road and footpath. Dotted lines mark the footpaths.',
  );
  drawProfile(pen('profile'), route);
  return route;
}
export function describe(site: Deployment, walled: string) {
  const region = site;
  const { province, seed, shape } = region;
  const local = site.brief.mode !== 'Operations';
  show('local', local);
  show('journey', !local);
  say('detail', site.brief.detail);
  say('focus', 'Survey: ' + title(site.brief.view));
  const place = heldPlace(region);
  const named =
    !place &&
    region.radius === 1024 &&
    REGIONS.find((at) => {
      const target = landing(at);
      return target?.province.id === province.id && target.seed === seed && target.shape === shape;
    });
  list('namedSite').value = named || '';
  say('sector', `${named ? label(named) : province.region} / ${province.name} / ${seed}`);
  const { rock, span } = histories[province.id]!;
  say('stone', `${rock} / ${span} m bed spacing / ${Math.round(region.high)} m summit`);
  say('shape', place ? walled : shape);
  say('blurb', place ? '200 m across, with a second wall round the middle and four gates in each.' : setting[shape]);
}

/** A line the eye is led along, by the slider or at its own pace. */
export interface Rail {
  seconds: number;
  at(along: number): Camera;
  says(along: number): string;
}

/** Along a road at the driver's eye. */
export function roadRail(site: Deployment, index: number): { key: string; line: Rail } {
  const { line, length } = site.roads[index]!;
  const says = (t: number) => `Road ${index + 1}, ${Math.round(t * length)} of ${Math.round(length)} m`;
  return {
    key: roadViews[roadStyle(site, site.roads[index]!, index)],
    line: { seconds: length / 14, at: (t) => roadCamera(line, t), says },
  };
}
/** Over the whole route, from above, with north kept up. */
export function routeRail(site: Deployment, route: Route, travel: 'drive' | 'foot'): Rail {
  const { legs, distance: total } = route,
    at = routeCamera(site, route);
  const says = (t: number) => {
    let run = 0;
    const leg = legs.find((next) => (run += next.distance) >= t * total) ?? legs.at(-1)!;
    return `${travel === 'foot' ? 'On foot' : 'Panther'}, ${km(t * total)}, to ${facilities[leg.to.kind]}`;
  };
  return { seconds: total / 42, at, says };
}
export function worlds(world: number) {
  const { id } = provinces[world]!;
  const sites = REGIONS.filter((at) => at.startsWith(`${id}/`));
  options('namedSite', ['', ...sites], ['Custom survey', ...sites.map(label)]);
  list('namedSite').options[0]!.disabled = true;
  return sites;
}
export function closedRoad(site: Deployment, travel: 'drive' | 'foot') {
  let best = -Infinity,
    index = -1;
  for (const [i, road] of site.roads.entries()) {
    if (road.minor || road.street) continue;
    const cost = planRoute(site, travel, i).distance;
    if (cost > best) {
      best = cost;
      index = i;
    }
  }
  return index;
}

/** Keep the last published map and packet until both cover and cartography succeed. A more recent request
 * supersedes pending work, including a cached result that has not yet reached its callback. */
export function surveyLoader(walled: string) {
  let pending = 0;
  return (
    world: number,
    seed: number,
    land: string,
    previous: Region | undefined,
    accept: (region: Region, cover: Uint8Array, map: HTMLCanvasElement) => void,
    refused: (world: number) => void,
  ) => {
    const held = land === walled,
      shape = held ? 'Fallen city' : (land as Shape);
    list('world').value = String(world);
    list('formation').value = land;
    input('seed').value = String(seed);
    show('loading', true);
    preparingMap(true);
    show('surveyError', false);
    say('shape', 'Preparing the land');
    const revision = ++pending;
    button('toField').disabled = true;
    void loadRegion(world, seed, shape, Number(list('size').value) as Extent, held)
      .then((next) => {
        if (!next || revision !== pending) return;

        const nextCover = surveyCover(next);
        const nextMap = baseMap(next, Object.assign(document.createElement('canvas'), { width: side, height: side }));

        list('weather').options[3]!.text = fronts[next.province.terrain];
        preparingMap(false);
        accept(next, nextCover, nextMap);
      })
      .catch((error: unknown) => {
        if (revision !== pending) return;
        console.warn(error);
        preparingMap(false);
        show('loading', false);
        // The previous survey remains drawable only with its own request parameters.
        if (previous) {
          world = provinces.findIndex((p) => p.id === previous.province.id);
          worlds(world);
          list('world').value = String(world);
          list('size').value = String(previous.radius);
          input('seed').value = String(previous.seed);
          list('formation').value = heldPlace(previous) ? walled : previous.shape;
          list('weather').options[3]!.text = fronts[previous.province.terrain];
        }
        refused(world);
        show('surveyError', true);
        say(
          'surveyError',
          previous
            ? 'Could not load that landing. Returned to the previous map.'
            : 'Could not load the map. Choose another landing or seed.',
        );
      });
  };
}

export function firstView(site: Deployment, key: string, rail: Rail | undefined, along: number) {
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

  return { rail, along, cam: rail?.at(along) ?? shot(site, key, along) };
}

export function caption(site: Deployment, view: string, rail: Rail | undefined, along: number) {
  const key = subject(view),
    stop = site.sites.find(({ kind }) => kind === key);
  say('heading', title(view));
  say('sub', rail?.says(along) ?? (stop ? `${stop.priority} / ${Math.round(stop.y)} m` : site.province.region));
  say('note', stop ? siteNotes[stop.kind] : (notes[key] ?? setting[site.shape]));
  show('slide', !!rail);
  input('slide').value = String(Math.round(along * 1000));
}
