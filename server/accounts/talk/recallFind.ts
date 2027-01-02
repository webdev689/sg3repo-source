// What was said in this talk, kept so that it can be asked for: every sentence, every day, number and name in it with
// the words that stand near, and which of them was put right later. It finds the piece of the talk a question is
// about, and turns the player's words round so that the commander can say them back.
import { kindOf, set } from './hearLexicon.ts';
import type { Entity, HeardTurn, Kind, Word } from './types.ts';

/** One sentence of the talk. */
export interface Piece {
  readonly by: 'you' | 'me';
  /** Which turn of the talk it is from, and its place in that turn. */
  readonly turn: number;
  readonly nth: number;
  readonly words: readonly Word[];
  readonly entities: readonly Entity[];
  /** Where it begins in the turn's words. */
  readonly from: number;
  readonly asks: boolean;
}

/** What kind of thing a question can want that stands in the talk as an entity. */
export type Sort =
  'day' | 'time' | 'span' | 'money' | 'age' | 'size' | 'number' | 'name' | 'place' | 'animal' | 'other';

/** Something said that a question may want, and where it was said. */
export interface Fact {
  sort: Sort;
  readonly entity: Entity;
  readonly piece: Piece;
  /** What it put right, whose surroundings are then its own too, and what has since put it right. */
  older?: Fact;
  now?: Fact;
  /** Something later took its place, or it was named only to be denied. */
  out?: boolean;
  /** The hour it was while they talked, and not an hour at which something is. */
  clock?: boolean;
}

export interface Memory {
  readonly pieces: readonly Piece[];
  readonly facts: readonly Fact[];
}

const SORTS: Partial<Record<Kind, Sort>> = {
  day: 'day',
  date: 'day',
  time: 'time',
  span: 'span',
  money: 'money',
  distance: 'size',
  place: 'place',
  planet: 'place',
  animal: 'animal',
};
/** How many turns back a correction may reach. */
const REACH = 12;

const sortOf = ({ kind, named, unit }: Entity): Sort =>
  named && !/^(?:planet|faction|day|date)$/.test(kind)
    ? kind === 'place'
      ? 'place'
      : 'name'
    : kind === 'number'
      ? unit === 'year'
        ? 'age'
        : 'number'
      : (SORTS[kind] ?? 'other');

const ENDS = /^[.?!;:…\n]+$/;

/** The sentences of one turn. */
export function piecesOf({ by, heard }: Pick<HeardTurn, 'by' | 'heard'>, turn: number): Piece[] {
  const found: Piece[] = [];
  let from = 0;
  for (let spot = 0; spot <= heard.words.length; spot++) {
    const end = heard.words[spot];
    if (end && !(end.tag === 'mark' && ENDS.test(end.word))) continue;
    const words = heard.words.slice(from, spot);
    if (words.some(({ tag }) => tag !== 'mark')) {
      const entities = heard.entities.filter((one) => one.from >= from && one.to <= spot);
      const one = !found.length && !heard.words.slice(spot + 1).some(({ tag }) => tag !== 'mark' && tag !== 'shout');
      const asks = end?.word.includes('?') || (heard.questions.length > 0 && (one || opensQuestion(words)));
      found.push({ by: by === 'me' ? 'me' : 'you', turn, nth: found.length, words, entities, from, asks });
    }
    from = spot + 1;
  }
  return found;
}

const ASKS =
  /^(?:(?:so|and|ok|but|wait|hey|lol|well|right|now|oh|by the way) )*(?:what|who|when|where|why|which|how|do|does|did|is|are|can|could|would|will|have|should)\b/;
const opensQuestion = (words: readonly Word[]) => ASKS.test(plain(words));

export const plain = (words: readonly Word[]) => words.map(({ word }) => word).join(' ');

/** The value of a fact, to tell whether two are the same. */
const valueOf = ({ entity }: Fact) => `${entity.value ?? ''} ${entity.head}`;
const sameValue = (one: Fact, other: Fact) =>
  one.entity.value !== undefined && one.sort !== 'day'
    ? one.entity.value === other.entity.value
    : valueOf(one) === valueOf(other);

/** Everything said so far, with what was put right put right. */
export function remember(past: readonly Pick<HeardTurn, 'by' | 'heard'>[]): Memory {
  const pieces: Piece[] = [];
  const facts: Fact[] = [];
  for (const [turn, said] of past.entries()) {
    if (said.by === 'other') continue;
    const own = piecesOf(said, turn);
    const fresh = own.flatMap((piece) => piece.entities.map((entity) => factOf(entity, piece)));
    const asked = pieces.at(-1);
    const answers = asked?.by === 'me' && asked.asks && own.length === 1;
    const rights = said.by === 'you' && (said.heard.corrects || own.some(amends));
    const bareNews = said.by === 'you' && !answers && fresh.some(isBare);
    const turning = said.by === 'you' && /\b(?:no|sorry|wait|actually|mean|meant)\b/.test(said.heard.clean);
    if (rights || bareNews || turning) {
      const before = facts.filter(({ piece }) => piece.by === 'you' && turn - piece.turn <= REACH);
      for (const [nth, fact] of fresh.entries()) {
        // "the gig is friday. no sorry, saturday": what it puts right may stand earlier in the same line.
        const since = fresh.slice(0, nth).filter((old) => turnsBack(said.heard.words, old.entity.to, fact.entity));
        if (!fact.out && (rights || isBare(fact))) putRight(fact, [...before, ...since], said.heard.words);
        else if (!fact.out && since.length) putRight(fact, since, said.heard.words);
      }
    }
    for (const fact of fresh) outOfDate(fact, fresh);
    for (const fact of fresh) fact.clock = !fact.older && fact.sort === 'time' && tellsHour(fact);
    pieces.push(...own);
    facts.push(...fresh);
  }
  return { pieces, facts };
}

const turnsBack = (words: readonly Word[], from: number, { from: to, to: end }: Entity) =>
  /\b(?:no|sorry|wait|actually|mean|meant|scrap|instead)\b/.test(plain(words.slice(from, to))) ||
  /^(?:actually|instead|rather|sorry)\b/.test(plain(words.slice(end, end + 1)));
/** "its 9 now", "turns out it is the 4th": a correction with none of the usual words. */
const amends = ({ words }: Piece) =>
  /\b(?:moved (?:it|them|me)|it is now|turns out|got (?:moved|changed|pushed)|instead|(?:they|he|she) changed)\b/.test(
    plain(words),
  );
/** "4 now", "friday": a figure with nothing said of it, which can only be a new word on the last one. */
const isBare = ({ entity, piece, sort }: Fact) => {
  if (sort === 'other' || sort === 'name' || sort === 'place') return false;
  const { words } = piece;
  const [index, to] = [entity.from - piece.from, entity.to - piece.from];
  const start = words.slice(0, index).findLastIndex(({ tag }) => tag === 'mark') + 1;
  const stop = words.findIndex(({ tag }, spot) => spot >= to && tag === 'mark');
  if (/^(?:time|number)$/.test(sort) && tellsHour({ entity, piece, sort })) return false;
  const beside = [...words.slice(start, index), ...words.slice(to, stop < 0 ? words.length : stop)];
  return beside.every(({ word }) =>
    /^(?:now|actually|sorry|no|oh|wait|make|it|is|its|at|on|the|so|already|i|think)$/.test(word),
  );
};
const tellsHour = ({ entity, piece }: Fact) =>
  /^(?:(?:here|so|ok|well|and|but|sorry) )*(?:its|(?:it )?is) (?:already |like |nearly |almost |about |only |just )*$/.test(
    plain(piece.words.slice(0, entity.from - piece.from)).concat(' '),
  );

function factOf(entity: Entity, piece: Piece): Fact {
  const index = entity.from - piece.from;
  const before = plain(piece.words.slice(Math.max(0, index - 3), index));
  // "thursday not friday", "it was friday": the one that is no longer so.
  return {
    sort: sortOf(entity),
    entity,
    piece,
    ...(/\bnot (?:the |a |my |on |at )*$/.test(`${before} `) && { out: true }),
  };
}

/** What a bare number may be a new figure for. */
const COUNTED = new Set<Sort>(['age', 'time', 'money', 'span', 'number']);

/** "moved from 2 to 4": the first of the two is over. */
function outOfDate(fact: Fact, fresh: readonly Fact[]): void {
  const { entity, piece } = fact;
  const before = plain(piece.words.slice(0, entity.from - piece.from));
  if (!/\b(?:moved|moving|changed|went|pushed|up|down|gone|cut) from$/.test(before)) return;
  const next = fresh.find((one) => one.piece === piece && one.sort === fact.sort && one.entity.from > entity.from);
  if (next) [fact.out, fact.now, next.older] = [true, next, fact];
}

/** Finds what a new word on something takes the place of: the nearest of its sort, or the one it says it is about. */
function putRight(fact: Fact, before: readonly Fact[], words: readonly Word[]): void {
  const about = new Set(words.filter(isContent).map(({ lemma }) => lemma));
  const { unit, pronoun } = fact.entity;
  const same = before.filter(
    (old) =>
      !old.out &&
      (old.sort === fact.sort || (fact.sort === 'number' && !unit && COUNTED.has(old.sort))) &&
      (fact.sort !== 'other' || old.entity.kind === fact.entity.kind) &&
      (!unit || !old.entity.unit || old.entity.unit === unit) &&
      (fact.sort !== 'name' || !pronoun || !old.entity.pronoun || old.entity.pronoun === pronoun),
  );
  const near = (old: Fact) =>
    Number(old.sort === fact.sort) / 2 + old.piece.words.filter(({ lemma }) => about.has(lemma)).length;
  const most = Math.max(0, ...same.map(near));
  const old = same.findLast((one) => near(one) === most);
  if (!old || sameValue(old, fact)) return;
  // A thing named in passing takes the place of nothing: only one that is all the line has left to say does.
  if (fact.sort === 'other' && !/\b(?:scrap|scratch|forget|instead|make it|actually|it is|it was)\b/.test(plain(words)))
    return;
  fact.sort = old.sort;
  // A new name nobody was waiting for is somebody else, unless the line says who it was.
  if (fact.sort === 'name' && !/\b(?:it|name|called) (?:is|was)\b|\bnot\b/.test(plain(words))) return;
  fact.older = old;
  // "scrap that, pizza" does away with the curry and with all that was said of it.
  for (const gone of fact.sort === 'other' ? same.filter(({ piece }) => old.piece.turn - piece.turn <= 4) : [old]) {
    gone.out = true;
    gone.now = fact;
  }
}

/** Words that stand in a question and say nothing of what it is about. */
const EMPTY = set(
  'say tell ask mention remember remind know think mean lol thing stuff guess catch hear listen forget want ' +
    'again just ok right sure be do have get go will would can could should may might it that this there then ' +
    'please one day date month week time hour now actually really ever yet quick quiz test wait let ' +
    'what who when where which how why much ' +
    'many long old kind sort type call name back write check talk question answer set ready tho though need',
);
const CONTENT = /^(?:noun|name|verb|adjective|number)$/;
const isContent = ({ tag, lemma }: Word) =>
  (CONTENT.test(tag) || lemma === 'home') && !EMPTY.has(lemma) && lemma.length > 1;
/** What a question is about, in plain forms. `all` keeps the words that are empty elsewhere: "what did i want". */
export const contentOf = (words: readonly Word[]): string[] => [
  ...new Set(words.filter(isContent).map(({ lemma }) => lemma)),
];

/** A form no word list knew, such as "sprained", without its ending, and every other word cut alike. */
const bare = (word: string) => word.replace(/(?<=\w{3})(?:ed|ing|es|e|s)$/, '');

/** Words that stand for the same thing when people ask about what they said. */
const KIN = [
  'hurt sprain break twist pull bruise cut burn injure crack fracture',
  'cost pay price charge spend worth bill rent buck quid expensive dear cheap sell',
  'lose cost go steal drop miss take gone',
  'buy get order grab pick need pay',
  'start begin open kick shift',
  'flight fly plane airport',
  'exam test final paper',
  'up wake alarm awake rise',
  'place house flat apartment home room',
  'move moving relocate',
  'vet appointment doctor dentist',
  'make cook bake dinner do',
  'job work office',
  'kid child son daughter baby twin boy girl',
  'gig show concert play',
  'give gift get have hand',
  'live house us home',
  'drive drove trip road journey',
  'pick choose go final decide take',
  'color paint',
  'visit see stay come',
  'eat food dinner lunch',
  'instrument play',
  'dog puppy pet',
  'cat kitten pet',
  'boss manager supervisor',
  'throw chuck toss',
  'people person us guest',
  'car drive',
  'sick ill',
  'movie film',
  'holiday trip vacation away',
  'wedding marry married',
  'die dead lose',
  'brother sister sibling',
  'mom mum mother',
  'dad father',
  'gran grandma nan grandmother',
  'grandad grandpa grandfather',
  'finish end stop close over',
  'last borrow took take',
].map((line) => new Set(line.split(' ').map(bare)));

/** How near two words are: the same, of one meaning, or nothing to each other. */
export function kin(a: string, b: string): number {
  const [one, other] = [bare(a), bare(b)];
  if (one === other) return 1;
  if (KIN.some((group) => group.has(one) && group.has(other))) return 0.75;
  return one.length > 4 && other.length > 4 && one.slice(0, 5) === other.slice(0, 5) ? 0.7 : 0;
}

/** How well the surroundings of one place in the talk answer to what a question is about, 0 to 1. */
export function fits(about: readonly string[], piece: Piece, spot: number, memory: Memory): number {
  if (!about.length) return 0;
  const near = memory.pieces.filter(
    (other) =>
      other !== piece &&
      Math.abs(other.turn - piece.turn) <= 4 &&
      (other.by === 'you' ? !other.asks : other.turn < piece.turn),
  );
  // Whom or what it is about tells more than what is done: "how much do i owe my dad".
  const weights = about.map((word) => (kindOf(word) ? 1.6 : 1));
  const sum = about.reduce(
    (all, word, nth) => all + weights[nth]! * Math.max(inPiece(word, piece, spot), around(word, piece, near)),
    0,
  );
  return sum / weights.reduce((all, weight) => all + weight, 0);
}

/** The nearer in one sentence, the surer. An "and" or a comma between two words sets them further apart. */
function inPiece(word: string, { words }: Piece, spot: number): number {
  let best = 0;
  for (const [index, { lemma, word: own }] of words.entries()) {
    const alike = Math.max(kin(word, lemma), kin(word, own));
    if (!alike) continue;
    const between = words.slice(Math.min(index, spot) + 1, Math.max(index, spot));
    const apart = between.filter(({ word: one, tag }) => tag === 'mark' || /^(?:and|but|or)$/.test(one)).length;
    best = Math.max(best, alike * Math.max(0.5, 1 - 0.03 * Math.abs(index - spot) - 0.25 * apart));
  }
  return best;
}

function around(word: string, piece: Piece, near: readonly Piece[]): number {
  let best = 0;
  for (const other of near) {
    const alike = Math.max(0, ...other.words.map(({ lemma }) => kin(word, lemma)));
    if (!alike) continue;
    const gap = Math.abs(other.turn - piece.turn);
    // What the commander asked just before is what the player's line answers.
    best = Math.max(
      best,
      alike * (gap === 0 ? 0.65 : other.by === 'me' ? (gap === 1 ? 0.7 : 0) : gap <= 2 ? 0.45 : 0.25),
    );
  }
  return best;
}

/** How well a fact answers, by its own surroundings and by those of what it put right. */
export function fitsFact(about: readonly string[], fact: Fact, memory: Memory): number {
  const own = fits(about, fact.piece, fact.entity.from - fact.piece.from, memory);
  return fact.older ? Math.max(own, fitsFact(about, fact.older, memory)) : own;
}

/** The turns a fact was said in, its own and those of what it put right. */
export const turnsOf = (fact: Fact): number[] => [fact.piece.turn, ...(fact.older ? turnsOf(fact.older) : [])];

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
export const sentence = (text: string) => capital(text.trim());
const TURNED: Readonly<Record<string, string>> = {
  i: 'you',
  me: 'you',
  my: 'your',
  mine: 'yours',
  myself: 'yourself',
  your: 'my',
  yours: 'mine',
  yourself: 'myself',
};
const DOES = /^(?:verb|helper)$/;

/** The player's words as the commander says them: "i put him with you" is "you put him with me". */
export function turned(words: readonly Word[], entities: readonly Entity[] = [], from = 0): string {
  const names = new Map<number, string>();
  for (const entity of entities) {
    const day = entity.kind === 'day' && /day$/.test(entity.head) && !/^(?:to|yester|birth)/.test(entity.head);
    if (!entity.named && !day) continue;
    const said = entity.text.split(' ');
    said.forEach((word, index) => names.set(entity.from - from + index, day ? capital(word) : word));
  }
  const said: string[] = [];
  for (const [index, { word, tag, raw }] of words.entries()) {
    if (!word || tag === 'shout') continue;
    if (index + from > 0 && /^\p{Lu}\p{Ll}+$/u.test(raw) && raw.toLowerCase() === word) names.set(index, raw);
    if (tag === 'mark') {
      if (word === ',' && said.length) said[said.length - 1] += ',';
      continue;
    }
    said.push(names.get(index) ?? turnedWord(word, words, index));
  }
  return said.join(' ').replace(/,+/g, ',').replace(/,$/, '').replace(/ ,/g, ',');
}

function turnedWord(word: string, words: readonly Word[], index: number): string {
  const [before, next] = [words[index - 1]?.word ?? '', words[index + 1]];
  if (word === 'you')
    return DOES.test(next?.tag ?? '') || (next?.tag === 'adverb' && DOES.test(words[index + 2]?.tag ?? ''))
      ? 'I'
      : 'me';
  if (before === 'i' || (words[index - 2]?.word === 'i' && words[index - 1]?.tag === 'adverb')) {
    if (word === 'am') return 'are';
    if (word === 'was') return 'were';
  }
  if (before === 'you' && word === 'are') return 'am';
  if (before === 'you' && word === 'were') return 'was';
  return TURNED[word] ?? word;
}

const LEAD =
  /^(?:so|ok|and|but|well|anyway|oh|hey|lol|yeah|no|wait|right|now|honestly|also|like|then|actually|hm+|ugh|sorry|because|haha|speaking|mind)$/;
const LEADS = [
  'by the way',
  'to be honest',
  'not going to lie',
  'i think',
  'i guess',
  'i mean',
  'memory test',
  'you know',
];
const TAIL = /^(?:lol|though|haha|honestly|anyway|lmao|too|please|again|yet|bro|man|dude|mate|actually|now|either)$/;

/** A sentence without what people say before and after it, and where the rest begins. */
export function trimmed(words: readonly Word[]): { readonly words: readonly Word[]; readonly from: number } {
  let [from, to] = [0, words.length];
  for (let more = true; more && from < to - 1;) {
    const line = plain(words.slice(from));
    const lead = LEADS.find((one) => line.startsWith(`${one} `));
    more =
      Boolean(lead) ||
      (LEAD.test(words[from]!.word) && words[from + 1]!.word !== 'far') ||
      /^(?:mark|shout)$/.test(words[from]!.tag);
    if (more) from += lead ? lead.split(' ').length : 1;
  }
  for (let more = true; more && to > from + 1;) {
    const ends = plain(words.slice(from, to));
    const way = /\bby the way$/.test(ends);
    more = way || TAIL.test(words[to - 1]!.word) || /^(?:mark|shout)$/.test(words[to - 1]!.tag);
    if (more) to -= way ? 3 : 1;
  }
  return { words: words.slice(from, to), from };
}

/** A whole sentence said back, or part of one. */
export function saidBack(piece: Piece, from = 0, to = piece.words.length): string {
  const part = piece.words.slice(from, to);
  const core = trimmed(part);
  return turned(core.words, piece.entities, piece.from + from + core.from);
}

const STOPS = /^(?:but|because|so|before|after|when|while|if|until|since|though|that|who|which|than|cause|as|then)$/;
const PLACING = set('at to on for from with in into onto by about over off through against behind under near');

/** What comes after a verb: "the mirror" after "forget". It ends where the next thing said begins. */
export function phraseAfter(piece: Piece, verb: number, placing = false): string | undefined {
  const { words } = piece;
  const isAt = (one: Entity, index: number) => one.from - piece.from >= index && one.from - piece.from <= index + 1;
  let from = verb + 1;
  while (/^(?:out|up|back|down|away|off|just|also|actually|only|still|to|that)$/.test(words[from]?.word ?? '')) from++;
  if (/^(?:me|us|you|him|her|them|it)$/.test(words[from]?.word ?? '') && CAN_NAME.test(words[from + 1]?.tag ?? ''))
    from++;
  if (isPerson(words[from + 1]?.word ?? '') && /^(?:article|number)$/.test(words[from + 2]?.tag ?? '')) from += 2;
  if (/^(?:for|of|on|about|with)$/.test(words[from]?.word ?? '') && !placing) from++;
  let to = from;
  let thing = false;
  for (; to < words.length; to++) {
    const { word, tag } = words[to]!;
    const next = words[to + 1];
    if (STOPS.test(word) || tag === 'shout' || tag === 'question') break;
    if (tag === 'mark' && !(word === ',' && inList(words, to))) break;
    if (word === 'and' && !(CAN_NAME.test(next?.tag ?? '') && !verbSoon(words, to + 1))) break;
    // "my brother a book and my sister a scarf": somebody else, and what is theirs.
    if (word === 'and' && isPerson(words[to + 2]?.word ?? '') && !isPerson(words[to - 1]?.word ?? '')) break;
    if (thing && !placing && PLACING.has(word)) break;
    if (
      thing &&
      placing &&
      PLACING.has(word) &&
      piece.entities.some((one) => TIMED.test(one.kind) && isAt(one, to + 1))
    )
      break;
    const whom = placing && PLACING.has(words[to - 1]?.word ?? '');
    if (thing && !whom && /^(?:helper|pronoun)$/.test(tag) && !/^(?:my|your|his|her|their|our)$/.test(word)) break;
    thing ||= /^(?:noun|name|number|adjective|verb)$/.test(tag) || /^(?:back|front|home)$/.test(word);
  }
  while (
    to > from + 1 &&
    /^(?:adverb|mark|joiner|preposition)$/.test(words[to - 1]!.tag) &&
    words[to - 1]!.word !== 'back'
  )
    to--;
  return thing && to > from ? saidBack(piece, from, to) || undefined : undefined;
}
const TIMED = /^(?:day|date|time|span)$/;
const CAN_NAME = /^(?:article|noun|name|adjective|number|pronoun)$/;
/** "my boss said" goes on to say something, and "my bus pass" does not. */
const verbSoon = (words: readonly Word[], from: number) =>
  words
    .slice(from, from + 4)
    .some(({ tag, word, lemma }, index) => index > 0 && (tag === 'helper' || (tag === 'verb' && word !== lemma)));
/** A comma between the items of a list, and not before the rest of a sentence. */
const inList = (words: readonly Word[], comma: number) => {
  const next = words.slice(comma + 1, comma + 7);
  return next.some(({ word }) => word === 'and') && CAN_NAME.test(next[0]?.tag ?? '') && !verbSoon(words, comma + 1);
};

/** The few words that are all a sentence, or the end of one, has to say: "pizza" in "scrap that, pizza". */
export function bareIn(piece: Piece): string | undefined {
  const { words } = piece;
  const from = words.findLastIndex(({ word }) => /^(?:,|no|actually|wait|sorry)$/.test(word)) + 1;
  const own = words.slice(from).filter(({ tag }) => tag !== 'shout');
  const bare =
    own.length > 0 && own.length <= 4 && !own.some(({ tag }) => /^(?:verb|helper|question|joiner|adverb)$/.test(tag));
  const names = own.some(({ tag }) => /^(?:noun|name|adjective|number)$/.test(tag));
  return (bare && names) || (own.length === 1 && own[0]!.tag === 'verb') ? saidBack(piece, from) : undefined;
}

/** The items somebody listed: "sort the wifi, tell the bank and get rid of the old sofa". */
export function listIn(piece: Piece): string[] {
  const { words } = piece;
  const lead = /^(?:have|need|got|want|gotta|must)$/;
  let from = words.findIndex(
    ({ word, lemma }, index) => (lead.test(word) || lead.test(lemma)) && words[index + 1]?.word === 'to' && index < 8,
  );
  from = from < 0 ? trimmed(words).from : from + 2;
  const items: string[] = [];
  let start = from;
  for (let index = from; index <= words.length; index++) {
    const word = words[index]?.word;
    const splits = index === words.length || word === ',' || /^(?:and|then|plus|or)$/.test(word ?? '');
    if (!splits) continue;
    const item = index > start ? saidBack(piece, start, index) : '';
    if (item) items.push(item);
    start = index + 1;
  }
  return items;
}

export const listed = (items: readonly string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** What a word of a question is the general name for. */
export const SETS: Readonly<Record<string, ReadonlySet<string>>> = {
  color: set(
    'red blue green yellow orange purple pink black white gray brown gold silver beige navy teal cream violet ' +
      'turquoise maroon ginger blonde',
  ),
  language: set(
    'english spanish french german italian portuguese dutch polish russian arabic hindi chinese mandarin japanese ' +
      'korean welsh irish swedish danish norwegian finnish greek turkish latin hebrew czech hungarian romanian',
  ),
  instrument: set(
    'guitar bass piano drum violin cello flute trumpet sax saxophone clarinet harp ukulele keyboard banjo trombone ' +
      'viola organ accordion tuba oboe recorder fiddle',
  ),
  job: set(
    'nurse teacher driver chef cook baker builder plumber electrician mechanic lawyer doctor vet dentist manager ' +
      'cashier waiter waitress barista farmer painter carpenter welder cleaner engineer accountant librarian pilot ' +
      'firefighter postman hairdresser barber receptionist programmer designer musician writer student soldier ' +
      'paramedic roofer gardener security warehouse bartender journalist scientist',
  ),
  season: set('spring summer autumn winter fall'),
};
/** Questions that name the kind of a thing: "what pet", "which planet". */
export const KINDS: Readonly<Record<string, Kind>> = {
  pet: 'animal',
  animal: 'animal',
  planet: 'planet',
  faction: 'faction',
  side: 'faction',
  foundry: 'faction',
  union: 'union',
  food: 'food',
  dish: 'food',
  drink: 'food',
  gun: 'gear',
  weapon: 'gear',
  vehicle: 'vehicle',
  enemy: 'enemy',
  mission: 'mission',
  breed: 'animal',
  city: 'place',
  town: 'place',
  country: 'place',
};
export const isPerson = (word: string) => kindOf(word) === 'person';
