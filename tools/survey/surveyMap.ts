// The map describes and selects from the same finished deployment used by the field worker.
import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import type { Site } from '../../client/src/mission/operations/layout.ts';
import { distance, type XZ } from '../../client/src/mission/operations/land.ts';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { heldPlace } from '../../client/src/mission/operations/holdPlan.ts';
import { histories } from '../../client/src/mission/operations/geology.ts';
import { setting } from '../../client/src/mission/operations/geography.ts';
import { planRoute } from '../../client/src/mission/operations/route.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { options, lit, say, pen, show, label, km, list } from './controls.ts';
import { drawProfile, type Route } from './chart.ts';
import { roadStyle } from '../../client/src/mission/operations/roadWear.ts';
import { provinces, orders } from '../../client/src/mission/operations/provinces.ts';
import type { Camera } from '../../client/src/mission/render/g.ts';
import { title, roadCamera, roadViews, routeCamera } from './views.ts';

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
    return `${travel === 'foot' ? 'On foot' : 'Panther'}, ${km(t * total)}, to ${orders[leg.to.kind][0]}`;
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
