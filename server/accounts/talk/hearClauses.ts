// What a line says of whom: each part of it with who or what it speaks of, what they did or are, and to what. A name
// given to somebody is such a part too: "my dog is called Biscuit" says "call" of the dog.
import { LIVING } from './hearFinding.ts';
import { BEING, DOING, HAVE, MODAL } from './hearTags.ts';
import type { Token } from './hearWords.ts';
import type { Clause, Entity } from './types.ts';

const WHO: ReadonlyMap<string, 'you' | 'me' | 'us'> = new Map([
  ['i', 'you'],
  ['you', 'me'],
  ['we', 'us'],
]);
const WHOSE: ReadonlyMap<string, Pronoun> = new Map([
  ['her', 'she'],
  ['his', 'he'],
  ['their', 'they'],
  ['its', 'it'],
]);
const PRONOUN = /^(?:she|he|they|it)$/;
type Pronoun = 'she' | 'he' | 'they' | 'it';

/** Where the line falls into parts: at its stops, and at a joiner somebody goes on after. */
function split(words: readonly Token[]): (readonly [from: number, to: number])[] {
  const parts: (readonly [number, number])[] = [];
  let from = 0;
  const cut = (to: number, next: number) => {
    if (to > from) parts.push([from, to]);
    from = next;
  };
  words.forEach((token, spot) => {
    if (token.tag === 'mark') cut(spot, spot + 1);
    else if (token.tag === 'joiner' && !(token.word === 'and' && plain(words, spot))) cut(spot, spot + 1);
    // "i think my phone is dying", "call me when he wakes up": what comes after it is a thing said of its own.
    else if (spot > from && OPENS.test(token.word) && goesOn(words, spot + 1) && words.slice(from, spot).some(isVerb))
      cut(spot, spot + 1);
    else if (spot >= from && token.tag === 'verb' && WRAPS.has(token.lemma) && goesOn(words, spot + 1))
      cut(spot + 1, spot + 1);
    // "that door we did not open", "i think he sat down": a new subject with its own verb.
    else if (
      spot > from &&
      (WHO.has(token.word) || PRONOUN.test(token.word)) &&
      acts(words, spot + 1) &&
      begun(words.slice(from, spot))
    )
      cut(spot, spot);
  });
  cut(words.length, words.length);
  return parts;
}
const JOINS = /^(?:and|but|then)$/;
/** Words that one thing said hangs on another by, and verbs for saying and thinking it. */
const OPENS = /^(?:when|where|before|after|until|till?|since|that|who|why|how)$/;
const WRAPS: ReadonlySet<string> = new Set(
  'think guess hope wish bet say know hear feel swear believe suppose reckon realize notice find mean'.split(' '),
);
/** Whether somebody or something and then its own verb comes next: "my phone is", "that he fell". */
const goesOn = (words: readonly Token[], from: number): boolean => {
  let spot = from;
  while (/^(?:that|like|adverb)$/.test(words[spot]?.word ?? '') || words[spot]?.tag === 'adverb') spot++;
  if (WHO.has(words[spot]?.word ?? '') || PRONOUN.test(words[spot]?.word ?? '')) return acts(words, spot + 1);
  const start = spot;
  while (spot < words.length && /^(?:article|adjective|noun|name|number)$|^pronoun$/.test(words[spot]!.tag)) {
    if (words[spot]!.tag === 'pronoun' && spot > start) break;
    spot++;
  }
  return spot > start && /^(?:noun|name)$/.test(words[spot - 1]!.tag) && acts(words, spot);
};
/** Whether an "and" joins two things rather than two things said. */
const plain = (words: readonly Token[], spot: number) => {
  for (let to = spot + 1; to < words.length && words[to]!.tag !== 'mark' && words[to]!.tag !== 'joiner'; to++)
    if (isVerb(words[to])) return false;
  return true;
};
const acts = (words: readonly Token[], spot: number): boolean =>
  isVerb(words[spot]) || (words[spot]?.tag === 'adverb' && isVerb(words[spot + 1]));
/** Whether what stands before a pronoun has its verb already, and does not turn round on it: not "what did". */
const begun = (words: readonly Token[]) =>
  words.at(-1)?.tag !== 'helper' && words.at(-1)?.tag !== 'question' && words.some(isVerb);
const isVerb = (token: Token | undefined) => token?.tag === 'verb' || token?.tag === 'helper';
const PAST = /^(?:was|were|did|had|been)$/;
const isPast = (token: Token) =>
  PAST.test(token.word) || (token.tag === 'verb' && token.word !== token.lemma && !/(?:ing|s)$/.test(token.word));

export function findClauses(words: readonly Token[], entities: readonly Entity[]): Clause[] {
  const found: Clause[] = [];
  let thing: Entity | undefined;
  /** Whom a pronoun stands for: who the line named before it, or nobody it says. */
  const meant = (spot: number): Entity => {
    const pronoun = words[spot]!.word as Pronoun;
    const known = entities.findLast((one) => one.to <= spot && one.pronoun === pronoun && LIVING.has(one.kind));
    if (known) return known;
    if (pronoun === 'it' && thing) return thing;
    return {
      text: pronoun,
      head: pronoun,
      kind: pronoun === 'it' ? 'thing' : 'person',
      pronoun,
      from: spot,
      to: spot + 1,
    };
  };
  for (const [from, to] of split(words)) {
    const inside = entities.filter((one) => one.from >= from && one.to <= to);
    // "my brother logged in and sold my stuff": whoever did the first thing did the next.
    const same = JOINS.test(words[from - 1]?.word ?? '') ? found.at(-1)?.subject : undefined;
    const clause = clauseOf(words, from, to, inside, meant, same);
    if (clause) found.push(clause);
    thing = inside.findLast(({ kind }) => /^(?:thing|food|gear|vehicle|event|place)$/.test(kind)) ?? thing;
  }
  // "my friend Jonas", "the new girl, Petra": who stands before a name carries it.
  for (const name of entities) {
    if (!name.named || !LIVING.has(name.kind)) continue;
    const role = entities.find(
      (one) =>
        !one.named &&
        LIVING.has(one.kind) &&
        (one.to === name.from || (one.to === name.from - 1 && words[one.to]?.word === ',')),
    );
    if (role && !found.some(({ verb, object }) => verb === 'call' && object === name))
      found.push({ subject: role, verb: 'call', object: name, rest: [], when: 'now', not: false });
  }
  return found;
}

function clauseOf(
  words: readonly Token[],
  from: number,
  to: number,
  inside: readonly Entity[],
  meant: (spot: number) => Entity,
  same: Clause['subject'],
): Clause | undefined {
  // "her name is Pepper", "darren his name is".
  const name = words.slice(from, to).findIndex(({ word }) => word === 'name');
  const given = name < 0 ? undefined : inside.find(({ named }) => named);
  if (given && words.slice(from, to).some(({ word }) => BEING.has(word))) {
    const owner = words[from + name - 1];
    const pronoun = WHOSE.get(owner?.word ?? '');
    const who = pronoun && {
      text: pronoun,
      head: pronoun,
      kind: given.kind,
      pronoun,
      from: from + name - 1,
      to: from + name,
    };
    const subject: Clause['subject'] = owner?.word === 'my' ? 'you' : owner?.word === 'your' ? 'me' : who;
    return {
      ...(subject ? { subject } : {}),
      verb: 'call',
      object: given,
      rest: inside.filter((one) => one !== given),
      when: 'now',
      not: false,
    };
  }
  let spot = from;
  // "wait i nodded off": said to hold somebody, not to say that anybody waits.
  const held = (i: number) => /^(?:wait|hang|guess)$/.test(words[i]!.word) && words.slice(i + 1, to).some(isVerb);
  while (spot < to && (!isVerb(words[spot]) || held(spot))) spot++;
  if (spot === to) return undefined;
  const first = spot;
  let subject: Clause['subject'];
  for (let back = first - 1; back >= from && !subject; back--) {
    const { word } = words[back]!;
    subject = WHO.get(word) ?? (PRONOUN.test(word) ? meant(back) : inside.find((one) => one.to === back + 1));
  }
  // "are you in": whoever a question asks after stands behind its first verb.
  const turned = !subject && words[first]!.tag === 'helper' ? words[first + 1] : undefined;
  if (turned)
    subject =
      WHO.get(turned.word) ??
      (PRONOUN.test(turned.word)
        ? meant(first + 1)
        : inside.find((one) => one.from - 1 <= first + 1 && one.to > first + 1));
  // "missed my bus": whoever leaves themselves out speaks of themselves.
  if (!subject && /^(?:adverb)?$/.test(words.slice(from, first).map(({ tag }) => tag)[0] ?? ''))
    subject = same ?? (first === from && isPast(words[first]!) ? 'you' : undefined);
  let verb = first;
  let not = false;
  let ahead = false;
  for (let next = first; next < to; next++) {
    const token = words[next]!;
    if (token.tag === 'not') not = true;
    else if (token.tag === 'verb' || token.tag === 'helper') {
      if (/^(?:will|shall)$/.test(token.word) || (token.word === 'going' && words[next + 1]?.word === 'to'))
        ahead = true;
      verb = next;
      if (token.tag === 'verb' && !(token.word === 'going' && words[next + 1]?.word === 'to')) break;
    } else if (!/^(?:adverb|pronoun)$/.test(token.tag) && token.word !== 'to') break;
  }
  const main = words[verb]!;
  const helps = BEING.has(main.word) || DOING.has(main.word) || HAVE.has(main.word) || MODAL.has(main.word);
  const lemma = BEING.has(main.word) ? 'be' : main.lemma;
  const after = inside.filter((one) => one.from > verb && one !== subject);
  const object = lemma === 'be' ? undefined : after.find(({ kind }) => !/^(?:day|time|date|span)$/.test(kind));
  const being = lemma === 'be' ? saidToBe(words, verb, to, inside, subject) : undefined;
  const called =
    words.slice(first, to).some(({ word }) => word === 'called' || word === 'named') &&
    inside.find(({ named }) => named);
  // "she is called" is so now, though "called" is a past form.
  const seen =
    !/^(?:am|is|are)$/.test(words[first]!.word) &&
    (words.slice(first, verb + 1).some(isPast) || (helps && PAST.test(main.word)));
  const dayAhead = inside.some(({ kind, head }) => kind === 'day' && head === 'tomorrow');
  return {
    ...(subject ? { subject } : {}),
    verb: called ? 'call' : lemma,
    ...(called ? { object: called } : object ? { object } : {}),
    ...(being && !called ? { is: being } : {}),
    rest: inside.filter((one) => one !== subject && one !== object && one !== called),
    when: ahead || (dayAhead && !seen) ? 'ahead' : seen ? 'past' : 'now',
    not,
  };
}

/** What somebody is said to be: "very old" is "old", "a good cook" is "good cook". */
function saidToBe(
  words: readonly Token[],
  verb: number,
  to: number,
  inside: readonly Entity[],
  subject: Clause['subject'],
): string | undefined {
  // "a bit strange" and "kind of cool" are strange and cool.
  const leadsIn = (spot: number) =>
    /^(?:bit|lot|little|kind|sort)$/.test(words[spot]!.word) &&
    (words[spot + 1]?.tag === 'adjective' || /^(?:of|too)$/.test(words[spot + 1]?.word ?? ''));
  let said = typeof subject === 'object' ? Math.max(verb + 1, subject.to) : verb + 1;
  while (said < to && (!/^(?:adjective|noun|name|number|verb)$/.test(words[said]!.tag) || leadsIn(said))) said++;
  if (said >= to) return undefined;
  const entity = inside.find((one) => one.from <= said && one.to > said);
  if (entity) return entity.text;
  let last = said;
  while (last + 1 < to && words[last]!.tag === 'adjective' && /^(?:adjective|noun)$/.test(words[last + 1]!.tag)) last++;
  return words
    .slice(said, last + 1)
    .map(({ word }) => word)
    .join(' ');
}
