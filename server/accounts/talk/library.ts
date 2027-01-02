// The replies people wrote for each move: which of them a commander can say to this line, with their slots filled from
// what it names or from their own life.
import { MOVES, type Moves } from './moves.ts';
import { fill, FROM_LINE, holds, slotsFor, slotsOf } from './slots.ts';
import type { HeardTurn, Moment, Offer, Part, Reply } from './types.ts';

/** How many of the likeliest moves are answered, and how likely each must be beside the likeliest. */
const MOVES_TRIED = 5;
const NEAR = 0.3;
// A reply answers a kind of line, so a part that answers this very line is surer of it. It is worth a little less where
// it takes up nothing the player said, and less again where a part of the code has its move and it is only the spare.
const WORTH = 0.88;
const PLAIN = 0.94;
const SPARE = 0.8;
/** How much of the talk a subject must be for a reply that is only for it. */
const ABOUT = 0.35;

export const asReply = (reply: string | Reply): Reply => (typeof reply === 'string' ? { say: reply } : reply);

/** The words of a saying with its quotes, case and marks put aside, to tell whether it was said before. */
export const bareWords = (text: string) =>
  text
    .toLowerCase()
    .replace(/['‘’]/g, '')
    .match(/[\p{L}\p{N}]+/gu) ?? [];
const sameWords = (text: string) => bareWords(text).join(' ');

/** Words that carry a meaning, for whether a reply takes up what the line said. */
const weighty = (words: readonly string[]) => new Set(words.filter((word) => word.length > 4));
export const shares = (a: readonly string[], b: readonly string[]) => {
  const other = weighty(b);
  return [...weighty(a)].filter((word) => other.has(word)).length;
};

/** What the commander has said in this talk: which replies, in which words, and how their last line began. */
function saidBefore(past: readonly HeardTurn[]) {
  const mine = past.filter((turn) => turn.by === 'me');
  return {
    replies: new Set(mine.flatMap(({ mark }) => (mark?.reply === undefined ? [] : [`${mark.move} ${mark.reply}`]))),
    texts: new Set(mine.map(({ text }) => sameWords(text))),
    opening: bareWords(mine.at(-1)?.text ?? '')[0],
  };
}

/** Whether a reply tells of the commander's own life. */
const ofTheirOwn = ({ say, if: needs }: Reply) =>
  Boolean(needs?.length) ||
  [...say.matchAll(/\{(\w+)\}/g)].some(([, name]) => name !== 'name' && !FROM_LINE.has(name!));

export const libraryOf =
  (moves: Moves): Part =>
  (moment: Moment) => {
    const { ask, heard, past, reads, sense } = moment;
    const before = saidBefore(past);
    const holding = holds(ask);
    const words = heard.words.map(({ word }) => word);
    const likely = reads.slice(0, MOVES_TRIED).filter(({ sure }) => sure >= NEAR * reads[0]!.sure);
    const offers = likely.flatMap(({ move, sure }) => {
      const slots = slotsOf(moment, move.split('.')[0]!);
      const known = moves.get(move);
      return (known?.replies ?? []).map(asReply).flatMap((reply, index): Offer[] => {
        if (reply.if?.some((need) => !holding.has(need)) || before.replies.has(`${move} ${index}`)) return [];
        if (reply.about && !reply.about.some((domain) => (sense?.about[domain] ?? 0) >= ABOUT)) return [];
        const say = fill(reply.say, slotsFor(reply.if, slots, ask));
        if (!say || before.texts.has(sameWords(say))) return [];
        const names = [...reply.say.matchAll(/\{(\w+)\}/g)].some(([, name]) => FROM_LINE.has(name!));
        const takesUp = names || reply.about || shares(bareWords(say), words);
        const worth = (takesUp ? WORTH : WORTH * PLAIN) * (known?.by ? SPARE : 1);
        const tone = reply.tone && { tone: reply.tone };
        return [{ say, sure: sure * worth, mark: { move, reply: index }, news: ofTheirOwn(reply), ...tone }];
      });
    });
    const fresh = offers.filter(({ say }) => bareWords(say)[0] !== before.opening);
    return fresh.length ? fresh : offers;
  };

export const library: Part = libraryOf(MOVES);
