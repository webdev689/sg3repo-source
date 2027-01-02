// Takes a line apart into words and puts its slang, its missing apostrophes and its sure typos right, in the same
// order. A name or a word of the game is never changed, and a word nobody knows is left alone unless it can only be
// one common word.
import { any, isRare, isWordy, kindOf, look, nameOf, rankOf, set, singular, slang, typos } from './hearLexicon.ts';
import { isGameWord } from './hearGame.ts';
import type { Tag } from './types.ts';

/** A word on its way through the parts of hearing. Only what `Word` names leaves them. */
export interface Token {
  /** As written. The second word of "she's" has nothing written of its own. */
  raw: string;
  word: string;
  lemma: string;
  tag: Tag;
  /** What the lexicon says it can be. */
  can: string;
  /** Written with a capital, and the first word of a sentence. */
  readonly cap: boolean;
  first: boolean;
}

/** The pieces of a line: "@name", sums, numbers and times, words, faces, and each stop. */
const SPLIT = any(
  /@\w+|[$£€]\d[\d.,]*k?|\d+(?:[.:,/]\d+)*(?:[a-z]+)?|\p{L}[\p{L}\p{M}\d]*(?:['-][\p{L}\p{M}]+)*'?/giu,
  /<3|[:;]'?-?[()DPpO/|]|\p{Extended_Pictographic}|\.{2,}|…|[?!]+|[^\s\w]/u,
);

const PERSONS = set('he she it that what who where when how why there here');
const ANYBODY = set('everything everyone everybody nothing nobody something someone somebody anyone anything');
const OWNERS = set('my your his her our their');
const ALWAYS = set('always never just still already finally so too very really not been being gonna going called also');
/** Words after which a base verb comes. */
const MODALS = set('to will would can could should might must may do does did not gonna please lets let i you we they');
const VERB_AFTER_WERE = set(
  'not down up in out going gonna all so good done ready at on almost leaving still both stuck just getting',
);
const PLURAL_VERBS = set('are were have do dont arent werent havent will would can could should all both');

const isVerbFirst = (word: string) => look(word)?.can.startsWith('v') ?? false;
const isNumber = (word: string) => /^\d/.test(word);

interface Near {
  readonly before: string;
  readonly before2: string;
  readonly next: string;
  readonly next2: string;
  /** The words up to the next stop. */
  readonly rest: readonly string[];
}

/** Whether what follows "my cats" says something of one cat: "being weird", "called", "on the keyboard". */
function saysOf({ next, next2, rest }: Near): boolean {
  if (!next || PLURAL_VERBS.has(next)) return false;
  if (ALWAYS.has(next) || /^(?:a|an|the|my|your|only|getting|got|gone|about|like)$/.test(next)) return true;
  if (/..ing$/.test(next) && !/^(?:thing|string|spring|during|morning|evening|bring)$/.test(next) && !kindOf(next))
    return true;
  const can = look(next)?.can;
  const verbLater = rest.slice(1).some((word) => HELPERS.has(word) || (PAST.test(word) && look(word)?.can[0] === 'v'));
  if (PREPOSITIONS.has(next) || isNumber(next)) return !verbLater;
  if (can?.startsWith('a') || can?.startsWith('r')) return !verbLater && !look(next2)?.can.startsWith('n');
  return false;
}
const PAST = /(?:ed|ew|ame|ent|ook|aid|eft|ost)$/;
const HELPERS = set('is are was were has have had do does did can could will would shall should may might must am');
const PREPOSITIONS = set('in on at with under behind near by from over off up down out');
/** After one of these a thing has something done to it, and does nothing itself: "too many of my pills by accident". */
const BEFORE_A_THING = set(
  'of to with for from by in on at about like than after before all both into through without',
);
/** A verb in its plain form, as it stands after "will". */
const isBare = (word: string) => word === 'be' || (isVerbFirst(word) && look(word)?.lemma === word);

/** What stands before "ill" where somebody is. */
const SICK = set(
  'is are was were am im hes shes be been feel feeling felt so very really get got getting too bit fell and',
);

/** The endings a player leaves the apostrophe out of, where only the words around them tell. */
const UNSURE: Readonly<Record<string, (near: Near) => string | undefined>> = {
  ill: ({ before, next }) => (!SICK.has(before) && next ? 'i will' : undefined),
  id: ({ before, next }) =>
    !OWNERS.has(before) && !/^(?:an|the|card|photo)$/.test(before) && next ? 'i would' : undefined,
  hed: () => 'he would',
  shed: ({ before, next }) =>
    !/^(?:a|an|the|my|your|his|her|our|garden|tool|in|old|new)$/.test(before) &&
    (/^(?:have|be|like|never|not|always|been|probably|just|love|hate)$/.test(next) || isVerbFirst(next))
      ? 'she would'
      : undefined,
  hell: ({ before, next }) =>
    !/^(?:the|what|a|like|as|in|of|to|living|go|bloody)$/.test(before) && isBare(next) ? 'he will' : undefined,
  shell: ({ before, next }) =>
    !/^(?:the|a|its|his|her|hard|one)$/.test(before) && !kindOf(before) && isBare(next) ? 'she will' : undefined,
  wed: ({ before, next }) =>
    /^(?:be|have|all|like|both|never|better|just|need|love|get|go|been)$/.test(next) || isVerbFirst(next)
      ? 'we would'
      : /^(?:on|this|next|last|by|until|til|every|for)$/.test(before) || /^(?:at|night|morning)$/.test(next)
        ? 'wednesday'
        : undefined,
  were: ({ before, next }) =>
    !/^(?:you|they|we|there|these|those|who|what|where|how|when|if|as|like)$/.test(before) &&
    !(before.endsWith('s') && look(before)?.can.includes('n')) &&
    (VERB_AFTER_WERE.has(next) || next.endsWith('ing'))
      ? 'we are'
      : undefined,
  cause: ({ before, next }) =>
    !/^(?:a|the|to|no|good|will|can|root|main|lost)$/.test(before) && next ? 'because' : undefined,
  its: ({ next, next2, rest }) => {
    if (!next) return undefined;
    const can = look(next)?.can ?? '';
    if (
      isNumber(next) ||
      CLOSED.has(next) ||
      slang.has(next) ||
      typos.has(next) ||
      look(next)?.lemma === 'be' ||
      ALWAYS.has(next)
    )
      return 'it is';
    if (/^(?:own|first|last|best|worst|only)$/.test(next) && look(next2)?.can.startsWith('n')) return undefined;
    if (can.startsWith('n') && !DAYS.test(next) && nameOf(next) === undefined)
      return rest.length <= 2 && rest.length > 0 && /^(?:time|fun|crap|rubbish|garbage|nothing)$/.test(next)
        ? 'it is'
        : undefined;
    if (can.startsWith('a') && look(next2)?.can.startsWith('n') && rest.length === 2) return undefined;
    return 'it is';
  },
  sat: ({ before, next }) => dayAt('saturday', before, next),
  sun: ({ before, next }) => (before === 'the' ? undefined : dayAt('sunday', before, next)),
  mon: ({ before, next }) => dayAt('monday', before, next),
  fri: ({ before, next }) => dayAt('friday', before, next) ?? (before === '' || next === '' ? 'friday' : undefined),
  of: ({ before, before2 }) =>
    /^(?:should|could|would|might|must|shouldnt|couldnt|wouldnt|shd|shouldn't|couldn't|wouldn't)$/.test(before) ||
    (/^(?:should|could|would|shd)$/.test(before2) && /^(?:we|i|you|he|she|they|not|really|never)$/.test(before))
      ? 'have'
      : undefined,
  loose: ({ before, next }) => (MODALS.has(before) && next ? 'lose' : undefined),
  lets: () => 'let us',
  youd: (near) => `you ${hasHad(near)}`,
  theyd: (near) => `they ${hasHad(near)}`,
  itd: (near) => `it ${hasHad(near)}`,
  ur: ({ next, next2 }) => {
    const can = look(next)?.can ?? '';
    const says =
      /^(?:a|an|the|not|so|too|very|really|just|all|alright|right|welcome|my|going|gonna|in|on)$/.test(next) ||
      (/^[ar]|^v$/.test(can) && !look(next2)?.can.includes('n'));
    return says ? 'you are' : 'your';
  },
  b: ({ before }) =>
    /^(?:to|will|ill|gonna|would|can|cant|dont|must|should|might|lets)$/.test(before) ? 'be' : undefined,
  n: ({ next }) => (next ? 'and' : undefined),
  hw: ({ next }) => (/^(?:do|does|did|is|are|can|to|much|many|long|u)$/.test(next) ? 'how' : undefined),
  '2': ({ before, next }) =>
    !isNumber(next) && !/^(?:at|for|the|only)$/.test(before) && isVerbFirst(next) && before ? 'to' : undefined,
  '4': ({ before, next }) =>
    /^(?:a|an|me|my|the|u|you|us|it|him|her|real|now|them|sure)$/.test(next) &&
    !/^(?:at|by|of|is|til|until|still)$/.test(before)
      ? 'for'
      : undefined,
};
const DAYS = /^(?:mon|tues|wednes|thurs|fri|satur|sun)day$|^(?:today|tomorrow|tonight|yesterday|tmrw)$/;
const dayAt = (day: string, before: string, next: string) =>
  /^(?:on|this|next|last|by|until|til|every)$/.test(before) || /^(?:night|morning|afternoon|evening)$/.test(next)
    ? day
    : undefined;

/** What a written word stands for where that is another word, or more than one. */
function plainly(raw: string, near: Near): string | undefined {
  const word = raw;
  const bare = word.replaceAll("'", '');
  if (word.includes("'")) {
    if (word.endsWith("'s")) {
      const base = word.slice(0, -2);
      if (base === 'let') return 'let us';
      if (PERSONS.has(base)) return `${base} ${hasDone(near) ? 'has' : 'is'}`;
      if (saysOf(near) || (ANYBODY.has(base) && CLOSED.has(near.next))) return `${base} is`;
      return undefined;
    }
    const known = slang.get(bare);
    if (known) return known;
    const parts: readonly (readonly [RegExp, string])[] = [
      [/^(.+)'re$/, 'are'],
      [/^(.+)'ve$/, 'have'],
      [/^(.+)'ll$/, 'will'],
      [/^(.+)'d$/, hasHad(near)],
      [/^(.+)n't$/, 'not'],
      [/^(i)'m$/, 'am'],
    ];
    for (const [pattern, second] of parts) {
      const first = pattern.exec(word)?.[1];
      if (first) return `${first === 'ca' ? 'can' : first === 'wo' ? 'will' : first} ${second}`;
    }
    return undefined;
  }
  if (Object.hasOwn(UNSURE, word)) return UNSURE[word]!(near);
  const known = slang.get(word) ?? typos.get(word);
  if (known) return known;
  const who = /^(?:wh?at|wht|tht)s$/.test(word) ? (word.startsWith('w') ? 'what' : 'that') : word.slice(0, -1);
  if (word.endsWith('s') && PERSONS.has(who) && who !== 'it') return `${who} ${hasDone(near) ? 'has' : 'is'}`;
  if (word.endsWith('s') && ANYBODY.has(word.slice(0, -1)) && (saysOf(near) || CLOSED.has(near.next)))
    return `${word.slice(0, -1)} is`;
  // "my cats being weird", "the plays on thursday", "her names Pepper", "my sisters cat".
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3 && !CLOSED.has(word)) {
    const one = word.slice(0, -1);
    const owned = OWNERS.has(near.before) || (OWNERS.has(near.before2) && look(near.before)?.can[0] === 'a');
    const noun = look(one)?.can.includes('n') && look(one)?.lemma === one;
    // Things come in numbers, so "the legs first" is left alone; a cat or a sister is one.
    const alive = kindOf(one) === 'animal' || kindOf(one) === 'person';
    if (one === 'name' && near.next && owned && !PLURAL_VERBS.has(near.next) && near.next !== 'and') return 'name is';
    // What a verb stands before is done to: "bribe my friends with pizza" has many friends in it.
    const doer = OWNERS.has(near.before) || near.before === 'the' ? near.before2 : near.before;
    const opens = !doer || (!BEFORE_A_THING.has(doer) && (CLOSED.has(doer) || !look(doer)?.can.includes('v')));
    // Many do, and one is: "my eyes sting" is no eye.
    if (!alive && isBare(near.next)) return undefined;
    const loose = near.before === 'the' && !alive && !PREPOSITIONS.has(near.next) && near.next !== 'called';
    if (noun && !loose && (owned || near.before === 'the' || near.next === 'called') && opens && saysOf(near))
      return `${one} is`;
    const thing = look(near.next)?.can === 'n' && !PREPOSITIONS.has(near.next);
    const has = kindOf(near.next) || thing || (!near.next && near.before2 === 'at');
    const names = near.next === 'name' || kindOf(near.next) === 'event';
    if (alive && (((OWNERS.has(near.before) || (!near.before && names)) && has) || (names && near.before !== 'the')))
      return `${one}'s`;
    if (nameOf(one) && !look(word) && !isWordy(one) && saysOf(near)) return `${one} is`;
  }
  return undefined;
}

const hasHad = ({ next }: Near) => (/^(?:had|been|gone|better|done|already)$/.test(next) ? 'had' : 'would');

/** "She's been", "he's just come online": has, not is. */
const hasDone = ({ next, next2 }: Near) =>
  /^(?:been|got|had)$/.test(next) ||
  (/^(?:just|already|only|finally|never|always|not)$/.test(next) &&
    /^(?:been|got|had|come|gone|done|left|eaten)$/.test(next2));

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
/** The one common word a typo can have been, or nothing where there is any doubt. */
function mended(word: string): string | undefined {
  if (word.length < 4 || word.length > 14 || !/^[a-z]+$/.test(word) || isRare(word)) return undefined;
  const found = new Map<string, number>();
  const offer = (made: string, cost: number) => {
    const rank = rankOf(made);
    if (rank !== undefined && made.length > 2 && (found.get(made) ?? Infinity) > rank * cost)
      found.set(made, rank * cost);
  };
  for (let spot = 0; spot < word.length; spot++) {
    const [head, tail] = [word.slice(0, spot), word.slice(spot)];
    if (tail.length > 1) offer(head + tail[1] + tail[0] + tail.slice(2), 1);
    if (spot > 0) offer(head + tail.slice(1), tail[0] === word[spot - 1] ? 1 : 3);
    for (const letter of LETTERS) {
      if (spot > 0) offer(head + letter + tail, 2);
      if (spot > 0 && word.length > 5) offer(head + letter + tail.slice(1), 4);
    }
  }
  for (const letter of LETTERS) offer(word + letter, 2);
  const [best, second] = [...found].sort((a, b) => a[1] - b[1]);
  return best && (!second || second[1] > best[1] * 4 + 400) ? best[0] : undefined;
}

/** "yesss" and "sooo" as they are spelled. */
function unstretched(word: string): string {
  if (!/([a-z])\1\1/.test(word)) return word;
  const twice = word.replace(/([a-z])\1{2,}/g, '$1$1');
  const once = word.replace(/([a-z])\1{2,}/g, '$1');
  return look(twice) && !look(once) ? twice : once;
}

/** Whether a word stands where a name is given: "called Otis", "my friend Jonas". */
const introduced = (before: string, before2: string) =>
  /^(?:called|named|name|names|@)$/.test(before) || (before === 'is' && /^names?$/.test(before2));

export function tokens(text: string): Token[] {
  const written = (
    text
      .normalize('NFC')
      .replace(/[’‘`´]/g, "'")
      .match(SPLIT) ?? []
  ).slice(0, 160);
  const lower = written.map((raw) => unstretched(raw.toLowerCase().replace(/(?<=\p{L})'$/u, '')));
  const isWord = (spot: number) => /^[\p{L}\d@$£€]/u.test(written[spot] ?? '');
  const made: Token[] = [];
  let first = true;
  for (let spot = 0; spot < written.length; spot++) {
    const raw = written[spot]!;
    const word = lower[spot]!;
    if (!isWord(spot)) {
      made.push({ raw, word, lemma: word, tag: 'mark', can: '', cap: false, first: false });
      if (/^(?:[.?!]+|…|:)$/.test(raw)) first = true;
      continue;
    }
    const rest: string[] = [];
    for (let to = spot + 1; to < written.length && isWord(to) && !/^(?:and|but|so|because|cos)$/.test(lower[to]!); to++)
      rest.push(lower[to]!);
    const near: Near = {
      before: isWord(spot - 1) ? lower[spot - 1]! : '',
      before2: isWord(spot - 1) && isWord(spot - 2) ? lower[spot - 2]! : '',
      next: isWord(spot + 1) ? lower[spot + 1]! : '',
      next2: isWord(spot + 1) && isWord(spot + 2) ? lower[spot + 2]! : '',
      rest,
    };
    const cap = /^\p{Lu}/u.test(raw);
    const given = introduced(near.before, near.before2);
    const held = given || isGameWord(word) || (cap && !first && !/^I\b/.test(raw) && raw !== raw.toUpperCase());
    let now = held && !/'|^(?:im|ive|its|the|u|ur)$/i.test(word) ? undefined : plainly(word, near);
    if (!now && !held && !nameOf(word) && !isNumber(word) && !look(word) && !word.includes("'") && !CLOSED.has(word))
      now = mended(word);
    (now ?? word).split(' ').forEach((part, nth) =>
      made.push({
        raw: nth ? '' : raw,
        word: part,
        lemma: part.replace(/'s?$/, ''),
        tag: 'noun',
        can: '',
        cap: cap && !nth,
        first: first && !nth,
      }),
    );
    first = false;
  }
  for (const token of made) if (token.tag !== 'mark') token.lemma = singular(token.lemma);
  return made;
}

/** Words of the closed kinds, which no typo is ever put right to or from. */
export const CLOSED = set(
  'i me my mine myself you your yours yourself he him his himself she her hers herself it its itself we us ' +
    'our ours they them their theirs themselves themself who whom whose what which when where why how a an ' +
    'the this that these those am is are was were be been being have has had do does did will would can ' +
    'could shall should may might must and or but so if than as of in on at to for from by with about into ' +
    'onto over under up down out off not no yes someone somebody something anyone anybody anything everyone ' +
    'everybody everything nobody noone nothing whatever lol lmao lmfao rofl haha hahaha hehe omg wtf ugh hmm ' +
    'hm huh oh ah aw aww yo hey hi hello wow yay yikes oops whoops meh during without since because while ' +
    'until though although unless other others another else nah yeah yes yep ok damn bruh btw uh um er eh ' +
    'ooh oof phew shh psst argh gah bet',
);

/** The line as the reader takes it. */
export function spelled(words: readonly { readonly word: string; readonly tag: Tag }[]): string {
  let line = '';
  for (const { word, tag } of words) line += tag === 'mark' && /^[.,?!;:)…]+$/.test(word) ? word : ` ${word}`;
  return line.trim();
}
