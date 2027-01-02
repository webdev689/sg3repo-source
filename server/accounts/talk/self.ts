// Answers what a player asks of the commander's own life, and what they ask next about that answer. What is so comes
// from the record (`selfOf.ts`). Where the record has nothing, and for tastes and beliefs, the replies people wrote
// are used, always from the same few for one commander, so that they never change their mind between two talks.
import { CREW } from './selfCrew.ts';
import { type Asked, type Fact, facts, settled, type Topic } from './selfFacts.ts';
import { FLIGHTS } from './selfFlights.ts';
import type { Life } from './selfOf.ts';
import { PEERS } from './selfPeers.ts';
import { WHO } from './selfWho.ts';
import { followOf } from './follow.ts';
import { asReply, bareWords, shares } from './library.ts';
import { MOVES, type Moves } from './moves.ts';
import { fill, holds, slotsFor, slotsOf } from './slots.ts';
import type { HeardTurn, Moment, Offer, Part, Reply } from './types.ts';
import { tonesOf, voice } from './voice.ts';

export const TOPICS: Readonly<Record<string, Topic>> = { ...CREW, ...FLIGHTS, ...PEERS, ...WHO };

/** What stays off an open channel whole: losses, who gets on with whom, this player, and money. */
const PRIVATE =
  /^self\.(?:lost_|left_behind|save_one|crew_hurt|rival|friend|mentor|trainee|opinion_of|gossip|us|money)/;
const OFF_AIR = [
  'Not on the open channel. Ask me in private and I will tell you.',
  'I keep crew names off the air. Ask me somewhere quieter.',
  'That one is for a private channel.',
];

/** As `library.ts` has them: how many of the likeliest moves are answered, and how likely each must be. */
const MOVES_TRIED = 5;
const NEAR = 0.3;
/** How many of a move's written replies one commander keeps as their own: one, where two would contradict. */
const KEPT = 3;
const KEPT_ONE = new Set(['self.favorite_color', 'self.hated_enemy']);
/** Openers of small talk that the record answers better than a written reply does. */
const SAME_AS: Readonly<Record<string, string>> = {
  'hello.didtoday': 'self.today',
  'hello.doing': 'self.doing_now',
};
/** A question about the line before is surely that. */
const SURE_NEXT = 0.95;
const STALE = 2 * 3_600_000;

/** What the game's chat holds, and what somebody says in one breath. */
const fits = (say: string) =>
  say.length <= 190 &&
  sentences(say).length <= 3 &&
  sentences(say).every((sentence) => sentence.split(/\s+/).length <= 14);
const sentences = (say: string) => say.split(/[.?!]+["']?(?:\s|$)/).filter((sentence) => sentence.trim());
const same = (text: string) => bareWords(text).join(' ');

/** Everything they know of a subject, if it is one the record can answer. In the open, nobody is named. */
function factsOf(move: string, life: Life, moment: Moment): Fact[] {
  const known = facts(TOPICS[move]?.(life, moment) ?? []);
  if (!life.open || !known.length) return known;
  const off: Fact[] = [
    { to: 'lead', ways: OFF_AIR },
    {
      to: 'why',
      ways: ['They did not sign on to be talked about by strangers.', 'Names carry a long way on an open channel.'],
    },
  ];
  if (PRIVATE.test(move)) return off;
  const names = [...life.crew, ...life.lost, ...(life.peers ?? [])].map(({ name }) => name);
  const named = [...names, ...life.flights.flatMap((one) => [one.sent, one.hurt, one.left, one.lost, ...one.with])];
  const clean = known.flatMap(({ to, ways }) => {
    const left = ways.filter((way) => !named.some((name) => name && way.includes(name)));
    return left.length ? [{ to, ways: left }] : [];
  });
  return clean.some(({ to }) => to === 'lead') ? clean : off;
}

/** The ways to say a fact that were not used in this talk. */
function fresh(ways: readonly string[], { past, ask }: Moment) {
  const said = new Set(past.filter(({ by }) => by === 'me').map(({ text }) => same(text)));
  const open = ways.map((way) => way.charAt(0).toUpperCase() + way.slice(1)).filter(fits);
  return open.filter((way) => !said.has(same(voice(way, ask.self))));
}

/** What a move asks of their life, by the name its facts have. */
const subject = (move: string) => SAME_AS[move] ?? move;

const offers = (ways: readonly string[], move: string, sure: number): Offer[] =>
  ways.map((say) => ({ say, sure, mark: { move }, news: true }));

/** The answer to a question about their life. Asked again, they go on to what they have not told yet. */
function answer(move: string, sure: number, life: Life, moment: Moment): Offer[] {
  const rows = factsOf(subject(move), life, moment);
  if (!rows.some(({ to }) => to === 'lead')) return [];
  for (const { to, ways } of rows) {
    if (to === 'yours') continue;
    const left = fresh(ways, moment);
    if (left.length) return offers(left, move, sure);
  }
  const first = rows[0]!.ways[0]!;
  const again = fresh([`Same as I told you. ${first}`, `Still the same answer. ${first}`], moment);
  return offers(again.length ? again : [first], move, sure);
}

/** The written replies as this commander would choose them: what suits them best first, and the same on any day. */
function keptOf(move: string, moves: Moves, moment: Moment) {
  const { ask } = moment;
  const holding = holds(ask);
  const tones = tonesOf({ ...ask.self, mood: '' });
  const slots = slotsOf(moment, 'self');
  return (moves.get(move)?.replies ?? [])
    .map(asReply)
    .flatMap((reply, index) => {
      const say = reply.if?.some((need) => !holding.has(need))
        ? undefined
        : fill(reply.say, slotsFor(reply.if, slots, ask));
      return say ? [{ reply, index, say, suits: suits(reply, index) }] : [];
    })
    .toSorted((a, b) => b.suits - a.suits);
  function suits({ tone }: Reply, index: number) {
    return (tone ? tones[tone] : 0.5) + settled(ask.self.id, `${move} ${index}`, 1000) / 1000;
  }
}

function belief(move: string, sure: number, moves: Moves, moment: Moment): Offer[] {
  const all = keptOf(move, moves, moment);
  const own = KEPT_ONE.has(move) ? 1 : KEPT;
  const kept = all.slice(0, own);
  const says = (rows: typeof all) =>
    fresh(
      rows.map(({ say }) => say),
      moment,
    );
  // Their own few come first. Asked again and again, they go on to the next that suits them, if it may stand beside.
  const ways = [says(kept), own > 1 ? says(all).slice(0, 1) : [], kept.slice(0, 1).map(({ say }) => say)];
  return offers(ways.find((some) => some.length) ?? [], move, sure).map((offer) => {
    const tone = all.find(({ say }) => say === offer.say)?.reply.tone;
    return tone ? { ...offer, tone } : offer;
  });
}

const SOFT = String.raw`(?:(?:ok(?:ay)?|but|and|so|hm+|huh|lol|haha|oh|wait|well|damn|wow|nice|cool|yeah|sorry) )*`;
const next = (...ways: string[]) =>
  new RegExp(`^${SOFT}(?:${ways.join('|')})(?: (?:though|tho|then|tbh|lol|exactly|again))*$`);
const THAT = '(?:that|it|this|they|them|he|she|him|her|those|these)';
/** What a player asks about the line just said, by the fact that answers it. It names nothing new, or it is no such. */
const NEXT: readonly (readonly [Asked, RegExp])[] = [
  [
    'why',
    next(
      'why',
      `why (?:is |was )?(?:not|so|${THAT})(?: one)?`,
      "why (?!are|do|did|does|is|was|were|would|will|can|have|has|should|you|don't|dont|cant|wont).{2,16}",
      'how come',
      'what for',
      `what makes (?:${THAT}|that one|you say that)(?: .{1,24})?`,
      "what's so (?:good|special) about .{2,16}",
    ),
  ],
  [
    'when',
    next(
      'when',
      `when (?:was|did|were) ${THAT}(?: .{2,16})?`,
      `how long ago(?: was ${THAT})?`,
      `was ${THAT} (?:recent|today|lately)`,
    ),
  ],
  ['where', next('where', `where (?:was|did|were) ${THAT}(?: .{2,16})?`, `(?:what|which) planet(?: was ${THAT})?`)],
  [
    'who',
    next(
      'who',
      'who else',
      'who (?:was|were|went|else|flew|came|else was|did you have) (?:there|with (?:you|them)|along)(?: when .{2,20})?',
      'with who(?:m)?',
      'on your own',
      'were you alone',
    ),
  ],
  [
    'how',
    next(
      'how',
      `how (?:did|was|were|are|is) ${THAT}(?: .{2,16})?`,
      `what happened(?: (?:there|then|exactly|to ${THAT}))?`,
      "how's that",
      'what went wrong',
      'did you win',
      'how bad',
      `(?:is|are) ${THAT} (?:ok|okay|alright|all right)(?: now)?`,
      `does ${THAT} (?:get easier|ease|pass)`,
      `how do you (?:deal|cope)(?: with ${THAT})?`,
    ),
  ],
  [
    'more',
    next(
      'more',
      'and',
      'go on',
      'like what',
      '(?:what|anything|who) else',
      `tell me(?: more)?(?: about ${THAT})?`,
      `what(?: is|'s|s| are|'re) (?:${THAT}|that one)(?: like)?`,
      'keep going',
      'continue',
    ),
  ],
];
const plain = (clean: string) =>
  clean
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Their last line, where it told of their own life and can still be asked about. */
function lastTold({ past, ask }: Moment): { index: number; turn: HeardTurn; move: string } | undefined {
  const index = past.findLastIndex(({ by }) => by === 'me');
  const turn = past[index];
  const move = turn?.mark && subject(turn.mark.move);
  const answered = past.slice(index + 1).filter(({ by }) => by === 'you').length;
  if (!turn || !move?.startsWith('self.') || answered > 1 || ask.scene.now - turn.at > STALE) return undefined;
  return turn.mark!.reply === undefined ? { index, turn, move } : undefined;
}

/** What they say to a question about what they just told. */
function onwards(life: Life, moves: Moves, moment: Moment): readonly Offer[] {
  const last = lastTold(moment);
  if (!last) return [];
  const { index, turn, move } = last;
  // What they told may have been about somebody the earlier line named, and that line finds them again.
  const before = moment.past.slice(0, index).findLast(({ by }) => by === 'you');
  const then = before ? { ...moment, heard: before.heard } : moment;
  const rows = factsOf(move, life, then);
  const line = plain(moment.heard.clean);
  if (!rows.length) return keptAgain(turn, index, move, moves, moment);
  const asked = NEXT.find(([, pattern]) => pattern.test(line))?.[0];
  if (!asked) {
    const yours = turn.text.trim().endsWith('?') && !moment.heard.questions.length;
    return offers(yours ? fresh(rows.find(({ to }) => to === 'yours')?.ways ?? [], moment) : [], move, 0.6);
  }
  const wanted = [
    ...rows.filter(({ to }) => to === asked),
    ...(asked === 'more' ? rows.filter(({ to }) => to === 'why') : []),
  ];
  // What only says over what the last line held comes after what does not.
  const told = bareWords(turn.text);
  const left = wanted.map(({ ways }) => fresh(ways, moment)).filter((ways) => ways.length);
  const newer = left.map((ways) =>
    ways.filter((way) => shares(bareWords(way), told) < 2 && !same(turn.text).includes(same(way))),
  );
  const best = newer.find((ways) => ways.length) ?? left[0];
  if (best) return offers(best, move, SURE_NEXT);
  return asked === 'more'
    ? offers(fresh(['That is most of it.', 'Nothing more that would interest you.'], moment), move, SURE_NEXT)
    : [];
}

/** A written reply of theirs has its own why, yes and no, which `follow.ts` says once it knows which reply it was. */
function keptAgain(turn: HeardTurn, index: number, move: string, moves: Moves, moment: Moment): readonly Offer[] {
  const reply = (moves.get(move)?.replies ?? []).findIndex((one) => {
    const say = fill(asReply(one).say, slotsFor(asReply(one).if, slotsOf(moment, 'self'), moment.ask));
    return say && same(voice(say, moment.ask.self)) === same(turn.text);
  });
  if (reply < 0) return [];
  return followOf(moves)({ ...moment, past: moment.past.with(index, { ...turn, mark: { move, reply } }) });
}

export const selfWith =
  (moves: Moves): Part =>
  (moment) => {
    const life: Life = moment.ask.self;
    const surest = moment.reads[0]?.sure ?? 0;
    const mine = moment.reads
      .slice(0, MOVES_TRIED)
      .filter(({ move, sure }) => subject(move).startsWith('self.') && sure >= NEAR * surest);
    return [
      ...onwards(life, moves, moment),
      ...mine.flatMap(({ move, sure }) =>
        TOPICS[subject(move)] ? answer(move, sure, life, moment) : belief(move, sure, moves, moment),
      ),
    ];
  };

export const self: Part = selfWith(MOVES);
