// Resolve a narrowly addressed permission to the same one-hop message as
// "A note for the crew". Never send an entire line or a hearsay answer.
import type { Notebook, Thought } from '../commandOpen.ts';
import { facts12, learn12, memoSubject, point12, type Fact } from './memory12.ts';
import { singleValue } from './privacy12.ts';
import { ago, cap, trim } from './schema.ts';

const place =
  /^(?:(?:meeting|rally|assembly|pickup|departure|landing|gathering|collection|drop-off|check-in) (?:spot|place|point|site|area)|(?:next|first|last|final|planned) (?:stop|port|destination|waypoint)|(?:repair|service|departure|supply|refueling|arrival) (?:bay|pier|dock|port|depot|station)|rendezvous|destination|waypoint)$/;
const office =
  /^(?:(?:chief|head|assistant|first|second) )?(?:quartermaster|captain|navigator|mechanic|engineer|cook|helmsman|bosun|steward|lookout|purser|officer)$/;
const craft =
  /^(?:[a-z-]+ ){0,2}(?:ship|boat|tug|shuttle|skiff|barge|hauler|cutter|ferry|trawler|vessel|cruiser|transport|yacht)$/;
const label = /^word for [a-z-]+(?: [a-z-]+)?$/;
const request =
  /^(?:(?:please|go ahead and|you (?:can|may|have permission to)(?: now)?|you've got (?:my )?permission to|feel free to|this is public)[, ]+)*(?:pass|teach|share|tell|relay|send) (.+)$/;
const toPeer =
  /(?:^| )(?:to |with )?(?:the )?(?:next |other |rest of the )?(?:pilot|wingmate|commander|crew|team|everyone)(?: |$)/;
const intro = /^(?:our|the) (.+?) is (?:at |in )?([a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2})$/;
const nameEnding = /(?:'s (?:correct |current )?name| (?:called|named))$/;
function topic(text: string) {
  const key = text.replace(/^(?:the |our )/, '').replace(nameEnding, '');
  if (place.test(key) || label.test(key)) return key;
  if (office.test(key) || (craft.test(key) && nameEnding.test(text))) return key + ' name';
  return '';
}
function addressed(text: string) {
  const parts = trim(text).split(/[.!]+ +/);
  if (parts.length > 2 || text.includes('?')) return;
  const statement = parts.length === 2 ? parts[0] : undefined;
  const body = request.exec(parts.at(-1)!)?.[1];
  if (!body || !toPeer.test(body)) return;
  const item = body
    .replace(toPeer, ' ')
    .trim()
    .replace(/ (?:on|along)$/, '');
  const claim = statement && intro.exec(statement);
  if (statement && (!claim || !place.test(claim[1]!))) return;
  const wanted =
    claim && /^(?:it|that|this)$/.test(item)
      ? claim[1]!
      : /^(?:where (?:we're|we are) stopping next|where we'll stop next)$/.test(item)
        ? 'next stop'
        : topic(item);
  if (!wanted || (claim && claim[1] !== wanted)) return;
  return { wanted, value: claim ? claim[2] : undefined };
}
function subject(query: string) {
  const question = trim(query.split(/[.?!]+ +/)[0]!);
  const word = /^what (?:do|did) we call (.+?)(?: around here| here)?$/.exec(question);
  if (word) return topic('word for ' + word[1]);
  const key = /^(?:who|what|where)(?:'s| is| was) (.+)$/.exec(question)?.[1];
  return key ? topic(key) : '';
}
export function crewCue(line: string) {
  if (
    !/\b(?:point|spot|stop|port|dock|bay|pier|site|area|place|station|depot|destination|rendezvous|waypoint|name|called|named|captain|quartermaster|pilot|crew|everyone|wingmate|commander|team|call)\b/.test(
      line,
    )
  )
    return false;
  const statement = intro.exec(trim(line));
  return !!(statement && place.test(statement[1]!)) || !!subject(line) || !!addressed(line);
}
function local(fact: Fact, key: string) {
  if (fact.retired || fact.negative || fact.source !== undefined) return false;
  if (fact.relation === 'name') return fact.subject + ' name' === key;
  if (fact.subject !== key) return false;
  return label.test(key)
    ? fact.relation === 'glossary'
    : place.test(key) && ['is', 'kind', 'location'].includes(fact.relation);
}

export function dispatch18(book: Notebook, text: string): Thought | undefined {
  if (!crewCue(text)) return;
  const send = addressed(text);
  const statement = intro.exec(trim(text));
  if (!send && statement && place.test(statement[1]!)) {
    const key = statement[1]!,
      value = statement[2]!;
    if (!singleValue(value) || !learn12(book, [{ subject: key, relation: 'is', object: value, correction: true }]))
      return;
    return { kind: 'detail', subject: key, answer: value, text: 'Got it. The ' + key + ' is ' + value + '.' };
  }
  const key = send?.wanted ?? subject(text);
  if (!key) return;
  const facts = facts12(book);
  const known = facts.filter((row) => local(row, key));
  const reports = facts.filter(
    (row) =>
      !row.negative && !row.retired && row.subject === key && row.relation === 'message' && row.source !== undefined,
  );
  const candidates = send || known.length ? known : reports;
  const first = candidates[0];
  if (!send?.value && candidates.some((row) => row.object !== first?.object))
    return { kind: 'clarify', text: 'I have conflicting reports. Which one should I use?' };
  if (send) {
    const object = send.value ?? first?.object;
    if (!object || !singleValue(object) || !memoSubject(key))
      return { kind: 'clarify', text: 'I need a single, first-hand detail for that message.' };
    const claims = [{ subject: key, relation: 'message', object, correction: true }];
    if (send.value) claims.push({ subject: key, relation: 'is', object, correction: true });
    if (!learn12(book, claims.reverse()) || book.memory12?.offer !== book.turns)
      return { kind: 'clarify', text: 'I couldn’t prepare that message.' };
    return {
      kind: 'dispatch',
      subject: key,
      text: 'I have one message for a wingmate. ' + cap(key) + ' is ' + object + '.',
    };
  }
  if (!first || (label.test(key) && first.source === undefined)) return;
  point12(book, first.subject, facts.indexOf(first));
  const pending = book.memory12;
  // An immediate readback can confirm the same pending memo. Delivery,
  // revocation, a detour or an expired offer are never resurrected.
  if (
    pending &&
    pending.offer >= 0 &&
    pending.offer === book.turns - 1 &&
    pending.rows[0]?.[0] === key &&
    pending.rows[0][2] === first.object &&
    pending.rows[0][3] === book.day
  )
    pending.offer = book.turns;
  const source = first.source;
  const prefix = source === undefined ? 'You told me ' : 'I heard from another commander ';
  const named = key.endsWith(' name');
  const description = named
    ? 'The ' + key.slice(0, -5) + ' is called ' + cap(first.object)
    : 'The ' + key + ' is ' + first.object;
  return {
    kind: 'recall',
    subject: key,
    answer: first.object,
    ...(source === undefined ? {} : { source }),
    text: prefix + ago(book.day, first.day) + '. ' + description + '.',
  };
}
