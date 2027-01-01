// A private group can discuss a coined label. The unit of evidence is a
// commander's own check, never the number of times their view was relayed.
import type { Notebook, Thought } from '../commandOpen.ts';
import { POPULATION } from '../../../shared/commanders.ts';
import {
  definition,
  validPattern,
  members,
  mine,
  samples,
  samePattern,
  safeWord,
  classify,
  type Pattern,
} from './discover13.ts';
import { trim, hit, mentions } from './schema.ts';
type Vote = [pilot: number, word: string, day: number, turn: number]; // an empty word retires an earlier endorsement
// via identifies the most recent received packet, not necessarily the pilot
// who supplied the winning word. Keep each retained vote's own last hop.
// Older notebooks only recorded via. Do not infer a sender for mixed mail.
type Entry = { key: Pattern; votes: Vote[]; via: number; at: number; through?: number[] };
export interface Culture {
  pilot: number;
  pages: Entry[];
  offer: number;
  sent: boolean;
  // No text or copied evidence. A follow-up must refer to the preceding reply.
  heard?: [turn: number, day: number, via: number];
}
const alive = 30,
  limit = 14;
const pilot = (n: number) => Number.isInteger(n) && n >= 0 && n < POPULATION;
const within = (n: number, high: number) => Number.isInteger(n) && n >= 0 && n <= high;
export function validCulture(value: unknown, day: number, owner: number, turns: number): value is Culture {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { pilot: id, pages, offer, sent, heard } = value as Culture;
  if (
    !pilot(id) ||
    id !== owner ||
    !Object.keys(value).every((key) => ['pilot', 'pages', 'offer', 'sent', 'heard'].includes(key)) ||
    !Array.isArray(pages) ||
    pages.length > 3 ||
    typeof sent !== 'boolean' ||
    !(offer === -1 || within(offer, turns)) ||
    (!pages.length && offer !== -1)
  )
    return false;
  const known = new Set<string>();
  for (const entry of pages) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      !Object.keys(entry).every((k) => ['key', 'votes', 'via', 'at', 'through'].includes(k)) ||
      !validPattern(entry.key) ||
      known.has(entry.key.join()) ||
      !(entry.via === -1 || (pilot(entry.via) && entry.via !== owner)) ||
      !within(entry.at, day) ||
      !Array.isArray(entry.votes) ||
      !entry.votes.length ||
      entry.votes.length > limit ||
      (entry.through !== undefined &&
        (!Array.isArray(entry.through) ||
          entry.through.length !== entry.votes.length ||
          entry.through.some(
            (via, i) => via !== -1 && (!pilot(via) || via === owner || entry.votes[i]?.[0] === owner),
          )))
    )
      return false;
    known.add(entry.key.join());
    const seen = new Set<number>();
    for (const vote of entry.votes) {
      if (
        !Array.isArray(vote) ||
        vote.length !== 4 ||
        !pilot(vote[0]) ||
        seen.has(vote[0]) ||
        (vote[1] !== '' && !safeWord(vote[1])) ||
        !within(vote[2], entry.at) ||
        !within(vote[3], vote[0] === owner ? turns : 10000000)
      )
        return false;
      seen.add(vote[0]);
    }
  }
  if (offer !== -1 && (!pages[0] || !pages[0].votes.some((vote) => pages[0]!.at - vote[2] <= alive))) return false;
  if (heard !== undefined) {
    if (
      !Array.isArray(heard) ||
      heard.length !== 3 ||
      !within(heard[0], turns) ||
      !within(heard[1], day) ||
      !pilot(heard[2]) ||
      heard[2] === owner
    )
      return false;
    const first = pages[0];
    if (
      !first ||
      !first.votes.some(
        (vote, i) =>
          vote[1] && vote[2] <= heard[1] && heard[1] - vote[2] <= alive && route(first, i, owner) === heard[2],
      )
    )
      return false;
  }
  return JSON.stringify(value).length <= 2400;
}
function fresh(day: number, votes: Vote[]) {
  return votes.filter((row) => day - row[2] <= alive);
}
function combine(day: number, owner: number, old: Vote[], changes: Vote[]) {
  const records = new Map<number, Vote>();
  for (const row of fresh(day, [...old, ...changes])) {
    const prior = records.get(row[0]);
    if (!prior || row[2] > prior[2] || (row[2] === prior[2] && row[3] > prior[3])) records.set(row[0], row);
  }
  // Bound the origin list. Keep our own record, then the most recent reports.
  return [...records.values()]
    .sort((a, b) => Number(b[0] === owner) - Number(a[0] === owner) || b[2] - a[2] || b[3] - a[3] || a[0] - b[0])
    .slice(0, limit)
    .map((row) => [...row] as Vote);
}
function route(page: Entry, index: number, owner: number) {
  const vote = page.votes[index]!;
  if (vote[0] === owner) return -1;
  if (page.through) return page.through[index]!;
  return page.votes.length === 1 || vote[0] === page.via ? page.via : -1;
}
function priorIndex(previous: Entry | undefined, vote: Vote) {
  return previous?.votes.findIndex((row) => row.every((value, i) => vote[i] === value)) ?? -1;
}
function recorded(
  key: Pattern,
  votes: Vote[],
  day: number,
  owner: number,
  previous: Entry | undefined,
  sender?: number,
): Entry {
  const via = sender ?? previous?.via ?? -1;
  const through = votes.map((vote) => {
    if (vote[0] === owner) return -1;
    const index = priorIndex(previous, vote);
    return previous && index >= 0 ? route(previous, index, owner) : (sender ?? -1);
  });
  return { key: [...key], votes, at: day, via, through };
}
function front(state: Culture, entry: Entry) {
  delete state.heard;
  state.pages = [entry, ...state.pages.filter((page) => !samePattern(page.key, entry.key))].slice(0, 3);
  while (state.pages.length > 1 && JSON.stringify(state).length > 2350) state.pages.pop();
}
function tally(day: number, entry: Entry) {
  const counts = new Map<string, number>();
  const active = fresh(day, entry.votes);
  for (const [, word] of active) if (word) counts.set(word, (counts.get(word) ?? 0) + 1);
  const ranked = [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  return {
    word: ranked[0]?.[0],
    origins: active.filter((row) => row[1]).length,
    withdrawn: active.filter((row) => !row[1]).length,
    ranked,
  };
}
export function cultureReport(book: Notebook) {
  return (book.culture?.pages ?? []).map((entry) => ({
    ...tally(book.day, entry),
    key: [...entry.key],
    via: entry.via,
    local: members(samples(book), entry.key).length,
  }));
}
export function cultureNotes(book: Notebook) {
  return cultureReport(book).map(
    (group) =>
      (group.word ?? 'Inactive') +
      ' · ' +
      group.origins +
      ' sources · ' +
      group.local +
      ' local matches · ' +
      group.withdrawn +
      ' withdrawn',
  );
}
function blank(id: number): Culture {
  return { pilot: id, pages: [], offer: -1, sent: false };
}
function prepare(book: Notebook, entry: Entry | undefined, withdraw: boolean): Thought {
  const { day, pilot: id } = book;
  const local = book.discovery;
  const rows = samples(book);
  const best = !entry && !local ? mine(book, rows)[0] : undefined;
  const key = entry?.key ?? local?.[1] ?? best?.pattern;
  const uncertain: Thought = {
    kind: 'uncertain',
    text: 'I need a pattern with two examples or a current report from a wingmate before I can pass it along.',
  };
  if (!key) return uncertain;
  const group = book.culture ?? blank(id);
  const past = group.pages.find((page) => samePattern(page.key, key));
  const current = fresh(day, past?.votes ?? []);
  const own = current.find((row) => row[0] === id);
  const checked = members(rows, key).length >= 2;
  const preferred = local && samePattern(local[1], key) ? local[0] : best?.label;
  const report = past ? tally(day, past) : undefined;
  // A tie preserves a local variant. A clear majority supplies the name for
  // a newly verified report. Never convert an unchecked relay into a vote.
  const contender = report?.ranked[0];
  const backing = report?.ranked.find(([word]) => word === preferred)?.[1] ?? 0;
  // A single influential neighbor cannot erase a dialect. A pilot
  // reevaluates an established term only on a new, explicit share.
  const margin = 2 + (id % 3);
  const converged = preferred && own?.[1] === preferred && contender && contender[1] - backing >= margin;
  const choice = converged ? contender[0] : (preferred ?? report?.word);
  let vote: Vote | undefined;
  if (withdraw && !own?.[1]) return { kind: 'uncertain', text: 'I don’t have an endorsement of my own to withdraw.' };
  if (withdraw || (!checked && own?.[1])) vote = [id, '', day, book.turns];
  else if (checked && choice && (own?.[1] !== '' || preferred)) vote = [id, choice, day, book.turns];
  const votes = combine(day, id, current, vote ? [vote] : []);
  if (!votes.length) return uncertain;
  if (vote && vote[1]) book.discovery = [vote[1], [...key], day];
  if (withdraw && local && samePattern(local[1], key)) delete book.discovery;
  front(group, recorded(key, votes, day, id, past));
  group.offer = book.turns;
  group.sent = false;
  book.culture = group;
  const name = vote?.[1] ?? report?.word;
  return {
    kind: 'share',
    text: name ? 'I can pass along “' + name + '” as a working term.' : 'I can pass along the withdrawal.',
    answer: name ? 'proposal' : 'withdrawal',
  };
}
export function pending17(book: Notebook) {
  return book.culture?.offer === book.turns;
}
export function pass17(from: Notebook, to: Notebook, id: number, day: number) {
  const group = from.culture;
  const packet = group?.pages[0];
  if (
    !group ||
    group.sent ||
    !pending17(from) ||
    !packet ||
    day < packet.at ||
    day - packet.at > 2 ||
    !validCulture(group, from.day, from.pilot, from.turns) ||
    (to.culture !== undefined && !validCulture(to.culture, to.day, id, to.turns)) ||
    group.pilot !== from.pilot ||
    !pilot(id) ||
    from.pilot === id
  )
    return false;
  const next = to.culture ? structuredClone(to.culture) : blank(id);
  const prior = next.pages.find((page) => samePattern(page.key, packet.key));
  const votes = combine(
    day,
    id,
    prior?.votes ?? [],
    packet.votes.filter((row) => row[0] !== id),
  );
  // Pruning an expired vote is not a successful transfer. Require fresh
  // evidence from the packet that actually survived the recipient's limit.
  if (!votes.some((vote) => priorIndex(prior, vote) < 0)) return false;
  front(next, recorded(packet.key, votes, day, id, prior, from.pilot));
  // Receiving another topic cancels any old pending offer on this page.
  next.offer = -1;
  next.sent = false;
  if (!validCulture(next, day, id, to.turns) || JSON.stringify({ ...to, day, pilot: id, culture: next }).length > 15980)
    return false;
  to.culture = next;
  group.sent = true;
  return true;
}
const discuss =
  /\b(?:the (?:pattern|shared word|crew term|crew name|shared pattern|working name)|their (?:pattern|word|idea)|other commanders|your wingmate|the others|our word|the group name|the rumou?r|the crew call|other pilots|shared vocabulary|how many (?:sources|commanders|reports)|who (?:coined|shared|proposed) (?:it|that))\b/;
const offer =
  /^(?:(?:please|can you|could you|go ahead and) )?(?:share|send|teach|pass on|pass along|relay|spread|forward|retract|withdraw) (?:the |our |your |my |that |their |this )?(?:(?:shared|working|new|crew) )?(?:pattern|idea|term|word|category|group name|coined word|name for them|endorsement)(?: (?:with|to|for) (?:the |another |a |my |our |your )?(?:wingmate|crew|pilot|commander|team|others))?$/;
export function culture17(book: Notebook, line: string): Thought | undefined {
  const query = trim(line).replace(/^(?:(?:ok|hey|so|yeah|well|all right|alright|then)[, ]+)+/, '');
  const group = book.culture;
  const pages = group?.pages ?? [];
  if (offer.test(query)) {
    const heard = /\b(?:shared|their|crew)\b/.test(query);
    const chosen = !heard && book.discovery ? pages.find((x) => samePattern(x.key, book.discovery![1])) : pages[0];
    return prepare(book, chosen, /\b(?:retract|withdraw)\b/.test(query));
  }
  if (
    /^(?:forget|clear|discard) (?:the |our |their )?(?:shared (?:words|patterns|vocabulary)|crew terms|rumou?rs)$/.test(
      query,
    )
  ) {
    if (
      book.discovery &&
      pages.some(
        (page) =>
          samePattern(page.key, book.discovery![1]) && page.votes.some((vote) => vote[1] === book.discovery![0]),
      )
    )
      delete book.discovery;
    delete book.culture;
    return { kind: 'retire', text: 'I cleared the shared labels from this notebook.' };
  }
  if (!group || !pages.length) return;
  const reference = group.heard;
  if (
    reference &&
    reference[0] + 1 === book.turns &&
    book.day - reference[1] <= 2 &&
    /^(?:who (?:told you|shared|said|sent|taught you|passed along)(?: (?:it|that|this|the word))?|where did you hear (?:it|that|this)(?: from)?|what(?:'s| is) your source)$/.test(
      query,
    )
  ) {
    const page = pages[0]!;
    if (
      !page.votes.some(
        (vote, i) => vote[1] && book.day - vote[2] <= alive && route(page, i, book.pilot) === reference[2],
      )
    )
      return { kind: 'uncertain', text: 'That report has expired. I need a fresh check.' };
    return { kind: 'source', text: 'I heard the term from another commander.', source: reference[2] };
  }
  if (
    /^(?:does (?:that|it|the pattern) still|what (?:would change|would disprove|would break)|(?:forget|drop) (?:the )?pattern|(?:any|spot|find|discover|notice) (?:other |another )?patterns?)\b/.test(
      query,
    )
  )
    return;
  const named = pages.filter((page) =>
    fresh(book.day, page.votes).some(([, word]) => word && (hit(query, word) || hit(query, word + 's'))),
  );
  const explicit = discuss.test(query);
  const selected = named[0] ?? pages[0]!;
  const { word: leader, origins, ranked, withdrawn } = tally(book.day, selected);
  const word = ranked.find(([label]) => hit(query, label) || hit(query, label + 's'))?.[0] ?? leader;
  const change =
    /^(?:let's |lets |can we |i'd )?(?:call|rename) (?:it|that|the pattern|their word|the group|them) ([a-z-]+)$/.exec(
      query,
    );
  const prior = book.discovery;
  if (!explicit && prior && (!named.length || samePattern(prior[1], selected.key))) return;
  if (!explicit && !change && !named.length) return;
  if (!explicit && !change && !/^(?:what|why|which|how|is|would|does|could|can|who|tell|define|describe)\b/.test(query))
    return;
  if (named.length > 1)
    return { kind: 'uncertain', text: 'I’ve heard that name used for different groups. Which traits did you mean?' };
  if (!word)
    return {
      kind: 'uncertain',
      text: withdrawn
        ? 'The endorsements I heard were withdrawn. I’d set that label aside.'
        : 'That report is out of date. Can we check it again?',
    };
  const local = samples(book);
  const matches = members(local, selected.key);
  const checked = matches.length >= 2;
  if (
    change ||
    /^(?:adopt|use|accept) (?:the |their |that |our )?(?:shared |crew )?(?:word|term|pattern|name)$/.test(query)
  ) {
    if (!checked)
      return {
        kind: 'uncertain',
        text: 'I’ve heard the name, but I need two matching examples here before I’ll adopt it.',
      };
    const chosen = change?.[1] ?? word;
    if (!safeWord(chosen) || local.has(chosen) || book.words.some((row) => row[0] === chosen))
      return { kind: 'uncertain', text: 'That name won’t work here. Could you suggest a different word?' };
    book.discovery = [chosen, [...selected.key], book.day];
    return {
      kind: 'discovery',
      answer: chosen,
      subject: chosen,
      text: 'I’ll use “' + chosen + '” here. I can check it against ' + matches[0] + ' and ' + matches[1] + '.',
    };
  }
  if (named.length && /^(?:does|would|could|is|can) /.test(query)) {
    const examples = mentions(query, [...local.keys()]);
    if (examples.length === 1) return classify(local, examples[0]!, word, selected.key);
  }
  front(group, selected);
  const other = ranked.find(([label]) => label !== word);
  const variant = other ? ' Others say “' + other[0] + '”.' : '';
  const i = selected.votes.findIndex((vote) => vote[1] === word && book.day - vote[2] <= alive);
  const via = route(selected, i, book.pilot);
  const own = selected.votes[i]![0] === book.pilot;
  if (via >= 0) {
    group.heard = [book.turns, book.day, via];
    if (JSON.stringify(group).length > 2400 || JSON.stringify(book).length > 16000) delete group.heard;
  }
  const text =
    (via >= 0
      ? 'I heard “' + word + '” from another commander. '
      : own
        ? 'I proposed “' + word + '”. '
        : 'I heard “' + word + '”, but I can’t trace the sender. ') +
    'It ' +
    definition(selected.key) +
    '. ' +
    origins +
    (origins === 1 ? ' source. ' : ' sources. ') +
    (checked ? 'I have ' + matches.length + ' matches here.' : 'I haven’t verified it here.') +
    variant;
  return { kind: 'culture', subject: word, answer: word, text, ...(via >= 0 ? { source: via } : {}) };
}
export function prompt17(book: Notebook, day: number) {
  const entry = book.culture?.pages[0];
  if (!entry || entry.at !== day - 1 || entry.via === -1) return;
  const { word } = tally(day, entry);
  if (word && members(samples(book), entry.key).length < 2)
    return 'I heard the word “' + word + '”. Have you seen anything that ' + definition(entry.key) + '?';
  return;
}
