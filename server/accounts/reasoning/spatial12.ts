// The event ledger owns physical positions. A typed location can update that
// ledger, but a recollection must never move an object or create a witness.
import type { Notebook, Thought } from '../commandOpen.ts';
import { bare, cap, mentions } from './schema.ts';
import { spoken } from './ask12Words.ts';
import { forbidden, singleValue } from './privacy12.ts';
import type { Claim } from './memory12.ts';
import { question } from './worldQuery.ts';
import { remember } from './worldRecord.ts';
import { place, positioned, prep, scene, validWorld, type Entry } from './worldScene.ts';

const spatial =
  /^(?:(?:kept|found|stored|hidden|parked|placed|located|living|based|sitting|waiting|held|stashed|standing|stationed) )?(in|at|on|inside|under|beneath|near|beside|behind|above|below|outside|next to|within) (.+)$/;
const destination = (text: string) => bare(spatial.exec(text)?.[2] ?? text);

// Remove positive aliases of a displaced location, never a separate trait,
// signed retraction or hearsay about a different subject.
function displace(book: Notebook, subject: string, current: string, absent = '') {
  const outdated = (name: string, value: string) =>
    subject === name && (absent ? destination(value) === absent : destination(value) !== current);
  for (const row of book.memory12?.rows ?? []) {
    if (row[1] === 'location' && !(row[4] & 3) && outdated(row[0], row[2])) row[4] |= 2;
  }
  if (book.details) {
    book.details.rows = book.details.rows.filter(([name, key, value]) => key !== 'location' || !outdated(name, value));
    if (!book.details.rows.length) delete book.details;
  }
  book.facts.facts = book.facts.facts.filter(
    ([name, verb, value, negative]) =>
      negative || verb !== 'is' || name !== subject || !spatial.test(value) || !outdated(name, value),
  );
}

// Scene writes have already passed the world parser. Ignore belief-only
// entries, ownership, and goals. A denial of X only rules out X.
export function observed12(book: Notebook, kind: string) {
  const ledger = book.extra11?.world;
  if (!ledger || !['world-event', 'world-repair', 'world-view'].includes(kind)) return;
  const changes = new Map<string, Entry>();
  for (const event of ledger.events) {
    if (event[7] === book.day && !event[5] && (positioned(event[0]) || event[0] === 'absent'))
      changes.set(event[1], event);
  }
  for (const [name, event] of changes) {
    displace(book, name, place(event[0]) ? event[2] : '', event[0] === 'absent' ? event[2] : '');
  }
}

// The location slot stores a destination only. Recover its preposition from
// this turn if supplied, retaining the world's container and surface rules.
function preposition(line: string, target: string) {
  const before = line.lastIndexOf(target);
  const word =
    before < 0
      ? undefined
      : /\b(in|at|inside|into|within|on|onto|under|beneath|near|beside|behind|above|below|outside|next to|to) (?:the |an? )?$/.exec(
          line.slice(0, before),
        )?.[1];
  return prep(word ?? 'in', target);
}

export function placed12(book: Notebook, claims: Claim[], line: string) {
  const ledger = book.extra11?.world;
  for (const claim of claims) {
    if (claim.relation !== 'location' || claim.negative) continue;
    const { subject, object } = claim;
    if (
      !book.memory12?.rows.some(
        (row) => row[0] === subject && row[1] === 'location' && row[2] === object && row[4] === 0,
      )
    )
      continue;
    const target = destination(object);
    if (ledger?.events.some((event) => event[1] === subject || event[2] === subject)) {
      const copy = { ...ledger, events: ledger.events.slice(), day: book.day };
      // Updating a typed slot cannot retract an earlier witnessed event.
      const result = remember(copy, preposition(line, target), subject, target, '', '', false, '', false);
      if (result && result.kind !== 'world-question' && validWorld(copy)) {
        ledger.events = copy.events;
        ledger.day = copy.day;
      } else {
        const old = scene(ledger.events).positions.get(subject);
        displace(book, subject, old && place(old[0]) ? old[2] : '');
        continue;
      }
    }
    displace(book, subject, target);
  }
}

// A secondhand legacy concept stays in its signed source tuple. Do not
// promote it into the local scene, change its age, or enable a new transfer.
function reported(book: Notebook, subject: string): Thought | undefined {
  if (
    book.memory12?.rows.some((row) => row[0] === subject && row[1] === 'location' && !(row[4] & 2)) ||
    book.details?.rows.some((row) => row[0] === subject && row[1] === 'location')
  )
    return;
  const rows = book.facts.facts.filter(
    ([name, verb, value]) => name === subject && verb === 'is' && spatial.test(value),
  );
  const first = rows[0];
  if (!first || rows.some((row) => !row[5].length)) return;
  const source = first[5].at(-1);
  if (source === undefined || !singleValue(subject) || !singleValue(first[2])) return;
  if (rows.some((row) => row[3] || destination(row[2]) !== destination(first[2]))) {
    return { kind: 'uncertain', subject, text: 'I don’t have a confirmed location for ' + subject + '.' };
  }
  return {
    kind: 'recall',
    source,
    subject,
    answer: destination(first[2]),
    text: 'I heard from another commander that ' + cap(subject) + ' is ' + first[2] + '.',
  };
}

export function spatial12(book: Notebook, query: string): Thought | undefined {
  if (
    !/\b(?:where|location|locate|find|which place|what place)\b/.test(query) ||
    forbidden.test(query) ||
    /\bfind out\b/.test(query) ||
    /\b(?:if|would .+ be|might|were|was|suppose|think|thinks|thought|believe|believes|saw|knows?|heard|learn|told|from|earlier|previously|before|originally|first|used to|why|who|when|yesterday)\b/.test(
      query.replace(/\b(?:do|did) you know\b/g, ''),
    )
  )
    return;
  const ledger = book.extra11?.world;
  const names = mentions(spoken(query), [
    ...(ledger?.events.map((event) => event[1]) ?? []),
    ...book.facts.facts.map((row) => row[0]),
    ...(book.memory12?.rows.map((row) => row[0]) ?? []),
  ]);
  if (names.length !== 1) return;
  const subject = names[0]!;
  if (
    ledger?.events.some((event) => event[1] === subject && !event[5] && (positioned(event[0]) || event[0] === 'absent'))
  ) {
    // Resolve nested paths, handoffs and departures from the live scene.
    return question({ ...ledger }, 'where is ' + subject, book.pilot);
  }
  return reported(book, subject);
}
