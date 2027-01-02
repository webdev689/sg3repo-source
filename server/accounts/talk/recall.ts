// What was said before in this talk, for when a player asks for it: the day, the number, the name, the thing they
// lost, the three jobs, where they were, what the commander answered. It comes from the talk's own lines, in its
// latest version where something was put right. Where they never said it, the commander says so.
import { type Answerer, type Asked, asksIn, type Found, LISTENING, NEVER_ASKS, NOT_SAID } from './recallAsk.ts';
import { type Memory, piecesOf, plain, remember, saidBack, sentence } from './recallFind.ts';
import {
  claimOf,
  feelingOf,
  firstVersion,
  isTold,
  listOf,
  mineOf,
  nthSaid,
  reasonOf,
  saidOf,
  sameAgain,
  short,
  whereWere,
} from './recallLines.ts';
import {
  isOf,
  jobOf,
  kindAsked,
  nearest,
  objectOf,
  repliedKind,
  roleOf,
  tradeOf,
  whereOf,
  wishOf,
} from './recallThings.ts';
import {
  ageOf,
  CHEAPER,
  choiceOf,
  comparedOf,
  countOf,
  DEARER,
  moneyOf,
  nameOf,
  sideOf,
  sizeOf,
  spanOf,
  whenOf,
  whoIs,
} from './recallValues.ts';
import type { Moment, Offer, Part } from './types.ts';

type Topic = readonly [move: string, is: RegExp, answer: Answerer];

/** The first of several ways that has an answer. */
const either =
  (...ways: readonly Answerer[]): Answerer =>
  (asked, memory, moment) => {
    const found = ways.map((way) => way(asked, memory, moment)).filter((one) => one !== undefined);
    return found.find(({ sure }) => sure >= 0.7) ?? found.toSorted((a, b) => b.sure - a.sure)[0];
  };

const ONES = String.raw`(?:which|what) (?:one|did i (?:pick|choose|go for|go with|decide|settle))`;

const TOPICS: readonly Topic[] = [
  [
    'recall.where_were_we',
    /\bwhere (?:were|was) (?:we|i)$|\bwhere did (?:we|i) (?:leave|stop|get to)|\bwhat (?:was i|were we) (?:just )?(?:saying|talking|telling|on about)/,
    whereWere,
  ],
  [
    'recall.first',
    /\b(?:first|last) (?:thing|question)\b.*\b(?:i|you)\b|\bwhat did i (?:ask|say)(?: you)? first\b/,
    nthSaid,
  ],
  ['recall.same', /\bsame (?:name|one|person|answer|soldier)\b/, sameAgain],
  ['recall.first', /\b(?:first|original|old) (?:version|plan|idea|split|setup|order)\b/, firstVersion],
  [
    'recall.pretend',
    /\bpretend|\bclaim(?:ed|ing)? to be\b|\b(?:acting|playing) as\b|\bmeant to be\b|\bsupposed to be\b|\bwhat was i(?: at first| originally)?$/,
    claimOf,
  ],
  [
    'recall.mine',
    /\b(?:did|have) you (?:just |really )?(?:say|tell|call|pick|answer|want|choose|suggest|recommend|name|said)\b|\byou (?:just )?(?:said|told|picked|called|answered|wanted|suggested|recommended)\b|\byour (?:first )?answer\b/,
    mineOf,
  ],
  ['recall.mine', /^(?!.*\b(?:i|my|me)\b).*\byour\b/, mineOf],
  [
    'recall.list',
    /\b(?:what|which|list|name|remember|remind)\b.*\b(?:\d+|two|three|four|five|six|all the) (?:\w+ )?(?:things?|jobs?|words?|items?|stuff|errands?|chores?|stops?)\b|\bwhat (?:else )?(?:did|do|was it|had)\b.*\b(?:need|have|had|got) to (?:do|get|buy|sort|pick up|bring)(?: (?:today|tomorrow|tonight|next|first|there|this \w+|on \w+))?$|\b(?:shopping|to do) list\b|\blist (?:it|them|that|those)\b(?!.*\b(?:got|you)\b)/,
    listOf,
  ],
  ['recall.number', /\bhow many\b/, countOf],
  ['recall.number', /\bhow long\b/, spanOf],
  ['recall.which', new RegExp(`${DEARER.source}|${CHEAPER.source}`), comparedOf],
  ['recall.number', /\bhow (?:far|tall|big|cold|hot|heavy|deep|fast|high|wide|warm)\b/, sizeOf],
  ['recall.number', /\bhow much\b|\bwhat did .*\bcost\b|\bwhat was the price\b/, moneyOf],
  ['recall.number', /\bhow old\b|\bwhat age\b/, ageOf],
  ['recall.when', /\b(?:what|which) (?:is the |was the )?(?:day|date|month)\b/, whenOf('day')],
  ['recall.when', /\bwhat (?:is the |was the )?time\b/, whenOf('time')],
  ['recall.when', /\bwhen\b(?! you)/, whenOf('both')],
  [
    'recall.who_is',
    /\bwho (?:is |was )?(?:\w+ ){1,2}(?:is|was)$|^(?:so |and |ok |wait )*who (?:is|was) (?!it|that|this|first|next|he|she|the|my)\w+$/,
    either(whoIs, nameOf),
  ],
  ['recall.name', /\b(?:called|named|name|names)\b|\bwhat did i call\b/, nameOf],
  ['recall.which', /\b(?:which|what) (?:one|side|faction|team) am i\b|\bwho do i fight for\b/, sideOf],
  ['recall.what', /\bwrong with me\b|\bhow (?:am|was|did) i (?:.* )?(?:feel|feeling)\b/, feelingOf],
  ['recall.why', /\bwhy (?:did|do|was|were|am|is|are|i|my)\b|\bwhat was the reason\b/, reasonOf],
  ['recall.where', /\bwhere\b|\bwhat (?:city|town|country|place)\b/, whereOf],
  ['recall.what', /\b(?:what|which) (?:kind|sort|type) of\b/, wishOf],
  ['recall.which', new RegExp(ONES), either(choiceOf('you'), nearest)],
  ['recall.name', /\bwho\b/, nameOf],
  ['recall.what', /\bwhat (?:is|was) my job\b|\bfor (?:work|a living)$|\bmy job (?:is|was)$/, jobOf],
  [
    'recall.what',
    /\b(?:what|which) (?!(?:else|all|exactly|time|i|he|she|we|they|you|my|the|did|do|does|is|was|are|were|have|has|had|am|will) )\w+ (?:did|do|does|is|was|are|were|am|i|we|he|she|they|my|our|had|have|has)\b/,
    either(kindAsked, repliedKind, isOf, objectOf),
  ],
  [
    'recall.what',
    /\b(?:what|which) (?:\w+ )?(?:color|language|instrument|job|season|pet|animal|planet|faction|side|union|food|dish|drink|gun|weapon|vehicle|enemy|mission|city|town|country|room|platform|floor|level|page|number|bus|gate|seat|size|flavor|brand|part|chapter|episode)\b/,
    either(kindAsked, objectOf),
  ],
  ['recall.what', /\bwhat (?:is|was) (?:he|she|it)\b/, either(roleOf, objectOf, saidOf)],
  ['recall.what', /\bwhat\b.*\b(?:happen|happened|going on|up with)\b/, saidOf],
  ['recall.what', /\bwhat (?:is|was|were|are) (?:the|my|our|his|her)\b/, either(isOf, objectOf, saidOf)],
  ['recall.what', /\bwhat (?:does|do|did) (?:\w+ )+do$/, either(tradeOf, objectOf, saidOf)],
  ['recall.what', /\bwhat\b/, either(objectOf, saidOf)],
];

/** What they answer where the talk does not have it, for a question that says it must. */
const NEVER = [
  'You never said.',
  'Not to me. You have not told me that yet.',
  'No, that is the first I hear of it.',
  'You have not said. Tell me now and I will keep it.',
];

const ONLY_THEIRS =
  /\bhow old am i\b|\b(?:what|which|who|how old) .*\bmy (?:\w+ )?(?:mom|mum|dad|brother|sister|son|daughter|wife|husband|partner|boyfriend|girlfriend|friend|boss|teacher|cousin|uncle|aunt|gran|nan|grandad|kid|baby|dog|cat|pet|car|house|real name)s?\b/;

/** What they answer where it was said, or may have been, and they do not have it. */
const LOST = [
  'That one got past me. What was it?',
  'I do not have it. Tell me again and I will.',
  'Not sure. I would rather ask than guess.',
];

/** What they answer where they only think they have it. */
const UNSURE = (say: string) => [
  `I think it was ${say}. Do not swear by it.`,
  `${sentence(say)}, if I heard you right.`,
];

const SURE = 0.62;

/** An answer in a few ways, for whoever chooses between them. */
function ways(say: string, whole: boolean, asked: Asked, listening: boolean): string[] {
  const end = (text: string) => (/[.?!]["”]?$/.test(text) ? text : `${text}.`);
  const own = end(sentence(say));
  if (listening) return [`I was. ${own}`, `Every word. ${own}`];
  if (whole || !asked.plainly) return [own];
  return [own, end(`You said ${say}`), end(`${sentence(say)}, you said`)];
}

const TOLD =
  /^(?:(?:so|ok|but|wait|hey|and|by the way) )*(?:did|have|had) i (?:ever |already |even )?(?:say|said|tell|told|mention|mentioned|give|gave|given)\b/;

/** Whether they said it at all: no, or yes and what it was. */
export function told(found: Found | undefined): Found {
  if (!found || found.sure < 0.72) return { say: '', sure: 0.82, never: true };
  const own = sentence(found.say);
  return { say: `You did. ${own}`, sure: found.sure, whole: true };
}

export const recall: Part = (moment) => {
  const memory = remember(moment.past);
  const asks = asksIn(moment, memory);
  const listening = asks.some(({ line }) => LISTENING.test(line));
  const offers = (says: readonly string[], sure: number, move: string): Offer[] =>
    says.filter((say) => say.length <= 190).map((say) => ({ say, sure, mark: { move } }));

  if (SAY_BACK.test(asks.map(({ line }) => line).join(' '))) return sayBack(moment, offers);
  if (listening && asks.length === 1) return heardYou(moment, memory, offers);
  const found = asks.flatMap((asked) => {
    const yes = TOLD.test(asked.line);
    const topic = TOPICS.find(([, shape]) => shape.test(asked.line));
    if (!topic && !yes) return [];
    if (NEVER_ASKS.test(asked.line)) return [];
    if (!asked.plainly && (NOT_SAID.test(asked.line) || /\b(?:you|your)\b/.test(asked.line))) return [];
    const [move, , answer] = topic ?? (['recall.did_i_say', /./, saidOf] as const);
    const got = answer(asked, memory, moment);
    return [{ asked, move: yes ? 'recall.did_i_say' : move, found: yes ? told(got) : got }];
  });
  const got = found.flatMap((one) =>
    one.found && one.found.sure > 0 && !one.found.never ? [{ ...one, found: one.found }] : [],
  );
  const good = got.filter((one) => one.found.sure >= SURE);
  const right = good.length ? good : got;
  if (right.length) {
    const { asked, move } = right[0]!;
    const whole = right.some((one) => one.found.whole);
    const says = [...new Set(right.map((one) => (whole ? sentence(one.found.say) : one.found.say)))];
    const say = says
      .filter((one) => !says.some((other) => other !== one && other.includes(one)))
      .join(whole ? '. ' : ', and ');
    const sure = Math.min(...right.map((one) => one.found.sure));
    if (sure < SURE && !whole) return offers(UNSURE(say), sure, move);
    // Two things asked and one of them known: it is told, and the other owned to.
    if (right.length < found.length) return offers([`${sentence(say)}. The other one got past me.`], sure * 0.85, move);
    return offers(ways(say, whole, asked, listening), sure, move);
  }
  const [first] = found;
  if (!first) return [];
  const { asked, move } = first;
  if (first.found?.never) return offers(NEVER, first.found.sure, move);
  // "what color is my car": only they can know, and they never told.
  if (ONLY_THEIRS.test(asked.line) || (asked.plainly && /\bi (?:\w+ )?(?:say|said|tell|told|mention)/.test(asked.line)))
    return offers(NEVER, 0.6, move);
  return asked.plainly && /\b(?:i|my|me)\b/.test(asked.line) && !/\b(?:job|plan)\b/.test(asked.line)
    ? offers(LOST, 0.35, move)
    : [];
};

/** "got that?" and "were you listening" alone: what they last told, said back. */
function heardYou(
  moment: Moment,
  memory: Memory,
  offers: (says: readonly string[], sure: number, move: string) => Offer[],
): Offer[] {
  const here = piecesOf({ by: 'you', heard: moment.heard }, moment.past.length);
  const fresh = here.filter((piece) => !piece.asks && !LISTENING.test(plain(piece.words)) && isTold(piece));
  const piece =
    fresh[0] ?? memory.pieces.findLast((one) => one.by === 'you' && !one.asks && isTold(one) && one.words.length > 4);
  if (!piece || !short(piece)) return [];
  const say = sentence(saidBack(piece));
  return offers([`Got it. ${say}.`, `I was listening. ${say}.`], 0.85, 'recall.listening');
}

const SAY_BACK = /\b(?:say|repeat|read) (?:it|that|this) back\b/;

/** "you on the breaker, i do gates. say it back": the rest of the same line, turned round. */
function sayBack({ heard }: Moment, offers: (says: readonly string[], sure: number, move: string) => Offer[]): Offer[] {
  const rest = piecesOf({ by: 'you', heard }, 0).filter(
    ({ words, asks }) => !asks && words.length > 3 && !SAY_BACK.test(plain(words)),
  );
  const say = rest.map((piece) => sentence(saidBack(piece))).join('. ');
  return say ? offers([`${say}.`], 0.85, 'recall.say_back') : [];
}
