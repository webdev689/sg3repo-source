// Whole lines of a talk, said back: what was listed, what came first, where they were, why, and what the commander
// said of it themselves.
import { type Answerer, type Asked, clip, type Found } from './recallAsk.ts';
import {
  contentOf,
  fits,
  kin,
  listed,
  listIn,
  type Memory,
  phraseAfter,
  type Piece,
  plain,
  saidBack,
  sentence,
  trimmed,
} from './recallFind.ts';
import { choiceOf } from './recallValues.ts';
import type { Moment } from './types.ts';

const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');

/** The things that were listed, as many as the question says there were. */
export const listOf: Answerer = (asked, memory) => {
  const count = asked.words.find(({ tag }) => tag === 'number')?.word ?? '';
  const many = /^\d+$/.test(count) ? Number(count) : NUMBERS.indexOf(count);
  const rows = memory.pieces
    .filter(({ by, asks }) => by === 'you' && !asks)
    .map((piece) => ({ piece, items: listIn(piece) }))
    .filter(({ items }) => items.length > 1);
  const right = rows.filter(({ items }) => items.length === many);
  const found = (right.length ? right : rows.filter(({ items }) => many < 2 || items.length > many)).at(-1);
  if (!found) return undefined;
  const more = memory.pieces.filter(
    ({ by, turn, words }) =>
      by === 'you' &&
      turn > found.piece.turn &&
      /^(?:oh |ah |ok )*(?:and|also|plus)\b.*\b(?:need|have|get|buy|must)\b/.test(plain(words)),
  );
  const added = more.flatMap(listIn);
  const sure = right.length ? 0.95 : asked.plainly ? 0.8 : 0.55;
  return { say: listed([...found.items, ...added]), sure };
};

/** The words of a line as the player wrote them, for saying them back whole. */
function quoted(piece: Piece): string {
  const raw = trimmed(piece.words).words.filter(({ raw: word }) => word);
  return `"${raw
    .map(({ raw: word, tag }, index) => (tag === 'mark' || !index ? word : ` ${word}`))
    .join('')
    .replace(/[",]+$/, '')}"`;
}

export const short = (piece: Piece) => trimmed(piece.words).words.length <= 20;

/** The first thing they asked or said, or the last. */
export const nthSaid: Answerer = (asked, memory) => {
  const question = /\b(?:ask|asked|question)\b/.test(asked.line);
  const all = memory.pieces.filter(({ by, asks }) => by === 'you' && (!question || asks));
  const piece = /\blast\b/.test(asked.line) ? all.at(-1) : all[0];
  return piece && short(piece) ? { say: quoted(piece), sure: 0.92 } : undefined;
};

/** How a plan or a split stood before it was changed: the first line that has what the later one has. */
export const firstVersion: Answerer = (_asked, memory, { past }) => {
  const last = past.findLastIndex(
    ({ by, heard }) => by === 'you' && (heard.corrects || /\b(?:flip|swap|chang)/.test(heard.clean)),
  );
  if (last < 0) return undefined;
  const now = contentOf(past[last]!.heard.words);
  const shares = ({ words }: Piece) => contentOf(words).filter((word) => now.includes(word)).length;
  const old = memory.pieces.find(
    (piece) => piece.by === 'you' && piece.turn < last && !piece.asks && shares(piece) > 1,
  );
  return old && short(old) ? { say: quoted(old), sure: 0.85 } : undefined;
};

/** What they made out they were: "this is a developer speaking", "im a pirate". */
export const claimOf: Answerer = (asked, memory) => {
  const claims = memory.pieces.flatMap((piece) => {
    if (piece.by !== 'you' || piece.asks) return [];
    const line = plain(piece.words);
    const match =
      /\b(?:i am|i was|this is|pretend i am|i play|i will be|say i am)(?: like| just)? (?=(?:an?|the) )/.exec(line);
    if (!match || /\b(?:not|bit|little|lot)\b/.test(line.slice(match.index, match.index + match[0].length + 8)))
      return [];
    const index = line
      .slice(0, match.index + match[0].length)
      .trim()
      .split(' ').length;
    const say = phraseAfter(piece, index - 1)?.replace(/ (?:speaking|here|talking)$/, '');
    return say ? [say] : [];
  });
  const say = asked.first || claims.length === 1 ? claims[0] : claims.at(-1);
  return say ? { say, sure: 0.92 } : undefined;
};

/** The sentence of a line as the commander said it. */
const mySentence = (piece: Piece, { past }: Moment) =>
  (past[piece.turn]!.text.split(/(?<=[.?!])\s+/)[piece.nth] ?? past[piece.turn]!.text).replace(/^I said: /, '').trim();

/** What the commander themselves said about it. */
export const mineOf: Answerer = (asked, memory, moment) => {
  const deciding = /\bbefore (?:i|we) (?:decided|chose|picked|said)\b|\bat first\b|\bfirst time\b/.test(asked.line);
  const picked =
    deciding || /\b(?:which|pick|choose)\b/.test(asked.line) ? choiceOf('me')(asked, memory, moment) : undefined;
  if (picked) return { ...picked, say: `I said ${picked.say}.`, whole: true };
  const about = asked.about.filter((word) => !/^(?:decide|first|before|answer|favorite)$/.test(word));
  const all = memory.pieces.filter(({ by, asks }) => by === 'me' && !asks);
  if (!about.length) {
    const full = all.filter(({ words }) => words.some(({ tag }) => /^(?:noun|name|number)$/.test(tag)));
    const piece = deciding ? all[0] : (full.at(-1) ?? all.at(-1));
    return piece && { say: `I said: ${mySentence(piece, moment)}`, sure: 0.8, whole: true };
  }
  const scored = all
    .map((piece) => {
      const own = about.reduce(
        (sum, word) => sum + Math.max(0, ...piece.words.map(({ lemma }) => kin(word, lemma))),
        0,
      );
      const led = memory.pieces.filter(({ by, turn }) => by === 'you' && turn < piece.turn && turn >= piece.turn - 2);
      const asks = about.reduce(
        (sum, word) => sum + Math.max(0, ...led.flatMap(({ words }) => words.map(({ lemma }) => kin(word, lemma)))),
        0,
      );
      return { piece, score: Math.max(own, 0.85 * asks + (piece.nth ? 0 : 0.05)) / about.length };
    })
    .toSorted((a, b) => b.score - a.score);
  const [top] = scored;
  if (!top || top.score < 0.3) return undefined;
  return { say: `I said: ${mySentence(top.piece, moment)}`, sure: clip(0.5 + 0.45 * top.score), whole: true };
};

/** Whether two answers of the commander's named the same one. */
export const sameAgain: Answerer = (_asked, memory, { ask }) => {
  const own = [...ask.self.crew, ...ask.self.lost].map(({ name }) => name);
  const names = memory.pieces
    .filter(({ by }) => by === 'me')
    .flatMap(({ words, entities, turn }) => {
      const crew = own.find((name) => words.some(({ raw }) => raw.replace(/['’]s$/, '') === name));
      const name =
        crew ?? entities.find(({ named, kind }) => named && /^(?:person|soldier|commander)$/.test(kind))?.text;
      return name ? [{ name, turn }] : [];
    });
  const turns = names.filter(({ turn }, index) => names.findIndex((one) => one.turn === turn) === index);
  const last = turns.at(-1);
  const first = turns.at(-2);
  if (!last) return { say: 'I never gave you a name.', sure: 0.8, whole: true };
  if (!first) return { say: `I only gave you one. ${last.name}.`, sure: 0.8, whole: true };
  const say = first.name === last.name ? `Yes. ${last.name}, both times` : `No. First ${first.name}, then ${last.name}`;
  return { say, sure: 0.93, whole: true };
};

/** Lines that only say they were away, and carry nothing on. */
const AWAY =
  /\b(?:brb|door|phone|hang on|one (?:sec|second|minute)|back|parcel|kettle|keyboard|afk|pause|toilet|false alarm|moving|sorry|wait|sec|minutes?|hold on)\b/;

export const whereWere: Answerer = (asked, memory) => {
  const own = memory.pieces.filter(({ by }) => by === 'you');
  const carries = own.filter(({ words }) => {
    const count = words.filter(({ tag }) => tag !== 'mark' && tag !== 'shout').length;
    return count > 2 && !(AWAY.test(plain(words)) && count < 9) && words[0]?.tag !== 'shout';
  });
  const mine = /\bwas i\b|\bi saying\b/.test(asked.line);
  const last = carries.findLast(({ asks }) => !mine || !asks) ?? carries.at(-1);
  if (!last || !short(last)) return undefined;
  if (!mine || last.asks || !isTold(last))
    return { say: `Right after you said ${quoted(last)}.`, sure: 0.88, whole: true };
  // "and it is getting closer": what it goes on from comes first.
  const lead =
    /^(?:and|but|then)$/.test(last.words[0]?.word ?? '') &&
    carries.findLast((one) => one.turn < last.turn && !one.asks && isTold(one));
  const rest = own
    .filter(({ turn, nth }) => turn === last.turn && nth > last.nth)
    .map((one) => sentence(saidBack(one)));
  return {
    say: [...(lead ? [sentence(saidBack(lead))] : []), sentence(saidBack(last)), ...rest].slice(0, 3).join('. '),
    sure: 0.92,
    whole: true,
  };
};

/** A sentence with somebody and something they do, that can be turned round whole. */
export const isTold = ({ words }: Piece) => {
  const core = trimmed(words).words;
  return (
    /^(?:pronoun|noun|name|article|adjective|number)$/.test(core[0]?.tag ?? '') &&
    core.some(({ tag }) => /^(?:verb|helper)$/.test(tag))
  );
};

/** What they said of something, in the sentence that is most about it. */
export const saidOf: Answerer = (asked, memory) => {
  const about = asked.about.filter((word) => word !== 'happen');
  const told = memory.pieces.filter(
    (piece) => piece.by === 'you' && !piece.asks && piece.words.length > 2 && short(piece),
  );
  if (!about.length) {
    // "what happened to me": the last thing of theirs that is over.
    const piece = told.findLast(
      ({ words }) =>
        words.some(({ word, lemma, tag }) => tag === 'verb' && word !== lemma && !word.endsWith('ing')) &&
        words.some(({ word }) => word === 'i'),
    );
    return piece && asked.plainly ? { say: retold(piece), sure: 0.8, whole: true } : undefined;
  }
  const scored = told
    .map((piece) => ({
      piece,
      score:
        about.reduce((sum, word) => sum + Math.max(0, ...piece.words.map(({ lemma }) => kin(word, lemma))), 0) /
          about.length +
        0.003 * piece.turn,
    }))
    .toSorted((a, b) => b.score - a.score);
  const [top] = scored;
  if (!top || top.score < 0.45) return undefined;
  return { say: retold(top.piece), sure: clip((asked.plainly ? 0.4 : 0.15) + 0.45 * top.score), whole: true };
};

const retold = (piece: Piece) => (isTold(piece) ? sentence(saidBack(piece)) : `You said ${quoted(piece)}`);

/** Why something was so, by the player's own reason for it. */
export const reasonOf: Answerer = (asked, memory) => {
  const rows = memory.pieces.flatMap((piece) => {
    const index = piece.words.findIndex(({ word }) => word === 'because');
    if (piece.by !== 'you' || index < 0 || index > piece.words.length - 2) return [];
    return [{ piece, at: index, score: asked.about.length ? fits(asked.about, piece, index, memory) : 0.5 }];
  });
  const top = rows.toSorted((a, b) => b.score - a.score)[0];
  if (!top || top.score < 0.3) return purposeOf(asked, memory);
  return { say: `because ${saidBack(top.piece, top.at + 1)}`, sure: clip(0.45 + 0.5 * top.score) };
};

/** "i go to hospital for my knee": what it is for. */
function purposeOf(asked: Asked, memory: Memory): Found | undefined {
  const rows = memory.pieces.flatMap((piece) => {
    const index = piece.words.findLastIndex(({ word }) => word === 'for');
    const say = piece.by === 'you' && !piece.asks && index > 0 ? phraseAfter(piece, index) : undefined;
    return say ? [{ say: `for ${say}`, score: fits(asked.about, piece, index, memory) }] : [];
  });
  const top = rows.toSorted((a, b) => b.score - a.score)[0];
  return top && top.score > 0.6 ? { say: top.say, sure: 0.75 } : undefined;
}

/** How they said they feel, in the sentence that says it. */
export const feelingOf: Answerer = (_asked, { pieces }) => {
  const piece = pieces.findLast(
    ({ by, words }) =>
      by === 'you' && /\bi (?:feel|felt|am feeling|have got an?|have an?|got an?)\b/.test(plain(words)),
  );
  return piece && short(piece) ? { say: sentence(saidBack(piece)), sure: 0.8, whole: true } : undefined;
};
