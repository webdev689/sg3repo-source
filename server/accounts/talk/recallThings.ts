// The things and places of a talk: what somebody lost, gave or forgot, what kind it was, where it is.
import type { Answerer, Asked } from './recallAsk.ts';
import {
  bareIn,
  type Fact,
  fits,
  isPerson,
  kin,
  KINDS,
  listed,
  type Memory,
  phraseAfter,
  type Piece,
  plain,
  saidBack,
  SETS,
} from './recallFind.ts';
import { best, capital, sureOf } from './recallValues.ts';
import type { Moment, Word } from './types.ts';

/** Where a question only says that something was said: "did i tell you", "do you remember what". */
const FRAME =
  /^(?:(?:(?:did|have|had) )?(?:i|we) (?:just |already |ever |even )?(?:say|said|tell|told|mention|mentioned)(?: (?:you|u))?(?: that)? |(?:it|that) (?=(?:i|he|she|we|they|you|my)\b))/;

/** What stands between somebody and what they do. */
const BETWEEN =
  /^(?:just|really|also|always|even|ever|only|to|do|does|did|is|are|was|were|am|be|been|have|has|had|will|would|can|could|must|need|needs|needed|got|going|supposed|meant|trying|not|has)$/;

/** The verb a question turns on, and who does it: "what did my wife want". */
function verbIn({ words, line }: Asked): { readonly verb: string; readonly who: string } | undefined {
  const asks = words.findIndex(({ word }) => /^(?:what|which|who)$/.test(word)) + 1;
  let rest = words.slice(asks);
  const cut = (shape: RegExp) => {
    const found = shape.exec(plain(rest));
    if (found) rest = rest.slice(found[0].trim().split(' ').length);
  };
  cut(/^(?:else |\w+ (?=(?:did|do|does|was|is|have|had|am|i)\b))/);
  cut(/^(?:did|do|does|was|were|is|are|am|have|has|had|will) /);
  cut(FRAME);
  let index = rest.findIndex(
    ({ tag, word }) => /^(?:pronoun|noun|name)$/.test(tag) && !/^(?:my|your|his|her|our|their)$/.test(word),
  );
  if (index < 0) index = 0;
  // "the venue guy", "my dog": who does it is the last of its nouns with something after it.
  while (/^(?:noun|name)$/.test(rest[index]?.tag ?? '') && rest[index + 2] && rest[index + 1]?.tag === 'noun') index++;
  const who = rest[index]?.word ?? '';
  index++;
  while (
    rest[index + 1] &&
    (rest[index + 1]!.tag !== 'preposition' || rest[index + 1]!.word === 'to') &&
    (BETWEEN.test(rest[index]!.word) || rest[index]!.tag === 'adverb')
  )
    index++;
  const verb = rest[index];
  if (!verb || /^(?:adverb|mark|preposition|article)$/.test(verb.tag)) return undefined;
  return /\bcost me\b/.test(line) ? { verb: 'lose', who: 'i' } : { verb: verb.lemma, who };
}

const GIVING = /^(?:give|get|buy|pack|bring|have|lose|take)$/;

/** What somebody did something to: "the mirror", "both arms". */
export const objectOf: Answerer = (asked, memory, { past }) => {
  const turns = verbIn(asked);
  if (!turns) return undefined;
  const { verb, who } = turns;
  if (verb === 'be') return undefined;
  if (!asked.about.length && !asked.plainly && !/\bdid\b/.test(asked.line)) return undefined;
  const about = asked.about.length ? asked.about : [verb];
  const found: { readonly say: string; readonly score: number; readonly turn: number }[] = [];
  for (const piece of memory.pieces) {
    if (piece.by !== 'you' || piece.asks) continue;
    for (const [index, { lemma, tag }] of piece.words.entries()) {
      const alike = kin(verb, lemma);
      if (!alike || !/^(?:verb|noun|adjective|helper)$/.test(tag)) continue;
      const before = piece.words.slice(0, index);
      const to = piece.words.findIndex(
        ({ lemma: one }, nth) => nth > index && isPerson(one) && asked.about.includes(one),
      );
      const say =
        replaced(piece, index, memory, past) ??
        phraseAfter(piece, to > 0 ? to : index) ??
        thingBefore(piece, index, asked.about);
      if (!say || before.slice(-2).some(({ word }) => word === 'not')) continue;
      const clauses = before.some(({ word }) => word === 'and') && piece.words[index - 1]?.tag !== 'noun';
      const subject = ({ tag: one }: Word) => /^(?:pronoun|noun|name)$/.test(one);
      // "i left the stove on and nearly burned my flat": after "and" it is still the first of them who does it.
      const nearest = before.findLast(subject);
      const doer = (clauses && nearest?.tag === 'noun' ? before.find(subject) : nearest)?.word;
      const mine = !doer || /^(?:i|we|me)$/.test(doer);
      // "what did i give you" is what "you get a spoon" says.
      const turned = who === 'i' && doer === 'you' && GIVING.test(verb);
      const same = turned ? 0.2 : who === 'i' ? (mine ? 0.15 : -0.3) : who && mine && doer ? -0.3 : 0;
      found.push({
        say,
        score: 0.25 * alike + 0.75 * fits(about, piece, index, memory) + same + 0.002 * piece.turn,
        turn: piece.turn,
      });
    }
  }
  const [top, ...others] = found.toSorted((a, b) => b.score - a.score);
  const replied = answeredWith(verb, who, memory);
  if (replied) return { say: replied, sure: asked.plainly ? 0.88 : 0.8 };
  if (!top) return undefined;
  // What was handed over in two goes is told as one.
  const also = GIVING.test(verb)
    ? others.find(({ say, score, turn }) => say !== top.say && turn !== top.turn && top.score - score < 0.1)
    : undefined;
  const next = also ? 0 : (others.find(({ say }) => say !== top.say)?.score ?? 0);
  const say = also ? listed([also, top].toSorted((a, b) => a.turn - b.turn).map((one) => one.say)) : top.say;
  return { say, sure: sureOf({ score: top.score, next, alone: !next }, { ...asked, about }) };
};

/** What took the place of the thing a verb had: "scrap that, pizza". */
export function replaced(
  piece: Piece,
  verb: number,
  { facts, pieces }: Memory,
  past: Moment['past'],
): string | undefined {
  let now = facts.find(
    ({ sort, entity }) => sort === 'other' && piece.entities.includes(entity) && entity.from - piece.from > verb,
  )?.now;
  while (now?.now) now = now.now;
  return now?.entity.text ?? insteadOf(piece, pieces, past);
}

/** "i will bring crisps. actually no, dips": what it became, where nobody knows what kind of thing it is. */
function insteadOf(piece: Piece, pieces: readonly Piece[], past: Moment['past']): string | undefined {
  const later = pieces
    .slice(pieces.indexOf(piece) + 1)
    .filter(({ by, turn }) => by === 'you' && turn - piece.turn <= 4);
  const right = later.findLast(
    (one) => /^(?:\w+ )?(?:no|actually|wait|scrap|make)\b/.test(plain(one.words)) && past[one.turn]?.heard.corrects,
  );
  if (!right || right.entities.some(({ kind }) => /^(?:day|date|time|span|number|money)$/.test(kind))) return undefined;
  return bareIn(right);
}

/** "there goes my rifle, level 18": the thing is named before or around the verb. */
function thingBefore(piece: Piece, verb: number, about: readonly string[]): string | undefined {
  const thing = piece.entities.findLast(({ to }) => to - piece.from <= verb);
  // "what does my landlord say": not the landlord.
  return thing && !about.includes(thing.head)
    ? saidBack(piece, thing.from - piece.from, thing.to - piece.from)
    : undefined;
}

/** The commander asked "What does he play?" and the player said "cello", or the player had them guess. */
function answeredWith(verb: string, who: string, { pieces }: Memory): string | undefined {
  const index = pieces.findLastIndex(
    ({ by, asks, words }) =>
      (by === 'me' ? asks : words[0]?.word === 'guess') &&
      words.some(({ lemma }) => kin(verb, lemma) === 1) &&
      (who !== 'i' || by === 'you' || words.some(({ word }) => /^(?:you|your)$/.test(word))),
  );
  const next = index < 0 ? undefined : pieces.slice(index + 1).find(({ by }) => by === 'you');
  if (!next) return undefined;
  const answers = pieces.filter((piece) => piece.by === 'you' && piece.turn === next.turn && !piece.asks);
  return answers.map(bareIn).find((say) => say && !/^(?:yes|no|yeah|nah|nope|both|bit|same)\b/i.test(say));
}

/** Words before a thing that do not say which it is. */
const PLAINEST = /^(?:same|new|other|old|big|small|good|bad|next|last|one|whole|first|little|huge|stupid|nice)$/;

/** "what color was his beard", "what room are we in", "which planet": a word of the kind the question names. */
export const kindAsked: Answerer = (asked, memory) => {
  const index = asked.words.findIndex(({ word }) => /^(?:what|which)$/.test(word));
  const kind = asked.words.slice(index + 1).find(({ tag }) => /^(?:noun|verb|name)$/.test(tag));
  if (!kind) return undefined;
  const rest = { ...asked, about: asked.about.filter((word) => word !== kind.lemma) };
  const spots: { say: string; score: number }[] = [];
  const words = SETS[kind.lemma];
  const sort = KINDS[kind.lemma];
  const add = (piece: Piece, spot: number, say: string, more = 0) =>
    spots.push({
      say,
      score: (rest.about.length ? fits(rest.about, piece, spot, memory) : 0.5) + more + 0.004 * piece.turn,
    });
  for (const piece of memory.pieces) {
    if (piece.by !== 'you') continue;
    // "the red tent but its ripped so the green one": the one it came down to.
    const other = /\b(?:so|but|actually|no|now) (the \w+ one)$/.exec(plain(piece.words))?.[1];
    for (const [spot, { lemma, word, tag }] of piece.words.entries()) {
      if (words?.has(lemma))
        add(piece, spot, lemma === 'english' || kind.lemma === 'language' ? capital(lemma) : lemma);
      if (kind.lemma === 'year' && /^(?:19|20)\d\d$/.test(word)) add(piece, spot, word, 0.2);
      const [before, next] = [piece.words[spot - 1], piece.words[spot + 1]];
      if (words || lemma !== kind.lemma || tag === 'mark') continue;
      if (next?.tag === 'number') add(piece, spot, `${word} ${next.word}`, 0.2);
      else if (before && /^(?:number|adjective|noun)$/.test(before.tag) && !PLAINEST.test(before.word))
        add(piece, spot, other ?? `the ${before.word} ${word}`, 0.1);
    }
  }
  if (sort)
    for (const fact of memory.facts)
      if (fact.entity.kind === sort && fact.piece.by === 'you' && !fact.out && !fact.piece.asks)
        add(fact.piece, fact.entity.from - fact.piece.from, calledToo(fact, memory, asked), 0.1);
  const [top, ...others] = spots.toSorted((a, b) => b.score - a.score);
  if (!top) return undefined;
  const next = others.find(({ say }) => say !== top.say)?.score ?? 0;
  return { say: top.say, sure: sureOf({ score: top.score, next, alone: !next }, rest) };
};

/** "i have a big exam" / "Of what?" / "chemistry": what kind it is came out when the commander asked. */
export const repliedKind: Answerer = (_asked, memory) => {
  const say = answeredWith('what', '', memory) ?? answeredWith('which', '', memory);
  return say ? { say, sure: 0.8 } : undefined;
};

/** What they do for a living, where they said "i am a teacher". */
export const jobOf: Answerer = (_asked, { pieces }) => {
  const words = pieces.flatMap((piece) =>
    piece.by === 'you' && /\bi (?:am|work|was|got|have)\b/.test(plain(piece.words)) ? piece.words : [],
  );
  const job = words.findLast(({ lemma }) => SETS.job!.has(lemma))?.lemma;
  return job ? { say: `${/^[aeiou]/.test(job) ? 'an' : 'a'} ${job}`, sure: 0.9 } : undefined;
};

/** An animal with its name, where the talk has one: "a cat called Biscuit". */
function calledToo({ entity }: Fact, { facts }: Memory, { line }: Asked): string {
  if (entity.kind !== 'animal' || entity.named) return entity.text;
  const name = facts.findLast(({ entity: one, piece }) => one.named && one.kind === 'animal' && piece.by === 'you');
  return `a ${entity.head}${name && !/\bcalled|name\b/.test(line) ? ` called ${name.entity.text}` : ''}`;
}

/** "what kind of planet did i want": what they said it should be like. */
export const wishOf: Answerer = (asked, memory) => {
  const wants = memory.pieces.filter(
    ({ by, words, asks }) =>
      by === 'you' && !asks && words.some(({ word }) => /^(?:want|need|like|prefer|fancy)$/.test(word)),
  );
  const piece =
    wants.findLast(({ words }) => words.some(({ word }) => /^(?:something|one|anything|somewhere)$/.test(word))) ??
    wants.at(-1);
  if (!piece) return kindAsked(asked, memory, undefined!);
  const index = piece.words.findLastIndex(({ word }) => /^(?:want|need|like|prefer|fancy)$/.test(word));
  return { say: saidBack(piece, index + 1), sure: asked.plainly ? 0.85 : 0.5 };
};

const PLACES =
  /^(?:in|at|on|near|by|behind|under|outside|beside|opposite|inside|from|to|between|above|below|round|around)$/;

/** Where something is or went: a place by name, or the words that place it. */
const SUBJECT = /^(?:pronoun|noun|name)$/;
export const whereOf: Answerer = (asked, memory) => {
  const from = /\bfrom\b/.test(asked.line);
  const spots = memory.pieces.flatMap((piece) => {
    if (piece.by !== 'you' || piece.asks) return [];
    return piece.words.flatMap(({ word }, index) => {
      if (!PLACES.test(word) || (word === 'to' && piece.words[index + 1]?.tag === 'verb')) return [];
      const inside = piece.entities.find((one) => one.from - piece.from > index && one.from - piece.from <= index + 4);
      if (inside && /^(?:day|date|time|span|money|event)$/.test(inside.kind)) return [];
      // "on that ship" points at something, and says no place without it.
      if (/^(?:that|this|those|these|it|them)$/.test(piece.words[index + 1]?.word ?? '')) return [];
      const after = phraseAfter(piece, index, true);
      if (!after) return [];
      const named = inside?.kind === 'place' ? 0.15 : 0;
      const wrong = from === (word === 'from') ? (from ? 0.3 : 0) : from ? -0.2 : word === 'from' ? -0.2 : 0;
      const say = word === 'from' || word === 'to' ? after : `${word} ${after}`;
      // "he moved to norway and i moved to chile": where i moved is beside the last "i" before it.
      const doer = /\bi\b/.test(asked.line)
        ? piece.words.slice(0, index).findLast(({ tag }) => SUBJECT.test(tag))?.word
        : 'i';
      const near = !/^(?:i|we|me|us|my)$/.test(doer ?? 'i') && / i /.test(` ${plain(piece.words)} `) ? -0.1 : 0;
      const beside = asked.about.length ? fits(asked.about, piece, index, memory) : 0.45;
      return [{ say, score: beside + near + named + wrong + 0.004 * piece.turn }];
    });
  });
  const replied = answeredWith('where', '', memory);
  if (replied) return { say: replied, sure: 0.9 };
  const [top, ...others] = spots.toSorted((a, b) => b.score - a.score);
  if (!top) return undefined;
  if (!asked.about.length) return { say: top.say, sure: others.length ? 0.5 : 0.75 };
  return {
    say: top.say,
    sure: sureOf({ score: top.score, next: others[0]?.score ?? 0, alone: !others.length }, asked),
  };
};

/** What a he or a she is: "a tree", "a nurse". */
/** "my sister is a vet": what somebody does. */
export const tradeOf: Answerer = (asked, { pieces }) => {
  for (const piece of pieces.toReversed()) {
    if (piece.by !== 'you' || piece.asks) continue;
    const index = piece.words.findIndex(({ lemma }) => asked.about.some((word) => kin(word, lemma) === 1));
    const linkAt = piece.words.findIndex(
      ({ word, lemma }, nth) =>
        nth > index &&
        nth <= index + 4 &&
        /^(?:be|work)$/.test(lemma) &&
        /^(?:an?|as|at|in|for)$/.test(piece.words[nth + 1]?.word ?? word),
    );
    const say = index >= 0 && linkAt > 0 ? phraseAfter(piece, linkAt, true) : undefined;
    if (say) return { say, sure: 0.85 };
  }
  return undefined;
};
export const roleOf: Answerer = (asked, memory) => {
  const who = /\b(he|she|it)\b/.exec(asked.line)![1]!;
  const rows = memory.pieces.flatMap((piece) => {
    const line = plain(piece.words);
    const match = new RegExp(String.raw`\b${who} (?:is|was|plays) (?=(?:an?|the) )`).exec(line);
    if (!match || piece.by !== 'you' || piece.asks) return [];
    const index = line
      .slice(0, match.index + match[0].length)
      .trim()
      .split(' ').length;
    const say = phraseAfter(piece, index - 1);
    return say
      ? [{ say, score: asked.about.length ? fits(asked.about, piece, index, memory) : 0.5 + 0.01 * piece.turn }]
      : [];
  });
  const top = rows.toSorted((a, b) => b.score - a.score)[0];
  return top && { say: top.say, sure: sureOf({ ...top, next: 0, alone: true }, asked) };
};

/** "the code is 4471", "the score": what a thing was said to be. */
export const isOf: Answerer = (asked, memory) => {
  const subject = asked.about.at(-1);
  if (/\bscore\b/.test(asked.line)) {
    const score = memory.pieces
      .flatMap(({ words }) => words.map(({ raw }) => raw))
      .findLast((word) => /^\d+[-:]\d+$/.test(word));
    const halves = memory.pieces
      .map(({ words }) => /\b\d+ (?:- |to )?(?:\d+|nil|love|all)\b/.exec(plain(words))?.[0])
      .findLast(Boolean);
    if (!score && halves) return { say: halves.replace(' - ', '-'), sure: 0.93 };
    if (score) return { say: score, sure: 0.93 };
  }
  for (const piece of memory.pieces.toReversed()) {
    if (piece.by !== 'you' || piece.asks || !subject) continue;
    const index = piece.words.findIndex(({ lemma }) => kin(subject, lemma) > 0.9);
    const linkAt =
      index < 0
        ? -1
        : piece.words.findIndex(
            ({ word }, nth) => nth > index && nth <= index + 6 && /^(?:is|was|are|were)$/.test(word),
          );
    if (linkAt > 0 && linkAt < piece.words.length - 1)
      return { say: phraseAfter(piece, linkAt) ?? saidBack(piece, linkAt + 1), sure: asked.plainly ? 0.88 : 0.75 };
  }
  return undefined;
};

/** Of the things in the talk, the one that stands nearest to what is asked about: "which one is on monday". */
export const nearest: Answerer = (asked, memory, moment) => {
  if (!asked.about.length) return undefined;
  const found = best(['other', 'animal', 'name'], asked, memory, ({ entity }) => !asked.about.includes(entity.head));
  return found ? { say: found.fact.entity.text, sure: sureOf(found, asked) * 0.95 } : nounNear(asked, memory, moment);
};

const nounNear: Answerer = (asked, memory) => {
  let top: { say: string; score: number } | undefined;
  for (const piece of memory.pieces)
    for (const [index, { tag, lemma, word }] of piece.words.entries()) {
      if (piece.by !== 'you' || tag !== 'noun' || asked.about.includes(lemma) || /day$/.test(lemma)) continue;
      const score = fits(asked.about, piece, index, memory);
      if (!top || score > top.score) top = { say: word, score };
    }
  return top && { say: top.say, sure: sureOf({ score: top.score, next: 0, alone: false }, asked) * 0.9 };
};
