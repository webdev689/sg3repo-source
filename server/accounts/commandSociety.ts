// A Union's book belongs to its whole roster. Keep one copy in the watch, not
// 25 copies or a second transaction. Lookups belong to this particular snapshot.
import { describeSteps, matchesPlan, validPlan } from '../../shared/commandPlan.ts';
import { planetName } from '../../shared/union/catalog.ts';
import type { Registry } from '../../shared/union/state.ts';
import type { Front } from '../../shared/war/war.ts';
import { groupOf as originalRoster, nameOf } from './commandNames.ts';
import {
  type Council,
  debriefUnion,
  deliberate,
  type Leanings,
  rivalOf,
  soundBoard,
  unionName,
  willingness,
} from './commandPolitics.ts';
export { type Leanings, type UnionSeat, unionName } from './commandPolitics.ts';
import { location } from './commandEncounter.ts';
import { familiarRoute } from './commandTrends.ts';
import { discoveries } from './commandDiscovery.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { rating } from './commandTemper.ts';

const day = 24;
const values = ['care', 'boldness', 'teaching', 'supply', 'peace'] as const;
type Value = (typeof values)[number];
const customs = {
  care: ['We count heads before we leave.', 'Last one up, last one out.'],
  boldness: ['We give the lead to whoever wants the hard drop.', 'First through the hatch.'],
  teaching: ['Our veterans take a new crew through the drills.', 'Learn it twice. Teach it once.'],
  supply: ['We check the next crew’s stores before we launch.', 'A spare in every hold.'],
  peace: ['We try to settle a fight before the next drop.', 'Leave it on the deck.'],
} as const;
type Deed = 'loss' | 'stranded' | 'rescue' | 'carried' | 'stand' | 'injury' | 'hard' | 'win' | 'defeat';
type Account = [at: number, region: string, deed: Deed, weight: number, live: boolean];
type Exercise = [at: number, author: number, plan: number, merit: number];
export interface UnionBook {
  key: string;
  at: number;
  esteem: number;
  habits: number[];
  focus: Value;
  memories: Account[];
  exercise?: Exercise;
  council?: Council;
}
type UnionOf = (id: number) => string;
const membership = new WeakMap<RecordOfService, UnionBook>();
const reports = new WeakMap<RecordOfService, Account>();

// Only practice a maneuver from a proven lesson. The manual outlives an instructor's
// posting. It conveys neither their score nor a new first-hand claim or room order.
export function archiveExercise(id: number, record: RecordOfService, hour: number, context: number) {
  const lesson = membership.get(record)?.exercise;
  if (!lesson) return;
  const [stamp, author, plan] = lesson;
  if (stamp >= hour || hour - stamp > 180 * day || id === author || !validPlan(plan) || !matchesPlan(plan, context))
    return;
  if (record.temper?.peers.some((peer) => peer.id === author && (peer.resentment >= 25 || peer.trust < 50))) return;
  if (
    record.research &&
    (!Array.isArray(record.research.pages) ||
      record.research.pages.some((page) => !Array.isArray(page) || page[0] === plan))
  )
    return;
  return plan;
}

function importance([stamp, , , weight, live]: Account, hour: number) {
  return weight + (live ? 20 : 0) - (hour - stamp) / (2 * day);
}

// Collect at most one highlight per pilot between saves. Deferred receipts have
// their original dates. We never count the rolling personal history a second time.
export function unionReport(record: RecordOfService, report: Account) {
  const old = reports.get(record);
  if (!old || importance(report, report[0]) > importance(old, report[0])) reports.set(record, report);
}

function newBook(key: string): UnionBook {
  return { key, at: -1, esteem: 50, habits: [0, 0, 0, 0, 0], focus: 'care', memories: [] };
}

function valid(book: UnionBook) {
  return (
    typeof book.key === 'string' &&
    Number.isSafeInteger(book.at) &&
    Number.isInteger(book.esteem) &&
    book.esteem === rating(book.esteem) &&
    values.includes(book.focus) &&
    Array.isArray(book.habits) &&
    book.habits.length === values.length &&
    book.habits.every((n) => Number.isFinite(n) && n >= 0) &&
    (!book.exercise ||
      (Array.isArray(book.exercise) &&
        book.exercise.length === 4 &&
        book.exercise.every(Number.isFinite) &&
        validPlan(book.exercise[2]))) &&
    Array.isArray(book.memories) &&
    book.memories.length <= 3 &&
    book.memories.every(
      (entry) =>
        Array.isArray(entry) &&
        entry.length === 5 &&
        Number.isSafeInteger(entry[0]) &&
        entry[0] <= book.at &&
        typeof entry[1] === 'string' &&
        Object.hasOwn(accounts, entry[2]) &&
        Number.isFinite(entry[3]) &&
        typeof entry[4] === 'boolean',
    )
  );
}

/** Each Union's book with its roster. Whoever the register has in no Union shares none. */
function groups(records: RecordOfService[], groupOf: UnionOf) {
  const books = new Map<string, UnionBook>();
  const rolls = new Map<UnionBook, number[]>();
  for (const row of records) {
    const book = row.society;
    if (book && valid(book)) books.set(book.key, book);
  }
  for (const [id, row] of records.entries()) {
    const key = groupOf === originalRoster ? unionName(id, row) : groupOf(id);
    if (!key) {
      membership.delete(row);
      continue;
    }
    const book = books.get(key) ?? newBook(key);
    books.set(key, book);
    membership.set(row, book);
    const roster = rolls.get(book) ?? [];
    roster.push(id);
    rolls.set(book, roster);
  }
  return rolls;
}

// Reading an older checkpoint invents no events and changes none of its bytes.
export function linkUnions(records: RecordOfService[], groupOf: UnionOf) {
  groups(records, groupOf);
}

export function sameUnion(first: RecordOfService, second: RecordOfService) {
  const book = membership.get(first);
  return !!book && book === membership.get(second);
}

export function custom(row: RecordOfService) {
  const book = membership.get(row);
  if (book && book.habits[values.indexOf(book.focus)]! >= 4) return book.focus;
  return;
}

export function standing(row: RecordOfService) {
  return membership.get(row)?.esteem ?? 50;
}

// The original discoverer has to have taught the exercise to a student under
// the existing trust rules. A borrowed idea cannot publish itself in a loop.
function preserve(id: number, row: RecordOfService, book: UnionBook, hour: number) {
  const pages = row.research?.pages;
  if (
    !Array.isArray(pages) ||
    !pages.some(
      (page) =>
        Array.isArray(page) &&
        ((page[4] !== undefined && (page[1] === hour || !book.exercise)) ||
          (book.exercise?.[1] === id && book.exercise[2] === page[0] && page[1] === hour)),
    )
  )
    return;
  const views = discoveries(id, row, hour);
  for (const entry of views) {
    const prior = book.exercise;
    if (prior && prior[1] === id && entry.plan === prior[2] && ['consecutive', 'serious'].includes(entry.reason))
      delete book.exercise;
    if (
      entry.student === undefined ||
      entry.depth ||
      !entry.active ||
      !entry.last ||
      entry.last.source === 'observed' ||
      entry.last.score <= 0 ||
      hour - entry.last.hour > 72
    )
      continue;
    const merit = entry.confidence + Math.min(20, entry.field * 8);
    if (!book.exercise || book.exercise[3] - (hour - book.exercise[0]) / (7 * day) < merit)
      book.exercise = [entry.last.hour, id, entry.plan, merit];
  }
}

function chronicle(book: UnionBook, entries: Account[], hour: number) {
  if (!entries.length && !book.memories.length) return;
  const sorted = book.memories
    .concat(entries)
    .filter((report) => report[0] <= hour && importance(report, hour) > 0)
    .sort((a, b) => importance(b, hour) - importance(a, hour) || b[0] - a[0]);
  book.memories = [];
  for (const account of sorted) {
    if (book.memories.some((event) => event[1] === account[1])) continue;
    book.memories.push(account);
    if (book.memories.length === 3) break;
  }
}

function evolve(records: RecordOfService[], ids: number[], book: UnionBook, hour: number) {
  if (book.at >= hour) return;
  debriefUnion(records, ids, book, hour);
  const elapsed = book.at < 0 ? 0 : hour - book.at;
  const growth: Record<Value, number> = { care: 0, teaching: 0, peace: 0, boldness: 0, supply: 0 };
  const highlights: Account[] = [];
  const seen = new Set<string>();
  let reputation = 0;
  if (book.exercise && hour - book.exercise[0] > 180 * day) delete book.exercise;
  for (const id of ids) {
    const row = records[id]!;
    const report = reports.get(row);
    if (report) {
      reports.delete(row);
      highlights.push(report);
      const [stamp, , kind] = report;
      if (hour - stamp <= day && stamp <= hour) {
        if (kind === 'rescue') growth.care += 6;
        if (kind === 'hard' || kind === 'stand') growth.boldness += 2;
        if (kind === 'hard' || kind === 'rescue') reputation += 2;
        if (kind === 'defeat' || kind === 'loss' || kind === 'stranded') reputation--;
      }
    }
    for (const event of row.temper?.stories ?? []) {
      if (event.at !== hour) continue;
      const key = [Math.min(id, event.id), Math.max(id, event.id), event.kind].join('/');
      if (seen.has(key)) continue;
      seen.add(key);
      switch (event.kind) {
        case 'argued':
          reputation--;
          break;
        case 'reconciled':
          growth.peace += 5;
          reputation++;
          break;
        case 'stocked':
          growth.supply += 6;
          reputation++;
          break;
        case 'drilled':
          growth.teaching += 2;
          break;
        case 'helped':
          growth.care += 3;
          reputation++;
          break;
        case 'raced':
          growth.boldness++;
          break;
        case 'won':
        case 'lost':
        case 'radio':
        case 'advised':
        case 'agreed':
          break;
      }
    }
    if (row.retired === undefined) preserve(id, row, book, hour);
  }
  chronicle(book, highlights, hour);
  // Distinct habits take hold over many encounters. Small changes in the
  // leaders' scores shouldn't change the saying everyone uses overnight.
  const fading = 2 ** (-elapsed / (day * 7));
  book.habits = values.map((name, index) => Math.round((book.habits[index]! * fading + growth[name]) * 100) / 100);
  // Older praise and disputes fade. A busy Union should still be able to lose standing.
  book.esteem = rating(50 + (book.esteem - 50) * 0.96 ** elapsed + Math.max(-3, Math.min(3, reputation)));
  book.at = hour;
}

export function rememberUnions(records: RecordOfService[], hour: number, groupOf: UnionOf) {
  const rolls = groups(records, groupOf);
  const books = [...rolls.keys()];
  if (books.every((book) => book.at >= hour)) return;
  for (const row of records) if (row.society) delete row.society;
  for (const [book, ids] of rolls) {
    evolve(records, ids, book, hour);
    records[ids[0]!]!.society = book;
  }
  // Compare with how often every other crew does this. Without that baseline
  // a routine drill outnumbers a supply handoff almost everywhere. The small
  // prior stops a single rare event from displacing a settled tradition.
  const common = values.map((_unused, i) => 6 + books.reduce((sum, b) => sum + b.habits[i]!, 0) / books.length);
  for (const book of books) {
    const strength = (trait: Value) => {
      const i = values.indexOf(trait);
      return book.habits[i]! / common[i]!;
    };
    const best = values.reduce((a, b) => (strength(a) >= strength(b) ? a : b));
    if (strength(best) > strength(book.focus) * 1.25) book.focus = best;
  }
}

const accounts: Record<Deed, string> = {
  loss: 'a crew had to replace a soldier',
  stranded: 'a soldier missed extraction',
  rescue: 'a soldier helped a squadmate',
  carried: 'a soldier was carried out',
  stand: 'a soldier held out alone',
  injury: 'a soldier was wounded',
  hard: 'a crew won a tough fight',
  win: 'a crew won a fight',
  defeat: 'a crew took a defeat',
};

function verdict(record: RecordOfService, report: Account) {
  const person = record.temper!;
  const close = ['loss', 'stranded', 'injury', 'carried', 'defeat'].includes(report[2]);
  if (person.goal === 'Regroup' || (person.field?.fear ?? 0) >= 40)
    return { opinion: 'I’d wait for relief before heading back.', preference: -9 };
  if (close)
    return person.nerve >= 60 || person.goal === 'Settle a score'
      ? { opinion: 'I want another shot at that place.', preference: 8 }
      : { opinion: 'I’d pick a safer drop next time.', preference: -6 };
  return person.drive >= 60
    ? { opinion: 'I want to lead the next drop there.', preference: 9 }
    : { opinion: 'I’d go back with a good crew.', preference: 4 };
}

function chosen(row: RecordOfService, hour: number) {
  const book = membership.get(row);
  if (!book || book.at < 0 || book.at > hour) return;
  const events = book.memories;
  // Revisit a different page each week. A later crew can still remember
  // these incidents after everyone who first flew there has moved on.
  const entry = events[Math.floor(hour / (7 * day)) % Math.max(1, events.length)];
  if (entry && entry[0] <= hour && importance(entry, hour) > 0) return entry;
  return;
}

export function unionWeight(record: RecordOfService, hour: number, region: string, squad?: readonly number[]) {
  const board = membership.get(record)?.council;
  const rally = board?.target === region ? 7 * willingness(record, hour, board) : 0;
  const regular = familiarRoute(record, hour, region, squad) + rally;
  const report = chosen(record, hour);
  if (!report || report[1] !== region || !record.temper) return regular;
  const age = Math.max(0, 1 - (hour - report[0]) / (30 * day));
  return regular + Math.round(verdict(record, report).preference * age);
}

export function society(record: RecordOfService, hour: number) {
  const book = membership.get(record);
  if (!book || book.at < 0 || book.at > hour || !record.temper) return;
  const entry = chosen(record, hour);
  const place = entry && location(entry[1]);
  const history =
    entry && place
      ? (entry[4] ? 'The field report says ' : 'Our patrol log says ') + accounts[entry[2]] + ' at ' + place + '.'
      : '';
  const peers = record.temper.peers
    .filter((peer) => peer.at <= hour && peer.resentment < 25 && peer.trust >= 55)
    .sort((a, b) => b.affinity + b.trust - a.affinity - a.trust);
  const companion = peers[0]?.id;
  const mentor = record.campaign?.mentor;
  const established = custom(record);
  const saying = customs[book.focus];
  const lesson =
    book.exercise && validPlan(book.exercise[2]) ? ' On the range we ' + describeSteps(book.exercise[2]) + '.' : '';
  return {
    tradition: (established ? saying[0] : 'We’re still finding our feet.') + lesson,
    expression: established ? saying[1] : 'We haven’t settled on a saying yet.',
    reputation: book.esteem,
    history,
    site: entry?.[1].split('/')[0] ?? '',
    ...(entry ? verdict(record, entry) : { opinion: '', preference: 0 }),
    ...(mentor !== undefined && peers.some((peer) => peer.id === mentor) && { mentor }),
    ...(companion !== undefined && { companion }),
    focus: book.focus,
  };
}

export function rallyInterest(record: RecordOfService, hour: number) {
  return willingness(record, hour, membership.get(record)?.council);
}

// Publish the appointment and any transfers before the attendance and squad
// decisions. The whole transaction is still guarded by the watch's stamp.
export function musterUnions(
  records: RecordOfService[],
  hour: number,
  fronts: readonly Front[],
  leave: Set<string>,
  register?: Registry,
  leans?: Leanings,
) {
  const rolls = groups(records, originalRoster);
  if (!deliberate(records, rolls, hour, fronts, leave, register, leans)) return;
  for (const row of records) if (row.society) delete row.society;
  for (const [book, ids] of rolls) records[ids[0]!]!.society = book;
  linkUnions(records, originalRoster);
}

export function politics(records: RecordOfService[]) {
  const rolls = groups(records, originalRoster);
  return [...rolls].flatMap(([book, ids]) => {
    const board = book.council;
    if (!board || !soundBoard(board)) return [];
    return [{ ...board, key: book.key, members: ids.filter((id) => records[id]!.retired === undefined).length }];
  });
}

const asks = {
  leader: /\b(?:leader|leads|runs|command)\b/,
  rival: /\b(?:rivals?|prestige|competition)\b/,
  orders: /\b(?:campaign|offensive|rally|orders)\b/,
  recruiting: /\b(?:recruiting|recruits?)\b/,
};
/** Whether a line about a Union asks for what its board knows. */
export const asksBoard = (prompt: string) => Object.values(asks).some((ask) => ask.test(prompt));

/** What a pilot says of their Union. Where the public register is open, its leader, rival and rally are said. */
export function unionBulletin(
  row: RecordOfService,
  hour: number,
  prompt: string,
  register?: Registry,
): { text: string; citation?: string } | undefined {
  const book = membership.get(row);
  const board = book?.council;
  if (!book || !board || board.watch !== hour || !soundBoard(board)) return;
  const house = register?.unions[book.key];
  if (register && (!house || !register.members[house.leader]?.ai)) return;
  const called = (tag: string) => (register ? register.unions[tag]!.name + ' [' + tag + ']' : tag);
  const key = called(book.key);
  const leader = house ? Number(house.leader.slice(1)) : board.leader;
  if (asks.leader.test(prompt)) return { text: nameOf(leader) + ' leads ' + key + '.', citation: 'p' + leader };
  if (asks.rival.test(prompt)) {
    const rival = rivalOf(board, book.key, register);
    return {
      text: rival ? key + ' is out to beat ' + called(rival) + ' this week.' : 'We haven’t picked a rival yet.',
    };
  }
  if (asks.orders.test(prompt)) {
    const goal = house?.goal;
    const ours = board.until > hour && (!goal || board.target.startsWith(goal + '/'));
    const place = ours ? location(board.target) : goal && planetName(goal);
    const does = register && !goal ? ' is heading for ' : ' is rallying at ';
    return { text: place ? key + does + place + '.' : 'No Union orders right now.' };
  }
  if (asks.recruiting.test(prompt))
    return {
      text: board.accepting > hour ? key + ' is looking for new pilots.' : 'Our last recruitment drive is over.',
    };
  return;
}
