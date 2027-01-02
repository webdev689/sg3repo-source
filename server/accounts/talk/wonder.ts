// Curiosity. Once it is known who did what to what, a commander asks for the piece that was left out, or says something
// of that very thing: "my uncle sold his boat" leaves open why he did, what he got for it and whether he misses it. At
// a lull they come back to something the player told them before.
import { roll } from '../commandTemper.ts';
import { asReply, bareWords } from './library.ts';
import { MOVES, type Moves } from './moves.ts';
import { reactions } from './react.ts';
import { fill, slotsOf, slotsOfClause, type Slots } from './slots.ts';
import type { Clause, Heard, HeardTurn, Moment, Offer, Part, Wonder } from './types.ts';

type When = 'past' | 'now' | 'ahead';

/** Small words that make another verb of the one they go with: "broke up", "gave it away". */
const PARTICLES = new Set('up out off down on over away back in through around along apart'.split(' '));
/** Verbs that say so little that what they are about says more. */
const PLAIN = new Set('have get go do make take want need see find come put use bring keep like love give'.split(' '));
/** Verbs for saying and thinking, which are about what comes after them. */
const WRAPS = new Set('think guess hope wish bet say know hear believe suppose reckon mean swear tell ask'.split(' '));

/** A word as the library writes it in the name of a move. */
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '_');

function particleOf({ verb }: Clause, { words }: Heard): string | undefined {
  const spot = words.findIndex(({ lemma, tag }) => tag === 'verb' && lemma === verb);
  return spot < 0 ? undefined : words.slice(spot + 1, spot + 3).find(({ word }) => PARTICLES.has(word))?.word;
}

/** What the library may know about one thing said, what says most of it first: what somebody did (`deeds`), how
 *  somebody or something is (`states`), and what it is about (`things`). */
export function keysOf(clause: Clause, heard: Heard): string[] {
  const { subject, verb, object, is, rest } = clause;
  const does = verb && verb !== 'be' && !WRAPS.has(verb) ? verb : undefined;
  const particle = does && particleOf(clause, heard);
  const things = [
    object?.head,
    ...rest.map(({ head }) => head),
    typeof subject === 'object' ? subject.head : undefined,
  ];
  const about = things.flatMap((head) => (head ? [`things.${slug(head)}`] : []));
  const deed = does ? [`deeds.${slug(does)}`] : [];
  return [
    ...(particle ? [`${deed[0]}_${particle}`] : []),
    ...(does && object ? [`${deed[0]}_${slug(object.head)}`] : []),
    ...(is ? [`states.${slug(is)}`, `states.${slug(is.split(' ').at(-1)!)}`] : []),
    ...(PLAIN.has(does ?? '') ? [...about, ...deed] : [...deed, ...about]),
  ];
}

const AHEAD = /\b(?:(?:have|has|need|needs|got|want|wants|going|about|supposed|plan|planning) to|will|tomorrow|next)\b/;
const DAY = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|tonight|weekend)\b/;

/** When something said is: what goes on now and has a day to come is still ahead. */
export function thenOf({ when, verb }: Clause, { clean }: Heard): When {
  if (when !== 'now') return when === 'past' && verb === 'be' && /\b(?:have|has) been\b/.test(clean) ? 'now' : when;
  return AHEAD.test(clean) || (verb !== 'be' && DAY.test(clean)) ? 'ahead' : 'now';
}

/** What a line has already said of when, where, who, why and how many. */
const SAID: Readonly<Record<NonNullable<Wonder['gap']>, (heard: Heard, clause: Clause) => boolean>> = {
  when: ({ entities }) => entities.some(({ kind }) => /^(?:day|time|date)$/.test(kind)),
  long: ({ entities }) => entities.some(({ kind }) => kind === 'span'),
  where: ({ entities }) => entities.some(({ kind }) => kind === 'place' || kind === 'planet'),
  who: ({ entities }, { subject }) => entities.some((one) => one.kind === 'person' && one !== subject),
  why: ({ clean }) => /\b(?:because|cause|cos|since|due to|thanks to|so that|in case)\b/.test(clean),
  many: ({ entities }) => entities.some(({ kind }) => kind === 'number' || kind === 'money'),
  name: ({ entities }) => entities.some(({ named }) => named),
};

/** How sure a commander is who asks about the very thing, or about something that only comes up in it. */
const SURE = 0.58;
const ASIDE = 0.48;
/** What is left of that for anything but the last thing said, and for something from before. */
const EARLIER = 0.92;
const BEFORE = 0.8;
/** How much of a talk one thing may fill. */
const ENOUGH = 2;
/** Lines that want something else than interest: whoever goes, orders, asks or insults wants that seen to. */
const ELSE = ['bye', 'away', 'back', 'order', 'hostile', 'sorry', 'come', 'tell', 'agree', 'refuse', 'fix'];

const told = (clause: Clause) =>
  clause.subject !== 'me' && Boolean(clause.subject ?? clause.object) && !WRAPS.has(clause.verb ?? '');
const fits = (ask: Wonder, clause: Clause, when: When, mine: boolean) =>
  (!ask.of || ask.of === (mine ? 'you' : 'other')) &&
  (!ask.then || ask.then.split(' ').includes(when)) &&
  Boolean(ask.not) === clause.not &&
  (!ask.with || ask.with.split(' ').includes(clause.verb ?? ''));

export const wonderOf =
  (moves: Moves, leads = true): Part =>
  (moment) => {
    const { heard, past, ask, sense } = moment;
    if (heard.questions.length || heard.corrects) return [];
    const mine = past.filter(({ by }) => by === 'me');
    const replies = new Set(mine.map(({ mark }) => `${mark?.move} ${mark?.reply}`));
    const words = new Set(mine.map(({ text }) => bareWords(text).join(' ')));
    const asked = (text: string | undefined) => text?.trim().endsWith('?') ?? false;
    /** Two questions in a row are enough for anybody. */
    const quiet = asked(mine.at(-1)?.text) && asked(mine.at(-2)?.text);
    const wants = Object.entries(sense?.wants ?? {});
    const other = wants.reduce((sum, [want, much]) => sum + (ELSE.includes(want) ? much : 0), 0);

    const about = (clause: Clause, line: Heard, slots: Slots, sure: number): Offer[] => {
      const when = thenOf(clause, line);
      const own = typeof clause.subject !== 'object';
      const names = keysOf(clause, line).filter((key) => moves.has(key));
      return [...new Set(names)].slice(0, 2).flatMap((move, place) => {
        if (mine.filter(({ mark }) => mark?.move === move).length >= ENOUGH) return [];
        return moves.get(move)!.replies.flatMap((reply, index): Offer[] => {
          const wonder = asReply(reply) as Wonder;
          if (replies.has(`${move} ${index}`) || !fits(wonder, clause, when, own)) return [];
          if (wonder.gap && SAID[wonder.gap](line, clause)) return [];
          if (quiet && wonder.say.includes('?')) return [];
          const say = fill(wonder.say, slots);
          if (!say || words.has(bareWords(say).join(' '))) return [];
          const close = move.startsWith('things.') ? ASIDE : SURE;
          const tone = wonder.tone && { tone: wonder.tone };
          return [
            { say, sure: sure * close * (place ? EARLIER : 1), mark: { move, reply: index }, news: true, ...tone },
          ];
        });
      });
    };
    /** Everything there is to ask about what a line tells. */
    const all = (line: Heard, before: readonly HeardTurn[], sure: number): Offer[] => {
      const known = slotsOf({ ask, heard: line, past: before }, '').who;
      const clauses = line.clauses.filter(told);
      return clauses.flatMap((clause, place) =>
        about(clause, line, slotsOfClause(clause, line, known), sure * (place === clauses.length - 1 ? 1 : EARLIER)),
      );
    };

    const here = all(heard, past, 1 - other);
    if (here.length) return leads ? led(here, moment) : here;
    // Nothing in a line like "yeah" or "idk": something they told before is worth coming back to.
    if (heard.clauses.some(told) || heard.words.length > SHORT || other > 0.3) return [];
    for (let back = past.length - 1; back >= 0; back--) {
      const turn = past[back]!;
      if (turn.by !== 'you' || turn.heard.questions.length) continue;
      const asks = all(turn.heard, past.slice(0, back), BEFORE).filter(({ say }) => say.includes('?'));
      if (asks.length) return asks;
    }
    return [];
  };
const SHORT = 4;

/** The longest few words of sympathy or joy that go before a question, and how often they do. */
const LEAD = 34;
const LEADS = 0.6;

/** What they ask, with a word first for how it is: "Ugh, no. What made him sell it?" */
function led(offers: readonly Offer[], { ask, past, ...moment }: Moment): readonly Offer[] {
  const [first] = reactions({ ask, past, ...moment });
  const said = new Set(past.map(({ text }) => bareWords(text).slice(0, 3).join(' ')));
  const leads = (MOVES.get(first?.move ?? '')?.replies ?? [])
    .map(asReply)
    .filter(
      ({ say, if: needs, about }) =>
        say.length <= LEAD &&
        !/[?{]/.test(say) &&
        !needs?.length &&
        !about &&
        !said.has(bareWords(say).slice(0, 3).join(' ')),
    );
  if (!leads.length) return offers;
  return offers.map((offer, index) => {
    const rolled = roll(ask.seed + index * 104729);
    if (!offer.say.includes('?') || (rolled % 1000) / 1000 > LEADS) return offer;
    return { ...offer, say: `${leads[rolled % leads.length]!.say} ${offer.say}` };
  });
}

export const wonder: Part = wonderOf(MOVES);
