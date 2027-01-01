import { authority, privateTerm } from './privacy12.ts';
import { phrase12 } from './learn12Lexicon.ts';
import { facts12 } from './memory12.ts';
import type { Notebook } from '../commandOpen.ts';
type Reason = 'direct' | 'chain' | 'estimate' | 'missing' | 'conflict';
export type Check = [
  name: string,
  relation: string,
  object: string,
  result: boolean,
  reason: Reason,
  via: string,
  day: number,
];
export type Change = [Check, Check];
export interface Review {
  focus?: number;
  last?: Check;
  changed?: Change;
  challenged?: boolean;
  bets: Check[];
  score: [number, number];
}
const safe = (x: unknown, size: number): x is string =>
  typeof x === 'string' && !privateTerm(x) && !authority.test(x) && phrase12(x, size);
export function validCheck(x: unknown, day: number): x is Check {
  return (
    Array.isArray(x) &&
    x.length === 7 &&
    safe(x[0], 32) &&
    safe(x[1], 20) &&
    safe(x[2], 36) &&
    typeof x[3] === 'boolean' &&
    typeof x[4] === 'string' &&
    ['direct', 'chain', 'estimate', 'missing', 'conflict'].includes(x[4]) &&
    (x[4] === 'chain' || x[4] === 'estimate' ? safe(x[5], 32) : x[5] === '') &&
    (x[4] !== 'estimate' || (x[1] === 'can' && x[5] !== 'can ' + x[2])) &&
    Number.isInteger(x[6]) &&
    x[6] >= 0 &&
    x[6] <= day
  );
}
export function validReview(value: unknown, day: number, turns = 10000000): value is Review {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { focus, last, changed, challenged, bets, score } = value as Review;
  return (
    Object.keys(value).every((k) => ['focus', 'last', 'changed', 'challenged', 'bets', 'score'].includes(k)) &&
    (focus === undefined || (Number.isSafeInteger(focus) && focus >= 0 && focus <= turns)) &&
    (last === undefined || validCheck(last, day)) &&
    (changed === undefined ||
      (Array.isArray(changed) &&
        changed.length === 2 &&
        Array.from(changed).every((x) => validCheck(x, day)) &&
        changed[0][0] === changed[1][0] &&
        changed[0][1] === changed[1][1] &&
        changed[0][6] <= changed[1][6])) &&
    (challenged === undefined || (challenged === true && !!last)) &&
    Array.isArray(bets) &&
    bets.length <= 4 &&
    Array.from(bets).every((x) => validCheck(x, day) && x[4] === 'estimate') &&
    new Set(bets.map((row) => row.slice(0, 3).join('|'))).size === bets.length &&
    Array.isArray(score) &&
    score.length === 2 &&
    Array.from(score).every((n) => Number.isInteger(n) && n >= 0 && n <= 10000000) &&
    score[0] <= score[1]
  );
}
export function open(book: Notebook): Review {
  return (book.review ??= { bets: [], score: [0, 0] });
}
const exclusive = /^(?:color|size|shape|location|maker|owner|inventor|price|destination|time|weight)$/;

export function resolve(book: Notebook, note: Check): Check {
  const [name, relation, value] = note;
  const rows = facts12(book).filter((row) => !row.retired && row.source === undefined);
  const visited = new Set<string>();
  let layer = [name];
  // Breadth first. A negative observation on the object overrides inheritance.
  for (let depth = 0; layer.length && depth <= 8; depth++) {
    const level = rows.filter((row) => layer.includes(row.subject));
    const found = level.filter(
      (row) => row.relation === relation && (row.object === value || (!row.negative && exclusive.test(relation))),
    );
    const match = found[0];
    if (match) {
      if (found.some((row) => !!row.negative !== !!match.negative || row.object !== match.object))
        return [name, relation, value, false, 'conflict', '', book.day];
      return [
        name,
        relation,
        match.object,
        !match.negative,
        depth ? 'chain' : 'direct',
        depth ? match.subject : '',
        match.day,
      ];
    }
    layer.forEach((word) => visited.add(word));
    layer = [
      ...new Set(
        level
          .filter((row) => row.relation === 'kind' && !row.negative && !visited.has(row.object))
          .map((row) => row.object),
      ),
    ];
  }
  return [name, relation, value, false, 'missing', '', book.day];
}
