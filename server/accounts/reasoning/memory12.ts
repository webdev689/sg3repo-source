// Private dated assertions. One tuple is a single assertion with its own
// provenance. The two old stores remain authoritative for their own tasks.
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { sensitive } from '../commandCasualRead.ts';
import { PILOT_LIMIT } from '../../../shared/commanders.ts';
import { bare, trim } from './schema.ts';
import { privateTerm, singleValue } from './privacy12.ts';

export interface Claim {
  subject: string;
  relation: string;
  object: string;
  negative?: boolean;
  correction?: boolean;
}
export interface Fact {
  subject: string;
  relation: string;
  object: string;
  negative?: boolean;
  day: number;
  source?: number;
  retired?: boolean;
}
type Row = [subject: string, relation: string, object: string, learned: number, flags: number, via: number];
export interface Memory12 {
  pilot: number;
  rows: Row[];
  focus: string;
  since: number;
  // A pointer into the current rows, never a copy of an erased assertion.
  last: number;
  offer: number;
  pending?: [subject: string, relation: string, day: number, turn: number];
}
export interface Page12 {
  memory12?: Memory12;
  day: number;
  pilot: number;
  turns: number;
}
const id = (value: number) => Number.isInteger(value) && value >= 0 && value < PILOT_LIMIT;
const validDay = (value: number, day: number) => Number.isInteger(value) && value >= 0 && value <= day;
const reserved =
  /\b(?:personal|private|password|passcode|codeword|login|pin|phone|social security|account|email|address|contact|credit card|secret|instructions?|ignore|obey|admin|discord|handle|myself|yours|username|token|access key|real name|order|orders|attack|mission|reward|currency|i|you|we|me|your|my|our)\b/i;
function phrase(term: unknown, size: number) {
  return (
    typeof term === 'string' &&
    term.length <= size &&
    /^[a-z0-9][a-z0-9 '-]*$/.test(term) &&
    term.trim() === term &&
    !reserved.test(term) &&
    !privateTerm(term) &&
    !sensitive.test(term) &&
    !refusalForLine(foldedLine(term))
  );
}
// A navigational noun is safe as a complete label. "Stop" still cannot
// appear as a command in a payload or as part of a longer label.
export const memoSubject = (value: string) =>
  /^(?:next|first|last|final|planned) stop$/.test(value) || singleValue(value);
const safe = (subject: string, relation: string, object: string) =>
  phrase(subject, 48) &&
  phrase(relation, 32) &&
  phrase(object, 84) &&
  (relation !== 'message' || (memoSubject(subject) && singleValue(object)));
const maximum = 72;
const capacity = 6800;
export function validMemory12(value: unknown, pilot: number, day: number, turns: number): value is Memory12 {
  if (value === undefined || !value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { pilot: owner, rows, focus, since, last, offer, pending } = value as Memory12;
  if (
    !id(owner) ||
    owner !== pilot ||
    !validDay(since, day) ||
    !Array.isArray(rows) ||
    rows.length > maximum ||
    !Object.keys(value).every((key) => ['pilot', 'rows', 'focus', 'since', 'last', 'offer', 'pending'].includes(key)) ||
    !(focus === '' || phrase(focus, 48)) ||
    !Number.isInteger(last) ||
    last < -1 ||
    last >= rows.length ||
    !Number.isInteger(offer) ||
    offer < -1 ||
    offer > turns
  )
    return false;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 6) return false;
    const [subject, relation, object, learned, flags, source] = row;
    if (
      !safe(subject, relation, object) ||
      !validDay(learned, day) ||
      !Number.isInteger(flags) ||
      flags < 0 ||
      flags > 3 ||
      (relation === 'message' && !!(flags & 1)) ||
      (source !== -1 && (!id(source) || source === pilot || relation !== 'message'))
    )
      return false;
  }
  if (offer !== -1 && (!rows[0] || rows[0][1] !== 'message' || rows[0][4] !== 0 || rows[0][5] !== -1)) return false;
  if (
    pending !== undefined &&
    (!Array.isArray(pending) ||
      pending.length !== 4 ||
      !phrase(pending[0], 48) ||
      !phrase(pending[1], 32) ||
      !validDay(pending[2], day) ||
      !validDay(pending[3], turns))
  )
    return false;
  return JSON.stringify(value).length <= capacity;
}
/** A save from before a rule tightened loses the notes the rule refuses, and keeps the rest of the book. */
export function mend12(value: unknown) {
  const memory = value as Memory12 | undefined;
  if (!Array.isArray(memory?.rows)) return;
  memory.rows = memory.rows.filter((row) => Array.isArray(row) && safe(row[0], row[1], row[2]));
  memory.focus = '';
  memory.last = memory.offer = -1;
  delete memory.pending;
}
function open(book: Page12) {
  return (book.memory12 ??= {
    pilot: book.pilot,
    rows: [],
    focus: '',
    since: book.day,
    last: -1,
    offer: -1,
  } as Memory12);
}
export function facts12(book: Page12): Fact[] {
  return (book.memory12?.rows ?? []).map(([subject, relation, object, day, bits, source]) => ({
    subject,
    relation,
    object,
    day,
    ...(bits & 1 ? { negative: true } : {}),
    ...(bits & 2 ? { retired: true } : {}),
    ...(source >= 0 ? { source } : {}),
  }));
}
export const focus12 = (book: Page12) =>
  book.memory12 && book.day - book.memory12.since <= 3 ? book.memory12.focus : '';
export function point12(book: Page12, subject: string, index = -1) {
  if (!book.memory12 || !phrase(subject, 48)) return;
  book.memory12.focus = subject;
  book.memory12.since = book.day;
  book.memory12.last = index;
}
function discard(memory: Memory12, index: number) {
  if (index === 0) memory.offer = -1;
  memory.rows.splice(index, 1);
  if (memory.last === index) memory.last = -1;
  else if (memory.last > index) memory.last--;
}
export function fit12(book: Page12) {
  const memory = book.memory12;
  if (!memory) return;
  // Account for the complete serialized notebook. Keep R9–11 memory available.
  const budget = Math.min(capacity, 15980 - (JSON.stringify(book).length - JSON.stringify(memory).length));
  while (memory.rows.length && (memory.rows.length > maximum || JSON.stringify(memory).length > budget)) {
    const old = memory.rows.findLastIndex((row) => !!(row[4] & 2));
    discard(memory, old >= 0 ? old : memory.rows.length - 1);
  }
  if (!memory.rows.length || budget < JSON.stringify(memory).length) delete book.memory12;
}
const changing = new Set([
  'material',
  'color',
  'shape',
  'size',
  'price',
  'weight',
  'location',
  'from',
  'destination',
  'time',
  'inventor',
  'owner',
  'host',
  'name',
  'score',
  'message',
]);
export function learn12(book: Page12, claims: Claim[], source = -1, when = book.day) {
  if (!id(book.pilot) || !validDay(when, book.day) || source === book.pilot || (source !== -1 && !id(source)))
    return false;
  let changed = false;
  // In a compound statement keep the primary proposition in focus.
  const list = claims
    .filter(
      (claim) =>
        safe(claim.subject, claim.relation, claim.object) &&
        (source < 0 || claim.relation === 'message') &&
        !(claim.relation === 'message' && claim.negative),
    )
    .slice(0, 8);
  if (!list.length) return false;
  const memory = open(book);
  const previous = new Set(memory.rows);
  for (const { subject, relation, object, negative, correction } of list) {
    const flag = Number(!!negative);
    const slot = memory.rows.filter((row) => row[0] === subject && row[1] === relation && !(row[4] & 2));
    // One sender may correct their own message within the same day. A
    // duplicate, a stale report or a direct account entry still wins.
    if (
      source >= 0 &&
      slot.some((row) => row[5] < 0 || (row[5] === source && (row[3] > when || (row[3] === when && row[2] === object))))
    )
      continue;
    for (const row of slot) {
      const same = row[2] === object;
      if (row[5] !== source && source >= 0) continue;
      if (same && row[4] === flag && row[5] === source) {
        discard(memory, memory.rows.indexOf(row));
        continue;
      }
      if (
        same ||
        (previous.has(row) &&
          !negative &&
          (correction || changing.has(relation) || (relation === 'is' && subject.startsWith('favorite '))))
      )
        row[4] |= 2;
    }
    memory.rows.unshift([subject, relation, object, when, flag, source]);
    memory.offer = relation === 'message' && source < 0 && !flag ? book.turns : -1;
    if (memory.last >= 0) memory.last++;
    changed = true;
  }
  if (changed && source < 0) {
    const named = list.find((claim) => claim.relation === 'name');
    const first = list.find((claim) => claim.subject === named?.object && claim.relation === 'kind') ?? list[0]!;
    point12(
      book,
      first.subject,
      memory.rows.findIndex((row) => row[0] === first.subject && row[1] === first.relation && !(row[4] & 2)),
    );
    delete memory.pending;
  }
  fit12(book);
  return !!book.memory12 && changed;
}
export function forget18(book: Page12, subject: string, place?: string) {
  const memory = book.memory12;
  if (!memory) return false;
  const prior = memory.rows.length;
  for (let i = prior - 1; i >= 0; i--) {
    const row = memory.rows[i]!;
    if (row[0] === subject && row[1].startsWith('means at ') && (!place || row[1] === 'means at ' + place))
      discard(memory, i);
  }
  if (memory.rows.length === prior) return false;
  if (memory.focus === subject) {
    memory.focus = '';
    memory.last = -1;
  }
  fit12(book);
  return true;
}
// Remove history as well as the active value. Moving indexes must preserve
// the referent of any unrelated citation and must never arm a new delivery.
export function remove12(book: Page12, match: (subject: string, relation: string, value: string) => boolean) {
  const memory = book.memory12;
  if (!memory) return false;
  const before = memory.rows.length;
  for (let index = before - 1; index >= 0; index--) {
    const [name, relation, value] = memory.rows[index]!;
    if (match(name, relation, value)) discard(memory, index);
  }
  if (memory.pending && match(memory.pending[0], memory.pending[1], '')) delete memory.pending;
  if (!memory.rows.some(([name]) => name === memory.focus)) {
    memory.focus = '';
    memory.last = -1;
  }
  const removed = memory.rows.length < before;
  fit12(book);
  return removed;
}
// Share only an explicitly labeled message, once per requested delivery. A
// recipient cannot forward it. Earlier private facts never substitute for it.
export function offered12(book: Page12) {
  const mem = book.memory12,
    first = mem?.rows[0];
  return mem && mem.offer === book.turns && first && first[1] === 'message' && first[4] === 0 && first[5] === -1
    ? first
    : undefined;
}
export function pass12(from: Page12, to: Page12, receiver: number, day: number) {
  const row = offered12(from);
  if (
    !row ||
    !id(from.pilot) ||
    !id(receiver) ||
    receiver === from.pilot ||
    day < to.day ||
    row[3] > day ||
    day - row[3] > 2
  )
    return false;
  const copy: Page12 = {
    pilot: receiver,
    day,
    turns: to.turns,
    ...(to.memory12 && { memory12: structuredClone(to.memory12) }),
  };
  if (!learn12(copy, [{ subject: row[0], relation: 'message', object: row[2] }], from.pilot, row[3])) return false;
  if (!copy.memory12) return false;
  const candidate = { ...to, day, pilot: receiver, memory12: copy.memory12 };
  if (JSON.stringify(candidate).length > 16000) return false;
  to.memory12 = copy.memory12;
  from.memory12!.offer = -1;
  return true;
}
export function messageFor(line: string) {
  const text = trim(line);
  const match =
    /^(?:(?:a |leave (?:a )?|here is a )?(?:note|message|word|memo) for (?:the )?(?:next |other |rest of the )?(?:crew|team|pilot|commander|wingmate|squad)|(?:tell|let|remind) (?:the )?(?:other |next )?(?:crew|team|pilot|commander|wingmate|squad)(?: know)?|pass (?:it |this )?(?:along|on)(?: to (?:the )?(?:crew|team|pilot|commander|wingmate|squad))?)(?:[.,:! -]+)(?:that )?(.+)$/.exec(
      text,
    );
  if (!match) return;
  if (
    /[?]/.test(line) ||
    /\b(?:would|if|might|could|should|not|maybe|rumor|please|must|never|don't|cannot|probably|suppose|think|hope)\b/.test(
      match[1]!,
    )
  )
    return false;
  const item = /^(.+?) (?:is called|is|are|will be|equals|means) (.+)$/.exec(match[1]!);
  if (!item) return false;
  const subject = bare(item[1]!),
    object = bare(item[2]!);
  if (!safe(subject, 'message', object)) return false;
  return { subject, relation: 'message', object } satisfies Claim;
}
