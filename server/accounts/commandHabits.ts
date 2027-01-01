// Compact, recent tendencies. A witnessed loadout cannot select an item the
// crew doesn't own. A transfer never counts as another independent observation.
import { PILOT_LIMIT } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';

export type PatternBook = [
  hour: number,
  recent: number[],
  advice?: [from: number, stamp: number, pair: number, target: number] | null,
  taught?: [to: number, stamp: number, pair: number, target: number],
];
export interface Habits {
  frame?: number;
  utility?: number;
  priority?: number;
  from?: number;
  to?: number;
}
const inside = (n: number, end: number) => Number.isSafeInteger(n) && n >= 0 && n <= end;
const current = (stamp: number, hour: number) => inside(stamp, hour) && hour - stamp <= 168;
const teacher = (id: number) => inside(id, PILOT_LIMIT - 1);
function read(record: RecordOfService, hour: number) {
  const book = record.patterns;
  if (!Array.isArray(book) || !inside(book[0], hour) || !Array.isArray(book[1]) || book[1].length > 9) return;
  if (!book[1].every((n) => inside(n, 131071) && (n & 255) <= 200)) return;
  return book;
}
export function noteHabit(
  record: RecordOfService,
  hour: number,
  frame: number,
  utility: number,
  priority: number,
  score: number,
  source: 'field' | 'observed' | 'practice',
) {
  if (
    !inside(hour, Number.MAX_SAFE_INTEGER) ||
    !inside(frame, 5) ||
    !inside(utility, 3) ||
    !inside(priority, 7) ||
    (!frame && !priority) ||
    !Number.isFinite(score) ||
    Math.abs(score) > 100
  )
    return;
  const book = read(record, hour) ?? [hour, []];
  if (!current(book[0], hour)) book[1] = [];
  book[0] = hour;
  // Keep separate frame/utility pairing and target categories. Give full weight only to field trials.
  const code = (Math.round(score) + 100) | ((frame ? frame * 4 + utility : 0) << 8) | (priority << 13);
  book[1].unshift(code + (source === 'field' ? 65536 : 0));
  if (book[1].length > 9) book[1].pop();
  record.patterns = book;
}
function preference(recent: number[], mask: number, shift: number) {
  const rank = new Map<number, { sum: number; wins: number }>();
  for (const [i, event] of recent.entries()) {
    const key = (event >>> shift) & mask;
    if (!key) continue;
    const stats = rank.get(key) ?? { sum: 0, wins: 0 };
    const points = (event & 255) - 100;
    stats.sum += points * (event >= 65536 ? 2 : 1) * 0.8 ** i;
    if (points > 0) stats.wins++;
    rank.set(key, stats);
  }
  let best = 0,
    top = 8;
  for (const [key, item] of rank)
    if (item.wins >= 2 && item.sum > top) {
      best = key;
      top = item.sum;
    }
  return best;
}
function fill(pair: number, target: number): Habits {
  return {
    ...(pair >= 4 && pair < 24 && { frame: pair >>> 2, utility: pair & 3 }),
    ...(target && inside(target, 7) && { priority: target }),
  };
}
export function habits(record: RecordOfService, hour: number): Habits {
  const book = read(record, hour);
  if (!book) return {};
  const [stamp, recent, advice, taught] = book;
  const pair = current(stamp, hour) ? preference(recent, 31, 8) : 0;
  const target = current(stamp, hour) ? preference(recent, 7, 13) : 0;
  if (pair || target) {
    const shared =
      Array.isArray(taught) &&
      teacher(taught[0]) &&
      current(taught[1], hour) &&
      taught[2] === pair &&
      taught[3] === target;
    return { ...fill(pair, target), ...(shared && { to: taught[0] }) };
  }
  if (
    Array.isArray(advice) &&
    teacher(advice[0]) &&
    current(advice[1], hour) &&
    hour - advice[1] <= 48 &&
    (!recent.length || stamp < advice[1])
  )
    return { ...fill(advice[2], advice[3]), from: advice[0] };
  return {};
}

export function exchangeHabits(
  id: number,
  record: RecordOfService,
  student: number,
  target: RecordOfService,
  hour: number,
) {
  const book = read(record, hour);
  if (!book || !current(book[0], hour) || !teacher(id) || !teacher(student) || id === student) return;
  const own = habits(record, hour);
  const other = habits(target, hour);
  if (own.from !== undefined || (!own.frame && !own.priority) || other.frame || other.priority) return;
  if (
    ![record, target].every((row, i) =>
      row.temper?.peers.some(
        (item) => item.id === (i ? id : student) && item.trust >= 55 && item.resentment < 25 && item.at <= hour,
      ),
    )
  )
    return;
  const pair = own.frame ? own.frame * 4 + own.utility! : 0;
  const copy = read(target, hour) ?? [hour, []];
  if (copy[1].length && current(copy[0], hour)) return;
  copy[2] = [id, hour, pair, own.priority ?? 0];
  target.patterns = copy;
  book[3] = [student, hour, pair, own.priority ?? 0];
}
