import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import { highway } from '../../client/src/mission/operations/highways.ts';
import type { Site } from '../../client/src/mission/operations/layout.ts';
import { facilities } from '../../client/src/mission/operations/provinces.ts';
import { landmarkNames } from '../../client/src/mission/operations/regions.ts';
import { roadStyle } from '../../client/src/mission/operations/roadWear.ts';
import { roadInk, wardInk } from './chart.ts';
import { find, say, show, list, choice, km } from './controls.ts';
import { roadViews, viewGroups, title } from './views.ts';

/** Rebuild the brief and viewpoint groups together when the survey or mission changes. */
export function fieldMenu(site: Deployment, ready: boolean, select: (s: Site) => void, visit: (key: string) => void) {
  const main = highway(site);
  say('highway', km(main.length) + ' highway  /  ' + main.legs.length + ' links');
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
      choice('site-' + stop.kind, ['D', '1', '2', 'X'][i] ?? '+', facilities[stop.kind], () => select(stop)),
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
}
