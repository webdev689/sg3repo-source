// Validate the shared ground report before any of its fields reach the chart. Optional features have
// separate decoders so older services can still supply usable ground orders.
import { hasGround, type Holder, PLANETS, REGIONS } from '../../../shared/war/galaxy.ts';
import { FACTIONS, letterOf } from '../../../shared/war/territory.ts';
import type { Front, News, Tally, War } from '../../../shared/war/war.ts';

const letters = new Set([...FACTIONS, 'Lattice' as const, null].map(letterOf));
const count = (value: number) => Number.isSafeInteger(value) && value >= 0;
const holder = (value: Holder) => value === null || value === 'Lattice' || FACTIONS.includes(value);
const tally = (data: Tally) =>
  !!data && FACTIONS.every((faction) => Number.isFinite(data[faction]) && data[faction] >= 0);

function frontAt(front: Front, hour: number) {
  if (!front || typeof front.region !== 'string' || !hasGround(front.region)) return false;
  const { attacker, defender, opened, ends, steady, bar, pushed, freight } = front;
  return (
    holder(attacker) &&
    holder(defender) &&
    (!attacker || attacker !== defender) &&
    count(opened) &&
    opened <= hour &&
    (ends === null || (count(ends) && ends > hour)) &&
    count(steady) &&
    Number.isFinite(bar) &&
    bar >= 0 &&
    bar <= 1 &&
    tally(pushed) &&
    (freight === undefined ||
      (!!freight &&
        typeof freight === 'object' &&
        !Array.isArray(freight) &&
        Object.entries(freight).every(([key, n]) => FACTIONS.some((faction) => faction === key) && count(n))))
  );
}

function eventAt(event: News, hour: number) {
  if (
    !event ||
    typeof event.place !== 'string' ||
    !count(event.at) ||
    event.at > hour ||
    !holder(event.by) ||
    !holder(event.from)
  )
    return false;
  return event.what === 'arrived' || event.what === 'repelled'
    ? PLANETS.has(event.place)
    : ['took', 'saved', 'held'].includes(event.what) && hasGround(event.place);
}

type Ground = Pick<War, 'hour' | 'held' | 'fronts' | 'rests' | 'recent' | 'vigor' | 'struck' | 'axis' | 'news'>;
export function groundReport(body: Readonly<Record<string, unknown>>): Ground | null {
  if (!body || typeof body !== 'object') return null;
  const version = body['version'];
  if (version !== undefined && (typeof version !== 'number' || !count(version))) return null;
  const { hour, held, fronts, rests, recent, vigor, struck, axis, news } = body as Ground;
  if (
    !count(hour) ||
    typeof held !== 'string' ||
    held.length !== REGIONS.length ||
    !Array.from(held).every((code) => letters.has(code))
  )
    return null;
  if (
    !Array.isArray(fronts) ||
    !fronts.every((front: Front) => frontAt(front, hour)) ||
    new Set(fronts.map((front: Front) => front.region)).size !== fronts.length
  )
    return null;
  if (
    !rests ||
    typeof rests !== 'object' ||
    Array.isArray(rests) ||
    !Object.entries(rests).every(([region, until]) => hasGround(region) && count(until))
  )
    return null;
  if (!Number.isFinite(vigor) || vigor <= 0 || !tally(recent) || !tally(struck)) return null;
  if (axis !== null && (!axis || !PLANETS.has(axis.planet) || !count(axis.until) || !count(axis.took))) return null;
  if (!Array.isArray(news) || !news.every((event: News) => eventAt(event, hour))) return null;
  return { hour, held, fronts, rests, recent, vigor, struck, axis, news };
}
