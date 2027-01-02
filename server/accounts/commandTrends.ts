// A pilot notices the kit of the crews they actually fly with. Repeating one
// report never creates a crowd. No account, serial, chat or private order is copied.
import { ageModels, type Loadouts, nextModel, passModel, rememberModel, specialistNotes } from './commandMeta.ts';
import { FOUNDRY_MODELS, type Foundry } from '../../shared/armory.ts';
import { describeSteps, matchesPlan, validPlan } from '../../shared/commandPlan.ts';
import { PILOT_LIMIT, type Pilot } from '../../shared/commanders.ts';
import { itemName, skins } from '../../shared/crew/cargo.ts';
import { outfits } from '../../shared/crew/marketStock.ts';
import { presets } from '../../shared/crew/marketBanners.ts';
import type { Mustered } from '../../shared/crew/muster.ts';
import { PLANETS, PLACES } from '../../shared/war/galaxy.ts';
import { discoveries, trusts } from './commandDiscovery.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { roll } from './commandTemper.ts';

type Seen = [source: number, hour: number, model: number, coat: number, glyph: number, finish: number, drill: number];
type Route = [team: number, planet: string, visits: number, hour: number, meeting: number];
export interface Scene {
  seen: Seen[];
  meta?: Loadouts;
  route?: Route;
}
const week = 24 * 7;
const known = (id: number) => Number.isSafeInteger(id) && id >= 0 && id < PILOT_LIMIT;
const valid = (row: Seen, hour: number) =>
  Array.isArray(row) &&
  row.length === 7 &&
  row.every(Number.isSafeInteger) &&
  known(row[0]) &&
  row[1] >= 0 &&
  row[1] <= hour &&
  hour - row[1] <= week;
const allowed = (row: RecordOfService, source: number) =>
  !row.temper?.peers.some((peer) => peer.id === source && (peer.resentment >= 25 || peer.trust < 45));

function sightings(row: RecordOfService, hour: number) {
  const list = row.scene?.seen;
  if (!Array.isArray(list) || list.length > 4 || row.retired !== undefined) return [];
  return list.filter(
    (item, i) =>
      valid(item, hour) && allowed(row, item[0]) && !list.slice(0, i).some((entry) => entry?.[0] === item[0]),
  );
}

// Encode up to four sorted pilot numbers in a safe integer. The same group
// keeps its habits through changes of lead and seat order.
function team(ids: readonly number[]) {
  return [...ids].sort((a, b) => a - b).reduce((value, id) => value * 2048 + id + 1, 0);
}
function members(code: number) {
  const ids: number[] = [];
  while (Number.isSafeInteger(code) && code > 0 && ids.length < 4) {
    const id = (code % 2048) - 1;
    if (!known(id) || ids.includes(id)) return [];
    ids.unshift(id);
    code = Math.floor(code / 2048);
  }
  return code === 0 ? ids : [];
}

export function regularFlight(record: RecordOfService, hour: number) {
  const route = record.scene?.route;
  if (!Array.isArray(route) || route.length !== 5 || record.retired !== undefined) return;
  const [code, site, runs, stamp, place] = route;
  if (
    !PLANETS.has(site) ||
    !Number.isSafeInteger(stamp) ||
    stamp < 0 ||
    stamp > hour ||
    hour - stamp > week * 3 ||
    !Number.isSafeInteger(place) ||
    place < 0 ||
    place > 8 ||
    !Number.isSafeInteger(runs) ||
    runs < 2 ||
    runs > 12
  )
    return;
  const partners = members(code);
  if (partners.length < 2 || partners.some((id) => !allowed(record, id))) return;
  return { site, place, partners, runs };
}

export function familiarRoute(record: RecordOfService, hour: number, region: string, squad?: readonly number[]) {
  if (!squad || squad.length < 2 || record.scene?.route?.[0] !== team(squad)) return 0;
  const visit = regularFlight(record, hour);
  return visit && region.startsWith(visit.site + '/') ? Math.min(15, 5 + visit.runs * 2) : 0;
}

function rememberRoute(records: RecordOfService[], group: readonly number[], hour: number) {
  const first = records[group[0]!]!;
  const world = first.front.split('/')[0]!;
  const code = team(group);
  const prior = group
    .map((id) => records[id]!.scene?.route)
    .find((item) => item && item[0] === code && hour >= item[3] && hour - item[3] <= week * 3 && PLANETS.has(item[1]));
  if (prior && prior[3] === hour) return;
  // A run together establishes the meeting place. Successful returns make
  // the first familiar planet worth revisiting. A string of losses changes it.
  const clean = group.every((id) => records[id]!.losses === 0);
  const place = prior?.[4] ?? roll(code + hour) % 9;
  const keep = prior && prior[2] > 0;
  const site = keep ? prior[1] : world;
  const runs = keep ? Math.max(0, Math.min(12, prior[2] + (clean ? 1 : -1))) : Number(clean);
  for (const id of group) {
    const scene = (records[id]!.scene ??= { seen: [] });
    scene.route = [code, site, runs, hour, place];
  }
}

// Public range demonstrations only. A lesson taught in private, a report
// attributed to somebody else or an untested proposal cannot start a fashion.
function demonstration(id: number, row: RecordOfService, hour: number) {
  if (!row.research) return 0;
  return (
    discoveries(id, row, hour).find(
      (view) =>
        view.active &&
        !view.depth &&
        view.last &&
        view.last.source !== 'observed' &&
        view.last.score > 0 &&
        hour - view.last.hour < 72,
    )?.plan ?? 0
  );
}

export function noticeFlight(
  records: RecordOfService[],
  group: readonly number[],
  hour: number,
  issued: readonly Mustered[],
) {
  if (
    !group.every((id) => known(id) && records[id]) ||
    group.length < 1 ||
    group.length > 4 ||
    group.length !== issued.length ||
    new Set(group).size !== group.length
  )
    return;
  const front = records[group[0]!]!.front;
  if (
    !PLACES.has(front) ||
    group.some((id, index) => {
      const row = records[id];
      return (
        !row ||
        row.retired !== undefined ||
        row.acted !== hour ||
        row.front !== front ||
        !issued[index]?.gun ||
        issued[index]?.unfit
      );
    })
  )
    return;
  for (const [index, id] of group.entries()) rememberModel(records[id]!, hour, issued[index]!);
  if (group.length === 1) return;
  const observations = group.map((id, index): Seen => {
    const row = records[id]!;
    const gun = issued[index]!.gun!;
    return [
      id,
      hour,
      1 + (gun.variant >> 1),
      row.wishes?.[2] ?? 0,
      row.wishes?.[3] ?? 0,
      gun.skin ? 1 + skins.indexOf(gun.skin) : 0,
      demonstration(id, row, hour),
    ];
  });
  rememberRoute(records, group, hour);
  for (const id of group) {
    const row = records[id]!;
    const shared: Seen[] = [];
    for (const item of observations) {
      const source = item[0];
      const mate = records[source]!;
      if (source === id || !allowed(row, source) || !allowed(mate, id)) continue;
      // Equipment is visible to the flight. Sharing a drill needs the same
      // mutual trust as a personal lesson, even when the plan is popular.
      passModel(id, row, source, mate, hour);
      const sighting: Seen = [...item];
      if (item[6] && (!trusts(row, source, hour) || !trusts(mate, id, hour))) sighting[6] = 0;
      shared.push(sighting);
    }
    row.scene!.seen = shared.concat(sightings(row, hour).filter(([other]) => !group.includes(other))).slice(0, 4);
  }
}

// Keep the evidence local. A retired pilot's reputation can still be remembered,
// but a former member cannot take part in a new rendezvous or show a new item.
export function watchTrends(
  records: RecordOfService[],
  hour: number,
  roster: readonly number[],
  groupOf: (id: number) => string,
) {
  const active = new Set(roster);
  for (const [id, row] of records.entries()) {
    if (!row.scene) continue;
    if (row.retired !== undefined) {
      delete row.scene;
      continue;
    }
    const scene = row.scene;
    const current = (other: number) => !!records[other] && records[other].retired === undefined;
    scene.seen = sightings(row, hour).filter(([other]) => other !== id && current(other));
    if (scene.route) {
      const partners = members(scene.route[0]);
      if (hour - scene.route[3] > week * 3 || !partners.includes(id) || !partners.every(current)) delete scene.route;
    }
    ageModels(row, hour, current);
    if (!scene.seen.length && !scene.route && !scene.meta) delete row.scene;
  }
  // A debrief between friends from different wings can spread a look across
  // the Union. Both participants must have checked in and recorded the exchange.
  for (const id of active) {
    const row = records[id]!;
    if (row.retired !== undefined) continue;
    const event = row.temper?.stories.find(
      (story) => story.at === hour && ['agreed', 'advised', 'helped'].includes(story.kind),
    );
    if (!event || !active.has(event.id) || event.id === id) continue;
    if (!groupOf(id) || groupOf(id) !== groupOf(event.id)) continue;
    const other = records[event.id]!;
    if (
      other.retired !== undefined ||
      !allowed(row, event.id) ||
      !allowed(other, id) ||
      !other.temper?.stories.some((story) => story.id === id && story.at === hour && story.kind === event.kind)
    )
      continue;
    passModel(id, row, event.id, other, hour);
    if (!other.wishes) continue;
    const [, , coat, glyph] = other.wishes;
    if (!coat && !glyph) continue;
    const scene = (row.scene ??= { seen: [] });
    const prior = sightings(row, hour);
    // Chat doesn't renew an old gun observation.
    if (!prior.some(([source]) => source === event.id))
      scene.seen = [[event.id, hour, 0, coat, glyph, 0, 0], ...prior.slice(0, 3)];
  }
}

export function popular(row: RecordOfService, hour: number) {
  const list = sightings(row, hour);
  const backing = (column: 2 | 3 | 4 | 5 | 6) => {
    let best = 0;
    let support = 1;
    for (const report of list) {
      const value = report[column];
      if (!value) continue;
      const count = list.filter((vote) => vote[column] === value).length;
      if (count > support) {
        best = value;
        support = count;
      }
    }
    return best;
  };
  const model = backing(2);
  const coat = backing(3);
  const outfit = coat ? outfits.find((entry) => entry.id === coat) : undefined;
  const glyph = backing(4);
  const finish = skins[backing(5) - 1];
  const drill = backing(6);
  return {
    frame: model >= 1 && model <= 5 ? model : 0,
    coat: outfit?.id ?? 0,
    glyph: glyph > 0 && glyph < presets.length ? glyph : 0,
    finish,
    drill: validPlan(drill) ? drill : 0,
  };
}

export function kitAdvice(row: RecordOfService, hour: number, role: Pilot['role']) {
  return { fashion: popular(row, hour).frame, ...nextModel(row, hour, role) };
}

export function trendExercise(record: RecordOfService, hour: number, context: number) {
  const plan = popular(record, hour).drill;
  if (!plan || !matchesPlan(plan, context) || record.research?.pages.some((page) => page[0] === plan)) return;
  return plan;
}

export function trends(row: RecordOfService, hour: number, pledge: Foundry) {
  const { frame, coat, glyph, finish, drill } = popular(row, hour);
  const lines: string[] = [];
  if (frame) lines.push('I keep seeing the ' + FOUNDRY_MODELS[pledge][frame - 1] + ' on our drops.');
  const garment = coat ? outfits.find((item) => item.id === coat) : undefined;
  if (garment) lines.push('A few of our crews are wearing ' + garment.name + '.');
  if (glyph) lines.push('I’ve seen the ' + presets[glyph]![0] + ' banner a few times lately.');
  if (finish) lines.push('I’ve seen more than one gun with the ' + itemName(finish) + ' finish.');
  if (drill) lines.push('A couple of crews run the same drill. They ' + describeSteps(drill) + '.');
  return lines.concat(specialistNotes(row, hour, pledge));
}
