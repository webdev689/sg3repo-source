import { refineOrders } from './commandCauseFlight.ts';
// A compact archive per commander. Only the most recent six outcomes per rule
// contribute. No input string, account ID, position or mission ID is stored.
import { POPULATION } from '../../shared/commanders.ts';
import {
  conditionMask,
  conditionValue,
  encodePlan,
  matchesPlan,
  steps,
  validPlan,
  visibleScene,
} from '../../shared/commandPlan.ts';
import { mind8 } from './commandCognition.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { rating, roll, seedOf } from './commandTemper.ts';

const sources = ['practice', 'field', 'observed'] as const;
type Source = (typeof sources)[number];
type Page = [plan: number, stamp: number, outcomes: number[], line: number[], student?: number];
export type Notebook = { n: number; pages: Page[] };
export interface Discovery {
  reason: 'new' | 'expired' | 'consecutive' | 'serious' | 'insufficient' | 'weak' | 'active' | 'provisional';
  plan: number;
  confidence: number;
  trials: number;
  wins: number;
  observed: number;
  field: number;
  practice: number;
  score: number;
  active: boolean;
  teacher?: number;
  student?: number;
  depth: number;
  last?: { hour: number; source: Source; context: number; score: number };
  alternative?: number;
}
const validHour = (n: number) => Number.isSafeInteger(n) && n >= 0;
const pilot = (id: number) => Number.isInteger(id) && id >= 0 && id < POPULATION;
const scoreOf = (n: number) => (n & 255) - 100;
const kind = (n: number) => sources[(n >>> 8) & 3]!;
const scene = (n: number) => n >>> 10;
const size = 10;
const lifetime = 24 * 21;
function pages(id: number, record: RecordOfService, hour: number) {
  const book = record.research;
  if (
    !book ||
    !validHour(book.n) ||
    !Array.isArray(book.pages) ||
    book.pages.length > size ||
    !pilot(id) ||
    !validHour(hour)
  )
    return [];
  const known = new Set<number>();
  return book.pages.filter((row) => {
    if (!Array.isArray(row) || row.length < 4 || row.length > 5) return false;
    const [code, stamp, history, chain, pupil] = row;
    if (
      !validPlan(code) ||
      known.has(code) ||
      !validHour(stamp) ||
      stamp > hour ||
      !Array.isArray(history) ||
      history.length > 6 ||
      !history.every(
        (n) =>
          Number.isInteger(n) &&
          n >= 0 &&
          n < 65536 &&
          scoreOf(n) <= 100 &&
          kind(n) !== undefined &&
          matchesPlan(code, scene(n)),
      ) ||
      !Array.isArray(chain) ||
      chain.length > 4 ||
      (!history.length && !chain.length) ||
      new Set(chain).size !== chain.length ||
      chain.some((n) => !pilot(n) || n === id) ||
      (pupil !== undefined && (!pilot(pupil) || pupil === id || chain.includes(pupil)))
    )
      return false;
    known.add(code);
    return true;
  });
}

function evaluate([plan, stamp, history, chain, pupil]: Page, hour: number): Discovery {
  let positive = 0,
    practice = 0,
    field = 0,
    observed = 0,
    weighted = 0,
    total = 0;
  const latest = history[0];
  let wins = 0;
  for (const [i, n] of history.entries()) {
    const source = kind(n);
    if (source === 'practice') practice++;
    if (source === 'field') field++;
    if (source === 'observed') observed++;
    if (scoreOf(n) > 0) {
      wins++;
      if (source !== 'observed') positive++;
    }
    const weight = (source === 'field' ? 2.5 : source === 'observed' ? 0.35 : 1) * 0.74 ** i;
    weighted += scoreOf(n) * weight;
    total += weight;
  }
  const teacher = chain.at(-1);
  const untested = teacher !== undefined && !history.length;
  const score = total ? Math.round(weighted / total) : 0;
  const age = hour - stamp;
  const confidence = rating((untested ? 51 : 44 + score * 0.36 + Math.min(14, total * 3)) * 2 ** (-age / (24 * 28)));
  const consecutive = history.length >= 2 && scoreOf(history[0]!) <= 0 && scoreOf(history[1]!) <= 0;
  const failedField = latest !== undefined && kind(latest) === 'field' && scoreOf(latest) < -30;
  const active = untested
    ? age <= 72
    : positive >= 2 && score > 0 && confidence >= 44 && !consecutive && !failedField && age <= lifetime;
  return {
    plan,
    reason: active
      ? untested
        ? 'provisional'
        : 'active'
      : age > (untested ? 72 : lifetime)
        ? 'expired'
        : failedField
          ? 'serious'
          : consecutive
            ? 'consecutive'
            : positive < 2
              ? history.length < 2
                ? 'new'
                : 'insufficient'
              : 'weak',
    confidence,
    trials: history.length,
    wins,
    practice,
    field,
    observed,
    score,
    active,
    depth: chain.length,
    ...(teacher !== undefined && { teacher }),
    ...(pupil !== undefined && { student: pupil }),
    ...(latest !== undefined && {
      last: { hour: stamp, context: scene(latest), source: kind(latest), score: scoreOf(latest) },
    }),
  };
}

const value = (view: Discovery) => view.score + view.confidence * 0.28 + Math.min(6, view.trials) * 1.4;
function rank(a: Discovery, b: Discovery) {
  return Number(b.active) - Number(a.active) || value(b) - value(a) || a.plan - b.plan;
}
export function discoveries(id: number, record: RecordOfService, hour: number): Discovery[] {
  const all = pages(id, record, hour)
    .map((row) => evaluate(row, hour))
    .sort(rank);
  for (const item of all) {
    const alternative = all.find(
      (other) =>
        other.plan !== item.plan &&
        ((conditionValue(item.plan) ^ conditionValue(other.plan)) &
          conditionMask(item.plan) &
          conditionMask(other.plan)) ===
          0,
    );
    if (alternative) item.alternative = alternative.plan;
  }
  return all;
}
export function discovery(id: number, record: RecordOfService, hour: number, plan?: number) {
  const all = discoveries(id, record, hour);
  return plan === undefined ? all[0] : all.find((view) => view.plan === plan);
}
export function choose(id: number, record: RecordOfService, context: number, hour: number) {
  return discoveries(id, record, hour).find((view) => view.active && matchesPlan(view.plan, context))?.plan;
}

// Every pilot gets their own permutation, with no preferred winning combination.
// Probe less familiar candidates, revisit witnesses and test changes to one step.
export function propose(id: number, record: RecordOfService, context: number, hour: number): number {
  if (!pilot(id) || !visibleScene(context) || !validHour(hour)) throw new RangeError('Invalid practice scene');
  const n = validHour(record.research?.n ?? -1) ? record.research!.n : 0;
  const seed = seedOf(id);
  const cycle = n % 5;
  const explore = Math.floor(n / 5) * 2 + Number(cycle === 1);
  const offset = (seed + explore * [1, 3, 7, 9, 11, 13, 17, 19][seed % 8]!) % 25;
  const draw = () => encodePlan(63, context, 1 + Math.floor(offset / 5), 1 + (offset % 5));
  if (cycle < 2) return draw();
  const views = discoveries(id, record, hour);
  const plausible = views.filter((view) => matchesPlan(view.plan, context));
  const random = roll(seed + n * 67 + hour);
  if (cycle === 2) {
    const verify = plausible.filter(
      (view) => (!view.active && view.trials < 2 && view.score >= 0) || view.trials === 0,
    );
    if (verify.length) return verify[random % verify.length]!.plan;
    // Test transfer to a near neighbor with a single changed circumstance.
    const similar = views.find(
      (view) => view.active && !matchesPlan(view.plan, context) && neighbor(view.plan, context),
    );
    if (similar) return encodePlan(63, context, ...steps(similar.plan));
  }
  const first = plausible[0];
  if (!first) return draw();
  if (cycle === 3 && random % 3 === 0) {
    const pair = steps(first.plan);
    const side = random % 2;
    pair[side] = 1 + ((pair[side]! + ((random >>> 4) % 4)) % 5);
    return encodePlan(63, context, ...pair);
  }
  const candidate = plausible.reduce((a, b) =>
    value(b) + 40 / Math.sqrt(b.trials + 1) > value(a) + 40 / Math.sqrt(a.trials + 1) ? b : a,
  );
  return cycle === 4 && first.active ? first.plan : candidate.plan;
}
function neighbor(plan: number, context: number) {
  const diff = (conditionValue(plan) ^ context) & conditionMask(plan);
  return diff !== 0 && !(diff & (diff - 1));
}

function retain(list: Page[], page: Page, hour: number) {
  if (list.length >= size) {
    let index = 0,
      worst = Infinity;
    for (const [i, row] of list.entries()) {
      const view = evaluate(row, hour);
      const utility =
        value(view) +
        (view.active ? 30 : 0) +
        ((view.observed || view.field) && hour - row[1] < 48 ? 30 : 0) -
        Math.min(160, (hour - row[1]) / 2);
      if (utility < worst) {
        index = i;
        worst = utility;
      }
    }
    list.splice(index, 1);
  }
  list.push(page);
}

// Fold neighboring examples only after a successful contrast. One new varying
// condition at a time. A failed generalization narrows back to its last context.
function broaden(list: Page[], page: Page, context: number, hour: number) {
  if (
    page[2].some((item) => scoreOf(item) <= 0) ||
    page[3].length ||
    page[4] !== undefined ||
    conditionMask(page[0]) !== 63
  )
    return;
  const other = list.find(
    (item) =>
      item !== page &&
      !item[3].length &&
      item[4] === undefined &&
      item[0] >>> 12 === page[0] >>> 12 &&
      neighbor(item[0], context) &&
      scoreOf(item[2][0]!) > 0 &&
      evaluate(item, hour).active,
  );
  if (!other) return;
  const mask = conditionMask(other[0]) & ~(conditionValue(other[0]) ^ context);
  if (!mask) return;
  const code = encodePlan(mask, context & mask, ...steps(page[0]));
  if (list.some((item) => item[0] === code)) return;
  page[0] = code;
  page[2] = page[2].concat(other[2]).slice(0, 6);
  list.splice(list.indexOf(other), 1);
}

export function observe(
  id: number,
  record: RecordOfService,
  context: number,
  plan: number,
  score: number,
  hour: number,
  source: Source,
) {
  if (
    !pilot(id) ||
    !validHour(hour) ||
    !matchesPlan(plan, context) ||
    !Number.isFinite(score) ||
    Math.abs(score) > 100 ||
    !sources.includes(source)
  )
    return;
  const list = pages(id, record, hour);
  if (future(record, hour)) return;
  let page = list.find((item) => item[0] === plan);
  if (!page) {
    page = [plan, hour, [], []];
    retain(list, page, hour);
  }
  if (score <= 0 && conditionMask(plan) !== 63) {
    const code = encodePlan(63, context, ...steps(plan));
    const exact = list.find((item) => item[0] === code);
    if (exact) {
      list.splice(list.indexOf(page), 1);
      page = exact;
    }
    if (page[0] !== code) page.splice(4);
    page[0] = code;
    page[2] = page[2].filter((n) => scene(n) === context);
  }
  page[1] = hour;
  page[2].unshift((context << 10) | (sources.indexOf(source) << 8) | (Math.round(score) + 100));
  page[2].length = Math.min(page[2].length, 6);
  if (score > 0 && source !== 'observed') broaden(list, page, context, hour);
  const n = record.research?.n ?? 0;
  record.research = { n: validHour(n) ? (n + 1) % 1000000000 : 1, pages: list };
}

function future(record: RecordOfService, hour: number) {
  const list = record.research?.pages;
  return Array.isArray(list) && list.some((row) => Array.isArray(row) && validHour(row[1]) && row[1] > hour);
}

export function trusts(person: RecordOfService, peer: number, hour: number) {
  const bond = person.temper?.peers.find((tie) => tie.id === peer);
  return !!bond && bond.at <= hour && bond.resentment < 25 && bond.trust >= 55;
}
export function share(id: number, record: RecordOfService, student: number, target: RecordOfService, hour: number) {
  if (
    !pilot(id) ||
    !pilot(student) ||
    id === student ||
    record === target ||
    future(record, hour) ||
    future(target, hour) ||
    !validHour(hour) ||
    !trusts(record, student, hour) ||
    !trusts(target, id, hour)
  )
    return false;
  const source = pages(id, record, hour);
  const known = pages(student, target, hour);
  if (known.some((entry) => entry[3].at(-1) === id && entry[1] === hour)) return false;
  for (const view of source.map((row) => evaluate(row, hour)).sort(rank)) {
    if (
      !view.active ||
      !view.last ||
      view.last.source === 'observed' ||
      view.last.score <= 0 ||
      hour - view.last.hour > 72 ||
      view.depth >= 4
    )
      continue;
    const row = source.find((entry) => entry[0] === view.plan)!;
    if (row[3].includes(student) || known.some((entry) => entry[0] === view.plan)) continue;
    if (known.length >= size && known.every((entry) => evaluate(entry, hour).active)) return false;
    retain(known, [view.plan, hour, [], [...row[3], id]], hour);
    row[4] = student;
    target.research = { n: validHour(target.research?.n ?? -1) ? target.research!.n : 0, pages: known };
    return true;
  }
  return false;
}

// Pack the best usable rule for each distinct gate. A broader rule that would
// always win has already covered the narrower one. The room never re-ranks.
export function manifest(id: number, record: RecordOfService, hour: number) {
  const ideas = discoveries(id, record, hour);
  const active = ideas.filter((item) => item.active).map((item) => item.plan);
  return refineOrders(id, record, hour, mind8.cognitionOrders(id, record, hour, active), ideas);
}
