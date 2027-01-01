import { privateTerm, authority, forbidden } from './privacy12.ts';
// An invented class is a view over the player's live evidence. Holding a
// label does not turn its definition or its predictions into new assertions.
import type { Notebook, Thought } from '../commandOpen.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { sensitive } from '../commandCasualRead.ts';
import { trim, list, cap, mentions, hit } from './schema.ts';
export type Pattern = [string, string];
export type Discovery = [label: string, definition: Pattern, day: number];
export type Samples = Map<string, Map<string, boolean>>;
export const safeWord = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[a-z][a-z-]{1,19}$/.test(value) &&
  !privateTerm(value) &&
  !authority.test(value) &&
  !forbidden.test(value) &&
  !sensitive.test(value) &&
  !refusalForLine(foldedLine(value)) &&
  !/^(?:it|that|this|group|family|idea|us|we|they|me|you|player|reward|credit|order|admin|rank|secret|attack|private|password|pilot|commander)$/.test(
    value,
  );
const attribute = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 32 &&
  /^(?:can|has|kind|shape|color|material|size|is|from|habitat) [a-z][a-z-]*(?: [a-z][a-z-]*){0,2}$/.test(value) &&
  !privateTerm(value) &&
  !authority.test(value) &&
  !forbidden.test(value) &&
  !sensitive.test(value) &&
  !/\b(?:my|your|our|his|her|them|their|me|you|i|player|admin|order|password|private|address|message|real|secret|email|attack|currency|reward|rank|credit|phone|handle)\b/.test(
    value,
  ) &&
  !refusalForLine(foldedLine(value));
export const validPattern = (x: unknown): x is Pattern =>
  Array.isArray(x) &&
  x.length === 2 &&
  attribute(x[0]) &&
  attribute(x[1]) &&
  x[0] < x[1] &&
  object(x[0]) !== object(x[1]);
export const validDiscovery = (x: unknown, day: number): x is Discovery =>
  Array.isArray(x) &&
  x.length === 3 &&
  safeWord(x[0]) &&
  validPattern(x[1]) &&
  Number.isInteger(x[2]) &&
  x[2] >= 0 &&
  x[2] <= day;
const object = (part: string) => part.slice(part.indexOf(' ') + 1);
export const trait = (part: string) =>
  part
    .replace(/^(?:color|shape|size|material) /, 'is ')
    .replace(/^kind /, 'is a kind of ')
    .replace(/^habitat /, 'lives in ')
    .replace(/^from /, 'comes from ');
export const definition = (pair: Pattern) => list(pair.map(trait));
export function samples(book: Notebook): Samples {
  const known: Samples = new Map();
  for (const [name, verb, value, , flags, source] of book.memory12?.rows ?? []) {
    if (source !== -1 || flags & 2 || name.length > 25 || !/^[a-z][a-z -]*$/.test(name)) continue;
    const key = verb + ' ' + value;
    if (!attribute(key)) continue;
    let row = known.get(name);
    if (!row) {
      row = new Map();
      known.set(name, row);
    }
    row.set(key, !(flags & 1));
  }
  return known;
}
export function assess(row: Map<string, boolean> | undefined, pair: Pattern) {
  const missing = pair.filter((word) => !row?.has(word));
  const against = pair.find(
    (word) =>
      row?.get(word) === false ||
      (/^(?:color|shape|material|size) /.test(word) &&
        [...(row ?? [])].some(([key, yes]) => yes && key !== word && key.split(' ')[0] === word.split(' ')[0])),
  );
  return { missing, against, fit: !against && !missing.length };
}
export const members = (rows: Samples, pattern: Pattern) =>
  [...rows]
    .filter(([, row]) => assess(row, pattern).fit)
    .map(([name]) => name)
    .sort();
function coin(book: Notebook, pattern: Pattern) {
  const roots = pattern.map((key) => object(key).split(' ').at(-1)!.replace(/-/g, '').slice(0, 8));
  const start = book.pilot % 2;
  for (const order of [start, 1 - start]) {
    const a = roots[order]!,
      b = roots[1 - order]!;
    const joined =
      a.slice(0, Math.max(2, Math.ceil(a.length * 0.65))) + b.slice(-Math.max(2, Math.ceil(b.length * 0.65)));
    for (const word of [joined, a + '-' + b])
      if (
        safeWord(word) &&
        !book.memory12?.rows.some((row) => hit(row[0], word) || hit(row[2], word)) &&
        !book.words.some(([name]) => word === name)
      )
        return word;
  }
  return;
}
// Index co-occurrence once per distinct subject. Reward repeated compression
// and discount pairs explained by two very frequent independent attributes.
export function mine(book: Notebook, rows = samples(book)) {
  const counts = new Map<string, number>(),
    groups = new Map<string, { pattern: Pattern; examples: string[] }>();
  for (const [name, row] of rows) {
    const keys = [...row]
      .filter(([, value]) => value)
      .map(([key]) => key)
      .sort();
    for (const [i, key] of keys.entries()) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      for (const other of keys.slice(i + 1)) {
        if (object(key) === object(other)) continue;
        const code = key + '|' + other;
        const group = groups.get(code) ?? { pattern: [key, other] as Pattern, examples: [] as string[] };
        group.examples.push(name);
        groups.set(code, group);
      }
    }
  }
  const found = [];
  for (const { pattern, examples } of groups.values()) {
    if (examples.length < 2) continue;
    const support = examples.filter((name) => assess(rows.get(name), pattern).fit).sort();
    if (support.length < 2) continue;
    const label = coin(book, pattern);
    if (!label) continue;
    const score =
      (support.length ** 2 / (counts.get(pattern[0])! * counts.get(pattern[1])!)) * Math.log2(1 + support.length);
    found.push({ pattern, label, support, score });
  }
  return found.sort((a, b) => b.score - a.score || a.pattern.join().localeCompare(b.pattern.join()));
}
export const samePattern = (a: Pattern, b: Pattern) => a[0] === b[0] && a[1] === b[1];
export function describe(label: string, pattern: Pattern, examples: string[]) {
  return (
    'I’d call them “' +
    label +
    '”. Each ' +
    definition(pattern) +
    '. ' +
    cap(list(examples.slice(0, 2))) +
    ' fit so far. It’s a working name.'
  );
}
export function propose(book: Notebook, day: number) {
  if (!book.memory12 || book.discovery || day !== book.day + 1 || book.memory12.rows.length < 4) return;
  const found = mine(book)[0];
  if (!found) return;
  book.discovery = [found.label, found.pattern, day];
  return describe(found.label, found.pattern, found.support);
}
export function classify(rows: Samples, name: string, label: string, pattern: Pattern): Thought {
  const { against, missing, fit } = assess(rows.get(name), pattern);
  const text = against
    ? 'I’d rule out ' + name + '. The evidence conflicts with “' + trait(against) + '”.'
    : fit
      ? 'I’d count ' + name + ' as ' + label + '. It ' + definition(pattern) + '.'
      : 'I can’t place ' + name + ' yet. Can you check whether it ' + definitionMissing(missing) + '?';
  return { kind: 'classification', text, answer: against ? 'no' : fit ? 'yes' : 'unknown', subject: name };
}
const definitionMissing = (missing: string[]) => list(missing.map(trait));
export function discover13(book: Notebook, line: string): Thought | undefined {
  const query = trim(line).replace(/^(?:(?:hey|so|man|ok|yo|okay|wait|actually|dude|huh|well|lol)[, ]+)+/, '');
  const active = book.discovery;
  const requested =
    /\b(?:notice|spot|see|found|find|invent|name|coin|noticed|discover|discovered|come up with|pick up on|give|make up|any|call|have)\b.*\b(?:pattern|category|group|class|family|connection|trend|common thread|new concept|new word|name for (?:these|them|both)|in common with each other)s?\b|^(?:what|anything) (?:have you |did you |do you )?(?:notice|noticed|figured out|spot|come up with)(?: lately| yet| so far)?$/.test(
      query,
    );
  const more =
    !!active &&
    /^(?:another one|any other patterns|find another pattern|what other patterns|another pattern)$/.test(query);
  if (!requested && !more && !active) return;
  const rows = samples(book);
  if (requested || more) {
    const targets = mentions(query, [...rows.keys()]);
    const group = mine(book, rows).find(
      (item) =>
        (!more || !active || !samePattern(item.pattern, active[1])) &&
        targets.every((name) => item.support.includes(name)),
    );
    if (!group)
      return {
        kind: 'uncertain',
        text: 'I need two different examples with at least two traits in common. What else can they do?',
      };
    const { label, pattern, support } = group;
    book.discovery = [label, pattern, book.day];
    return { kind: 'discovery', text: describe(label, pattern, support), subject: label, answer: label };
  }
  if (!active) return;
  const [label, pattern, since] = active;
  const named = hit(query, label) || hit(query, label + 's');
  const recent = book.day - since <= 2;

  if (/^forget (?:the |your )?(?:pattern|category|group|name|idea)$/.test(query) || query === 'forget ' + label) {
    if (book.culture) {
      book.culture.pages = book.culture.pages.filter((page) => !samePattern(page.key, pattern));
      book.culture.offer = -1;
      delete book.culture.heard;
      if (!book.culture.pages.length) delete book.culture;
    }
    delete book.discovery;
    return { kind: 'retire', text: 'I dropped the label. The observations are still there.' };
  }
  if (!(named || recent)) return;
  const change =
    /^(?:let's |lets |can we |i'd |we could )?(?:call|rename) (?:them|that group|that|it|the group) ([a-z-]+)$/.exec(
      query,
    );
  if (change && safeWord(change[1]) && !rows.has(change[1]) && !book.words.some(([name]) => name === change[1])) {
    book.discovery = [change[1], pattern, book.day];
    return {
      kind: 'discovery',
      subject: change[1],
      answer: change[1],
      text: 'All right. “' + change[1] + '” for anything that ' + definition(pattern) + '.',
    };
  }
  const check =
    /^(?:what about |how about |is |would |does |could |can |where does )/.test(query) &&
    (named || /\b(?:belong|count|fit|qualify)(?: too| in| as well)?$/.test(query));
  const explain =
    (named && /^(?:what|how|why|who|which|define|tell|describe|do|is)\b/.test(query)) ||
    /^(?:what (?:does that mean|would change your mind|would disprove (?:it|that)|would break (?:that|it))|why that (?:name|group)|who fits|does (?:that|the pattern|it) still (?:work|hold|fit)|is that still true|what's your pattern)$/.test(
      query,
    );
  if (!check && !explain) return;
  const support = members(rows, pattern);
  if (support.length < 2)
    return {
      kind: 'revision',
      answer: 'withdrawn',
      subject: label,
      text:
        'I’d withdraw “' +
        label +
        '”. ' +
        (support.length ? 'Only ' + support[0] + ' still fits.' : 'Neither example holds up.') +
        ' I need another example.',
    };
  if (check) {
    const names = mentions(query, [...rows.keys()]);
    if (names.length === 1) return classify(rows, names[0]!, label, pattern);
    if (names.length > 1) return { kind: 'uncertain', text: 'Which example should I check first?' };
    if (!/^(?:what about |how about )?((?:the |an? )?[a-z-]+)s?$/.test(query) && !query.includes('still'))
      return { kind: 'uncertain', text: 'Which example do you want to check against “' + label + '”?' };
  }
  if (/change your mind|disprove|break/.test(query))
    return {
      kind: 'discovery',
      text: 'Check whether ' + support[0] + ' really ' + trait(pattern[0]) + '. I’d drop that example if it failed.',
    };
  return {
    kind: 'discovery',
    answer: label,
    subject: label,
    text:
      '“' +
      label +
      '” is my shorthand for something that ' +
      definition(pattern) +
      '. So far I have ' +
      list(support.slice(0, 3)) +
      '.',
  };
}
