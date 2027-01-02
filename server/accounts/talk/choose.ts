// The best of everything the parts offer. What surely answers the line comes first. Among answers about as sure, it is
// the one that tells the player something new, suits the commander's temper and was not said lately.
import { roll } from '../commandTemper.ts';
import { bareWords, shares } from './library.ts';
import { MOVES } from './moves.ts';
import type { Moment, Offer } from './types.ts';
import { tonesOf } from './voice.ts';

/** How much less sure an answer may be and still be as good as the surest. */
const AS_SURE = 0.1;
/** How many of their own last lines a commander tries not to repeat. */
const LATELY = 6;
/** What each of these is worth beside how sure an answer is. */
const WORTH = { news: 0.04, tone: 0.06, lately: 0.04, asksAgain: 0.06, luck: 0.05 };

const asks = (text: string) => text.includes('?');

/** A reply from the library gives way where the part that answers its move has something to say. */
const known = (offers: readonly Offer[]) => {
  const parts = new Set(offers.filter(({ mark }) => mark.reply === undefined).map(({ mark }) => mark.move));
  return offers.filter(({ mark }) => mark.reply === undefined || !parts.has(mark.move));
};

/** Where somebody may be in danger, nothing is said but what to do about it. */
const urgent = (offers: readonly Offer[], [first]: Moment['reads']) => {
  const these = MOVES.get(first?.move ?? '')?.urgent ? offers.filter(({ mark }) => mark.move === first!.move) : [];
  return these.length ? these : offers;
};

export function choose(all: readonly Offer[], moment: Moment): Offer {
  const offers = urgent(known(all), moment.reads);
  const surest = Math.max(0, ...offers.map(({ sure }) => sure));
  const { self, seed } = moment.ask;
  const tones = tonesOf(self);
  const mine = moment.past.filter((turn) => turn.by === 'me').slice(-LATELY);
  const lately = mine.flatMap(({ text }) => bareWords(text));
  const asked = asks(mine.at(-1)?.text ?? '');
  const score = ({ say, sure, tone, news }: Offer, index: number) =>
    sure +
    (news ? WORTH.news : 0) +
    WORTH.tone * (tone ? tones[tone] : 0.5) -
    WORTH.lately * Math.min(2, shares(bareWords(say), lately)) -
    (asked && asks(say) ? WORTH.asksAgain : 0) +
    WORTH.luck * ((roll(seed + index * 7919) % 1000) / 1000);
  let best: { offer: Offer; score: number } | undefined;
  for (const [index, offer] of offers.entries()) {
    if (offer.sure < surest - AS_SURE) continue;
    const scored = score(offer, index);
    if (!best || scored > best.score) best = { offer, score: scored };
  }
  return best!.offer;
}
