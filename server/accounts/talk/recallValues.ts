// The days, hours, numbers, prices, ages and names of a talk: which of them a question is after, and how sure that is.
import { type Answerer, type Asked, clip, type Found } from './recallAsk.ts';
import {
  type Fact,
  fitsFact,
  isPerson,
  kin,
  listed,
  type Memory,
  type Piece,
  plain,
  type Sort,
  turnsOf,
} from './recallFind.ts';
import type { Entity, Word } from './types.ts';

interface Best {
  readonly fact: Fact;
  readonly score: number;
  /** How well the next best does, where it says something else. */
  readonly next: number;
  readonly alone: boolean;
}

/** The fact of some sort that stands nearest to what the question is about. */
export function best(sorts: readonly Sort[], asked: Asked, memory: Memory, only = (_fact: Fact) => true) {
  const all = memory.facts.filter(
    (fact) =>
      sorts.includes(fact.sort) && fact.piece.by === 'you' && (asked.first ? !fact.older : !fact.out) && only(fact),
  );
  const last = memory.pieces.at(-1)?.turn ?? 1;
  const she = /\b(?:she|her|hers)\b/.test(asked.line)
    ? 'she'
    : /\b(?:he|his|him)\b/.test(asked.line)
      ? 'he'
      : undefined;
  const doer = lastDoer(asked.words);
  const scored = all
    .map((fact) => {
      const own = asked.about.length ? fitsFact(asked.about, fact, memory) : 0.5;
      const sex = she ? sexOf(fact) : undefined;
      const right = !sex ? 0 : sex === she ? 0.15 : -0.3;
      const replaced = asked.first && fact.out ? 0.2 : 0;
      const does = !doer || sex ? 0 : doerOf(fact) === doer ? 0.05 : doerOf(fact) ? -0.25 : 0;
      return {
        fact,
        score: own + right + does + replaced - (fact.clock ? 0.4 : 0) + 0.05 * (fact.piece.turn / (last || 1)),
      };
    })
    .toSorted((a, b) => b.score - a.score);
  const [top] = scored;
  if (!top) return undefined;
  const same = ({ fact }: { fact: Fact }) =>
    fact.entity.head === top.fact.entity.head && fact.entity.value === top.fact.entity.value;
  const other = scored.find((one) => !same(one));
  return { ...top, next: other?.score ?? 0, alone: !other } satisfies Best;
}

/** Who does something in the words before a fact, or in a question: an "i" and a "we" are both the player. */
const lastDoer = (words: readonly Word[]) =>
  words.findLast(({ word }) => /^(?:i|we|he|she|they)$/.test(word))?.word.replace('we', 'i');

const doerOf = ({ piece, entity }: Fact) => lastDoer(piece.words.slice(0, entity.from - piece.from));

/** Whether a fact is about a she or a he, by who is named beside it. */
function sexOf({ entity, piece }: Fact): string | undefined {
  if (entity.pronoun === 'she' || entity.pronoun === 'he') return entity.pronoun;
  const word = piece.words.find(({ word: one }) => /^(?:she|her|he|his|him)$/.test(one))?.word;
  return word ? (/^(?:she|her)$/.test(word) ? 'she' : 'he') : undefined;
}

/** How sure an answer is: by how well it fits, and by whether something else fits about as well. */
export function sureOf({ score, next, alone }: Pick<Best, 'score' | 'next' | 'alone'>, asked: Asked): number {
  const told = asked.about.length > 0;
  if (told && score < (asked.plainly ? (alone ? 0.12 : 0.22) : alone ? 0.35 : 0.45)) return 0;
  const close = !alone && score - next < 0.07 && told;
  const worth = told ? Math.min(1, score + (alone ? 0.2 : 0)) : alone ? 0.85 : 0.55;
  return clip((asked.plainly ? 0.5 + 0.48 * worth : 0.35 + 0.6 * worth) * (close ? 0.7 : 1));
}

const TENS = /^(\d{1,2})[.:](\d\d)$/;

function timeText({ text }: Entity): string {
  return text
    .toLowerCase()
    .replace(TENS, '$1:$2')
    .replace(/^(\d+) (am|pm)$/, '$1$2');
}

export const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function dayText({ text, kind }: Entity, piece: Piece): string {
  const said = text
    .toLowerCase()
    .replace(
      /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december)\b/g,
      capital,
    );
  const bare = kind === 'date' && /^\d/.test(said);
  return bare && piece ? `the ${said}` : said;
}

const isHour = ({ entity: { value, unit } }: Fact) => !unit && value !== undefined && value > 0 && value < 25;

/** When something is: its day, its time, or both where both were said of one thing. */
export const whenOf =
  (want: 'day' | 'time' | 'both'): Answerer =>
  (asked, memory) => {
    const [day, time] = [
      want === 'time' ? undefined : best(['day'], asked, memory, ({ entity }) => !asked.line.includes(entity.head)),
      want === 'day'
        ? undefined
        : (best(['time'], asked, memory, ({ clock }) => !clock || asked.about.length > 0) ??
          (want === 'time' ? best(['number'], asked, memory, isHour) : undefined)),
    ];
    const dayAt = day && dayText(day.fact.entity, day.fact.piece);
    const timeAt = time && timeText(time.fact.entity);
    if (day && time) {
      const shared = turnsOf(day.fact).some((turn) => turnsOf(time.fact).some((other) => Math.abs(turn - other) <= 2));
      if (shared && Math.abs(day.score - time.score) < 0.45)
        return { say: `${dayAt} at ${timeAt}`, sure: Math.max(sureOf(day, asked), sureOf(time, asked)) };
    }
    const ago =
      want === 'both' &&
      best(['span'], asked, memory, ({ entity, piece }) => piece.words[entity.to - piece.from]?.word === 'ago');
    if (ago && ago.score > Math.max(day?.score ?? 0, time?.score ?? 0))
      return { say: `${ago.fact.entity.text} ago`, sure: sureOf(ago, asked) };
    const one = !time || (day && day.score >= time.score) ? day : time;
    return one && { say: one === day ? dayAt! : `at ${timeAt}`, sure: sureOf(one, asked) };
  };

/** Whether a number stands in one sentence with another that has the unit. */
const besides = (entity: Entity, unit: string, { pieces }: Memory) =>
  pieces.some(({ entities }) => entities.includes(entity) && entities.some((one) => one.unit === unit));

/** How many there are of what the question counts. */
export const countOf: Answerer = (question, memory) => {
  // People are seldom called that where they are counted: "20 turned up".
  const others = question.about.filter((word) => word !== 'person');
  const asked = { ...question, about: others.length ? others : question.about };
  const index = asked.words.findIndex(({ word }, nth) => word === 'many' && asked.words[nth - 1]?.word === 'how');
  const counted = asked.words.slice(index + 1).find(({ tag }) => tag === 'noun');
  const subject = counted?.lemma ?? '';
  const mine = memory.facts.some(({ sort, entity }) => /^(?:number|span|age)$/.test(sort) && entity.unit === subject);
  const counts = (only: (entity: Entity) => boolean) =>
    best(['number', 'age', 'span'], asked, memory, ({ entity, sort }) => (sort === 'number' || mine) && only(entity));
  const own = counts(({ unit }) => unit === subject);
  const bare = counts(
    (entity) =>
      (!entity.unit && (!own || besides(entity, subject, memory))) ||
      (subject === 'person' && /^(?:us|guest|guy|friend)$/.test(entity.unit ?? '')),
  );
  // "we had 14 points and they had 9": a bare number counts the same thing where it stands nearer to what is asked.
  const found = own && (!bare || bare.score < own.score + 0.02) ? own : bare;
  if (!found) return undefined;
  const { value, text } = found.fact.entity;
  const figure = value === undefined ? text : String(value);
  return { say: mine && counted ? `${figure} ${counted.word}` : figure, sure: sureOf(found, asked) };
};

/** An amount: of money, or the bare number beside what it is the price of. */
export const moneyOf: Answerer = (asked, memory) => {
  const money = best(['money'], asked, memory);
  const bare = best(['number'], asked, memory, ({ entity }) => !entity.unit || entity.unit === entity.text);
  const found = money && (!bare || money.score >= bare.score - 0.15) ? money : bare;
  return found && { say: found.fact.entity.text, sure: sureOf(found, asked) };
};

/** How long something lasts. "porto for 4 days, then madrid for 3" leaves out the second unit. */
export const spanOf: Answerer = (asked, memory) => {
  const unitOf = ({ entity, piece }: Fact) =>
    entity.unit ?? piece.entities.find((one) => one.kind === 'span' && one.from < entity.from)?.unit;
  const found = best(
    ['span', 'number'],
    asked,
    memory,
    (fact) => fact.sort === 'span' || (!fact.entity.unit && Boolean(unitOf(fact))),
  );
  if (!found) return sizeOf(asked, memory, undefined!);
  const { sort, entity } = found.fact;
  return {
    say: sort === 'span' ? entity.text.toLowerCase() : `${entity.text} ${unitOf(found.fact)}s`,
    sure: sureOf(found, asked),
  };
};

/** How far, how tall, how cold: a measure, or the bare number beside it. */
export const sizeOf: Answerer = (question, memory) => {
  const about = question.about.filter(
    (word) => !/^(?:cold|hot|warm|tall|big|far|high|deep|fast|heavy|wide)$/.test(word),
  );
  const asked = { ...question, about };
  const found = best(['size', 'number'], asked, memory);
  if (!found) return undefined;
  const { entity, piece } = found.fact;
  const below = piece.words[entity.from - piece.from - 1]?.word === 'minus';
  return { say: `${below ? 'minus ' : ''}${entity.text}`, sure: sureOf(found, asked) };
};

export const ageOf: Answerer = (asked, memory) => {
  const plainAsked = { ...asked, about: asked.about.filter((word) => word !== 'old') };
  const found = best(['age'], plainAsked, memory) ?? best(['number'], plainAsked, memory, ({ entity }) => !entity.unit);
  if (!found) return undefined;
  const { piece, entity } = found.fact;
  // "my kids are 4, 7 and 11"
  const row = piece.entities.filter(({ value, unit }) => value !== undefined && unit === entity.unit);
  const all = row.length > 2 ? row : [entity];
  return {
    say: listed(all.map(({ value }) => String(value))),
    sure: sureOf(all.length > 1 ? { ...found, next: 0 } : found, plainAsked),
  };
};

/** The name of somebody or something. Where a line is nothing but names, all of them. */
export const nameOf: Answerer = (asked, memory, moment) => {
  if (/\bmy (?:real |first |full |own )?name\b/.test(asked.line) && !/\bname of\b/.test(asked.line))
    return ownName(asked, memory, moment);
  const found = best(['name'], asked, memory, ({ entity }) => !asked.about.includes(entity.head));
  if (!found)
    return /\bwho\b/.test(asked.line) && (asked.plainly || asked.about.length) ? somebody(asked, memory) : undefined;
  const { piece } = found.fact;
  // "either Rosa or Ines": the one they went with.
  const settled = piece.words.some(({ word }) => word === 'or') && choiceOf('you')(asked, memory, moment);
  if (settled) return settled;
  const names = piece.entities.filter(({ named }) => named);
  const only = names.length > 1 && piece.words.every(({ tag }) => /^(?:name|joiner|mark|shout)$/.test(tag));
  const say = only ? listed(names.map(({ text }) => text)) : found.fact.entity.text;
  return { say, sure: sureOf(only ? { ...found, next: 0 } : found, asked) };
};

/** Somebody with no name: "my sister". */

function somebody(asked: Asked, memory: Memory): Found | undefined {
  const own = memory.pieces.findLast(
    (piece) => piece.by === 'you' && piece.words.length < 4 && piece.entities.some(({ head }) => isPerson(head)),
  );
  const found = best(
    ['other'],
    asked,
    memory,
    ({ entity }) => isPerson(entity.head) && !asked.about.includes(entity.head),
  );
  if (own) return { say: ownerOf(own.entities.find(({ head }) => isPerson(head))!), sure: 0.8 };
  return found && { say: ownerOf(found.fact.entity), sure: sureOf(found, asked) };
}

const ownName: Answerer = (asked, memory, { ask }) => {
  const piece = memory.pieces.findLast(
    (one) => one.by === 'you' && /\b(?:(?:my|me) name is|i am called|call me)\b/.test(plain(one.words)),
  );
  const name = piece?.entities.find(({ named }) => named);
  if (name) return { say: name.text, sure: 0.95 };
  return {
    say: `You never told me another one. I have you as ${ask.listener.name}.`,
    sure: asked.plainly ? 0.8 : 0.6,
    whole: true,
  };
};

/** Who somebody named is: "your sister". A name that came after "my sister" and fits nobody else is hers. */
export const whoIs: Answerer = (asked, memory) => {
  const named = asked.words.filter(({ tag }) => tag === 'name').map(({ lemma }) => lemma);
  const rows = named.flatMap((head) => {
    const found = relationOf(head, memory);
    return found ? [{ head, ...found }] : [];
  });
  if (!rows.length || rows.length < named.length) return undefined;
  const say = listed(rows.map(({ head, say }) => `${capital(head)} is ${say}`));
  return { say, sure: Math.min(...rows.map(({ sure }) => sure)), whole: true };
};

function relationOf(head: string, memory: Memory): { readonly say: string; readonly sure: number } | undefined {
  const said = memory.pieces.filter(({ by, entities }) => by === 'you' && entities.some((one) => one.head === head));
  if (!said.length) return undefined;
  for (const piece of said) {
    const name = piece.entities.find((one) => one.head === head)!;
    const whose = piece.entities.find(
      (one) => !one.named && one.of && isPerson(one.head) && Math.abs(one.from - name.from) <= 4,
    );
    if (whose) return { say: ownerOf(whose), sure: 0.95 };
    const match = plain(piece.words).match(new RegExp(String.raw`\b${head} is ((?:my|a|an|the|our) [\w ]{2,30})$`));
    if (match) return { say: match[1]!.replace(/^(?:my|our)/, 'your'), sure: 0.9 };
  }
  const first = said[0]!;
  const sex = first.entities.find((one) => one.head === head)!.pronoun;
  const before = memory.facts.filter(
    ({ piece, entity }) => piece.by === 'you' && piece.turn <= first.turn && !entity.named,
  );
  const born = memory.pieces.some(
    ({ turn, words }) =>
      turn <= first.turn && first.turn - turn <= 4 && /\b(?:boy|girl|baby|labor|born)\b/.test(plain(words)),
  );
  const who = before.findLast(
    ({ entity }) => isPerson(entity.head) && entity.of === 'you' && entity.pronoun === sex,
  )?.entity;
  const called = /\b(?:he|she|it) (?:is|was) called\b/.test(plain(first.words));
  if (born && called && first.turn > 0) {
    const mother = before.findLast(({ entity }) => entity.of === 'you' && entity.pronoun === 'she')?.entity;
    return { say: mother ? `${ownerOf(mother)}'s baby` : 'the baby', sure: 0.85 };
  }
  return who && { say: ownerOf(who), sure: 0.75 };
}

const ownerOf = ({ text, of }: Entity) => (of === 'you' ? `your ${text}` : `the ${text}`);

export const DEARER =
  /\b(?:dearer|dearest|pricier|priciest|expensive|bigger|biggest|higher|longer|longest|older|oldest|most)\b/;

export const CHEAPER = /\b(?:cheaper|cheapest|smaller|smallest|lower|shorter|shortest|younger|youngest|least)\b/;

/** The dearer or the cheaper of things whose prices were told in one breath. */
export const comparedOf: Answerer = (asked, memory) => {
  const rows = memory.pieces.map((piece) => {
    const numbers = piece.entities.filter(
      ({ value, kind }) => value !== undefined && /^(?:number|money|span|distance)$/.test(kind),
    );
    return numbers.flatMap((number, nth) => {
      const since = nth ? numbers[nth - 1]!.to : 0;
      const thing = piece.entities.findLast(
        (one) => one.to <= number.from && one.from >= since && one.value === undefined,
      );
      return thing && piece.by === 'you' ? [{ thing, number }] : [];
    });
  });
  const row = rows.findLast(({ length }) => length > 1);
  if (!row) return undefined;
  const sorted = row.toSorted((a, b) => a.number.value! - b.number.value!);
  const { thing, number } = (CHEAPER.test(asked.line) ? sorted[0] : sorted.at(-1))!;
  const say = /\b(?:cost|price|much|many|long|old)\b/.test(asked.line.replace(/\bmore\b.*/, ''))
    ? `${number.text} for the ${thing.text}`
    : `the ${thing.text}, at ${number.text}`;
  return { say, sure: 0.93 };
};

const NAMING = /^(?:noun|name|number|adjective|verb)$/;

const NO_NAME = /^(?:one|get|take|go|going|do|should|think|want|pick|help|say|said|know)$/;

/** Two things held against each other: "the red one or the blue one", each by the words that only it has. */
function offered({ words }: Piece): readonly (readonly string[])[] | undefined {
  const index = words.findLastIndex(({ word }) => word === 'or');
  if (index < 1 || index === words.length - 1) return undefined;
  const names = (some: readonly Word[]) =>
    some.filter(({ tag, word }) => NAMING.test(tag) && !NO_NAME.test(word)).map(({ word }) => word);
  const [left, right] = [names(words.slice(0, index)), names(words.slice(index + 1))];
  const sides = [left.filter((word) => !right.includes(word)), right.filter((word) => !left.includes(word))];
  return sides.every(({ length }) => length) ? sides : undefined;
}

/** Which of two things they settled on, in the last word they had on it. */
export const choiceOf =
  (whose: 'you' | 'me'): Answerer =>
  (_asked, { pieces }) => {
    for (const from of pieces.toReversed()) {
      const sides = offered(from);
      if (!sides) continue;
      const ones = from.words.some(({ word }) => word === 'one');
      const names = pieces.flatMap((piece) => {
        if (piece === from || piece.by !== whose || piece.turn < from.turn || piece.asks) return [];
        const said = piece.words.flatMap(({ word, lemma }) => [word, lemma]);
        const [left, right] = sides.map((side) => side.find((word) => said.some((one) => kin(word, one) > 0.6)));
        const word = left && right ? undefined : (left ?? right);
        const entity = word && piece.entities.find(({ head, named }) => named && head === word);
        return word ? [entity ? entity.text : ones ? `the ${word} one` : word] : [];
      });
      const say = whose === 'me' ? names[0] : names.at(-1);
      if (say) return { say, sure: 0.92 };
    }
    return undefined;
  };

/** The side the player said they are on, or else the one the game knows. */
export const sideOf: Answerer = (_asked, memory, { ask }) => {
  const own = memory.facts.find(({ entity, piece }) => entity.kind === 'faction' && piece.by === 'you' && !piece.asks);
  const side = own?.entity.text ?? ask.listener.faction;
  return side ? { say: side, sure: own ? 0.92 : 0.7 } : undefined;
};
