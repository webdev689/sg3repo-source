// Sums told as a story: what is still missing and how many runs that takes, what is left once some is gone, how much
// so many make, what each one's share is. What the line leaves out comes from what the player said before it.
import { sumIn } from './quizSums.ts';
import {
  capital,
  counted,
  isRounded,
  numbersIn,
  numeral,
  plainly,
  type Solved,
  type Solver,
  tidy,
} from './quizWords.ts';
import type { HeardTurn, Moment } from './types.ts';

const TIMES =
  'run|mission|game|go|round|day|week|month|year|hour|shift|time|win|match|night|drop|flight|session|trip|job';
const MONEY = 'credits?|coins?|gold|bucks?|dollars?|quid|pounds?|euros?|points?|xp|shards?|alloy';
const RATE = new RegExp(
  String.raw`(\d+(?:\.\d+)?)(?: (?:${MONEY}))? ?(?:a|an|per|each|every|for (?:each|every)|/) ?(${TIMES})\b|` +
    String.raw`\b(?:each|every|a|per|one) (${TIMES}) (?:is|pays?|gives?|gets?|makes?|earns?|i (?:get|make|earn|save))` +
    String.raw`(?: me)?(?: you)? (\d+(?:\.\d+)?)|` +
    String.raw`(\d+(?:\.\d+)?)(?: (?:${MONEY}))? (each|a go|a pop|at a time)\b`,
);
const HAVE = new RegExp(
  String.raw`\b(?:have|got|has|at|on|with|saved(?: up)?|already|holding|own|^credits|^me)\b(?: (?:like|only|` +
    String.raw`about|now|at))*` +
    String.raw` (\d+(?:\.\d+)?)(?= ?(?:$|[,.!?]|(?:${MONEY}|now|so far|saved|already|in the bank|` +
    String.raw`left|right now|of|how|what|so|need|needs|want|out)\b))`,
);
const GOAL = new RegExp(
  String.raw`\b(?:wants?|needs?|costs?|price|is|are|goal|target|sav(?:e|ing)(?: up)? for|aiming ` +
    String.raw`for|get to|reach|hit|until|` +
    String.raw`for|after|worth|takes)\b(?:(?! have | got )[^\d])*? (\d+(?:\.\d+)?)(?= ?(?:$|[,.!?]|` +
    String.raw`(?:${MONEY}|and|one|gun|for|how|what|so)\b|(?!more|other|less|people|minutes?|` +
    String.raw`hours?|days?|(?:${TIMES})s?)[a-z]+$))`,
);
const ASKS_MORE = new RegExp(
  String.raw`\bhow (?:many|much)(?: more| longer| further)?\b.*\b(?:more|left|needs?|until|till|` +
    String.raw`off|short|to go|away|is that|` +
    String.raw`would that|will (?:it|that|i)|take|do i|am i|to get|missing|${TIMES}s?)\b|\bhow ` +
    String.raw`(?:many|much) more$|\bhow many (?:more )?(?:${TIMES})e?s?$|` +
    String.raw`\bhow (?:long|far)(?: off| away| until| till| before| would| will| is| am| to| ` +
    String.raw`does)\b|\bhow many$|\bhow many (?:${TIMES})e?s? for\b|\bwhat am i (?:short|missing)|\bwhat is missing\b`,
);

interface Want {
  goal?: number;
  have?: number;
  rate?: number;
  /** What the rate goes by: a run, a week. */
  per?: string;
}

/** Money is said to the penny: "22.50". */
const priced = (value: number) => (Number.isInteger(tidy(value)) ? numeral(value) : tidy(value).toFixed(2));

const AT_RATE = new RegExp(
  String.raw`\bhow many (?:more )?(${TIMES})e?s? (?:at|of|for|paying|worth) (\d+)\b.*?\b(?:get|` +
    String.raw`make|reach|earn|afford|for|buy|have)\b\D*(\d+)\b`,
);

/** The same the other way round: "how many runs for 450 at 90 each". */
const TO_GOAL = new RegExp(
  String.raw`\bhow many (?:more )?(${TIMES})e?s? (?:for|to get|to make|until|to reach) ` +
    String.raw`(\d+)\b\D* (?:at|with|if i make) (\d+)\b`,
);

/** What one stretch of words says of a goal, what there is and what comes in. */
function wantIn(text: string): Want {
  const want: Want = {};
  const asked = AT_RATE.exec(text);
  if (asked) return { per: asked[1]!, rate: +asked[2]!, goal: +asked[3]! };
  const turned = TO_GOAL.exec(text);
  if (turned) return { per: turned[1]!, goal: +turned[2]!, rate: +turned[3]! };
  const outOf = /\b(\d+) (?:out )?of (\d+)\b/.exec(text);
  let rest = text;
  const rate = RATE.exec(rest);
  if (rate) {
    want.rate = Number(rate[1] ?? rate[4] ?? rate[5]);
    want.per = rate[2] ?? rate[3] ?? 'time';
    rest = rest.replace(rate[0], ' ');
  }
  if (outOf && +outOf[1]! < +outOf[2]!) return { ...want, have: +outOf[1]!, goal: +outOf[2]! };
  for (const piece of rest.split(/ ?[,.;:?!] ?| (?:and|but|so|if|when|cause|because|cos|while) /)) {
    const have = /\b(?:i|we|already|saved|only|got)\b|^have |^(?:credits|me) \d/.test(piece)
      ? HAVE.exec(piece)
      : undefined;
    if (have) want.have ??= Number(have[1]);
    const goal = GOAL.exec(have ? piece.replace(have[0], ' ') : piece);
    if (goal) want.goal ??= Number(goal[1]);
  }
  return want;
}

const yours = (past: readonly HeardTurn[]) => past.filter(({ by }) => by === 'you');
const REACH = 8;

/** "the thing i want is 500 and i make 90 a run, how many more". */
export const solveNeed: Solver = ({ text }, { past }) => {
  if (!ASKS_MORE.test(text) || /\b(?:clock|alarm|oclock|percent|sleep|bed|wake|get up|hours?|minutes?)\b|%/.test(text))
    return undefined;
  const want = wantIn(text);
  const isBare = want.goal === undefined && want.have === undefined && want.rate === undefined;
  if (isBare && !/\bhow (?:many|much) more\b/.test(text)) return undefined;
  for (const turn of yours(past).slice(-REACH).toReversed()) {
    const before = wantIn(plainly(turn.text));
    if (/\b(?:gun|thing|one|vest|armor|ship|case|recruit)\b/.test(text) || want.goal === undefined)
      want.goal ??= before.goal as number;
    if (/credits?|coins?|shards?|saved|points?/.test(turn.text.toLowerCase())) want.have ??= before.have as number;
    if (want.rate === undefined && before.rate !== undefined)
      Object.assign(want, { rate: before.rate, per: before.per });
  }
  const { goal, have = 0, rate, per = 'run' } = want;
  if (goal === undefined || (rate === undefined && !want.have)) return undefined;
  const move = 'quiz.need';
  const short = tidy(goal - have);
  if (short <= 0)
    return { move, says: ['None. You have enough already.', 'You are there already.'], short: 'none', value: 0 };
  // How many runs cannot be told from a goal alone, and what a mission pays is for somebody else to say.
  if (rate === undefined && new RegExp(`\\bhow many (?:more )?(?:${TIMES})e?s?\\b`).test(text)) return undefined;
  if (rate === undefined || rate <= 0)
    return {
      ...{
        move,
        short: `${numeral(short)} more`,
        value: short,
        work: `${numeral(goal)} less the ${numeral(have)} you have.`,
      },
      says: [`${capital(numeral(short))} more.`, `You are ${numeral(short)} short.`],
    };
  const runs = Math.ceil(short / rate);
  const many =
    per === 'time'
      ? numeral(runs)
      : counted(runs, per, per === 'go' ? 'goes' : per.endsWith('tch') ? `${per}es` : `${per}s`);
  const over = runs * rate - short;
  const work = have
    ? `${numeral(goal)} less ${numeral(have)} is ${numeral(short)}, and ${numeral(rate)} goes into that ` +
      `${numeral(runs)} times${over ? ', rounded up' : ''}.`
    : `${numeral(runs)} times ${numeral(rate)} is ${numeral(runs * rate)}. One fewer does not get there.`;
  return {
    ...{ move, short: many, work, value: runs },
    says: have
      ? [`${capital(many)}. You are ${numeral(short)} short.`, `${capital(numeral(short))} to go, so ${many}.`]
      : [`${capital(many)}, if you start from nothing.`, `${capital(many)} from zero. Fewer if you have some put by.`],
  };
};

const ASKS_LEFT = new RegExp(
  String.raw`\b(?:how (?:many|much)|what|whats)\b.*\b(?:left|leaves?|remain(?:s|ing)?|leftover|` +
    String.raw`left over)\b|\bhow many (?:\w+ )?stay(?:ed)?\b|\bleft with\b|\b(?:what|how many|` +
    String.raw`how much)(?: [a-z]+)* (?:do|does|will|would) (?:i|` +
    String.raw`we|that|he|she|they) have (?:now|left)\b`,
);
const ONE_GONE = new RegExp(
  String.raw`\b(?:taking|take|taken|took|using|used|picked?|have|go with|going with|put) (?:that|` +
    String.raw`it|this|1|one|the \w+|a \w+)\b|^(?:ok )?that one\b`,
);
const SPENT = new RegExp(
  String.raw`\b(?:used?|using|gave|give|giving|lost|lose|spent|spend|ate|eat|sold|sell|fired|` +
    String.raw`shot|dropped?|died|break|broke|throw|gone|fill(?:ed)?|burned|burnt|threw|took|take|taking|` +
    String.raw`taken|put|went|go|goes|` +
    String.raw`paid|pay|drank|for|on|in|to|into|dmg|damage|reload|range|each)\b`,
);
const HOLDS =
  /\b(?:had|have|has|got|there is|there are|theres|start(?:ed|ing)? with|out of|from|with|given|say|bought|of|has)\b/;

/** A pile the talk spoke of: the number that stands before the word. */
function pileOf(noun: string | undefined, past: readonly HeardTurn[], least: number): number | undefined {
  for (const { text } of past.slice(-REACH * 2).toReversed()) {
    const line = plainly(text);
    const named = noun && new RegExp(String.raw`\b(\d+)(?: [a-z]+){0,2} ${noun}(?:e?s)?\b`).exec(line);
    if (named && +named[1]! >= least) return +named[1]!;
    const pile = /\b(\d+) (?:points?|credits?|kits?|slots?|boxes|places|seats|tries|lives)\b/.exec(line);
    if (!noun && pile && +pile[1]! >= least) return +pile[1]!;
  }
  return undefined;
}

/** What is left of a pile, as it is said. */
function takenOff(total: number, gone: readonly number[]): Solved {
  const taken = gone.reduce((sum, one) => sum + one, 0);
  const left = tidy(total - taken);
  if (left < 0)
    return {
      move: 'quiz.left',
      says: [`Less than nothing. You are ${numeral(-left)} over.`],
      short: `${numeral(-left)} over`,
      value: left,
    };
  const say = left === 0 ? 'nothing' : numeral(left);
  return {
    ...{ move: 'quiz.left', short: say, value: left },
    work: `${numeral(total)}, less ${gone.map(numeral).join(' and ')}.`,
    says: left === 0 ? ['Nothing. That is all of it.', 'None.'] : [`${capital(say)}.`, `That leaves ${say}.`],
  };
}

/** "say theres 6. 2 for my gate 2 for yours, what does that leave the core". */
export const solveLeft: Solver = ({ text }, { past }) => {
  if (
    !ASKS_LEFT.test(text) ||
    RATE.test(text) ||
    /\b(?:minutes?|hours?|days?|weeks?|months?|oclock|alarm|%|percent|battery|time)\b/.test(text)
  )
    return undefined;
  // "the 45 vest with 140 credits", "3 of my 20": the pile is the second of the two.
  const pair =
    /\b(\d+) (?:out )?of (?:my |the |our |those )?(\d+)\b/.exec(text) ??
    /\bbuy (?:the |a )?(\d+) [a-z ]+? with (\d+)\b/.exec(text);
  if (pair && numbersIn(text).length === 2 && +pair[1]! <= +pair[2]!) return takenOff(+pair[2]!, [+pair[1]!]);
  const told = text.replace(
    /\b(\d+) (?:for|to|on|in|at|per) (?:each|every|both)(?: 1)?(?: of)?(?: the| my| our| those)?(?: (\d+))?/g,
    (_all, a: string, b?: string) => String(+a * (b ? +b : 2)),
  );
  const numbers = numbersIn(told);
  const noun = /\bhow (?:many|much) ([a-z]+?)(?:e?s)? (?:does|do|will|would|are|is|have|left|that)\b/.exec(text)?.[1];
  const named = noun === 'box' ? 'boxe?' : noun;
  let [total, gone] = [numbers[0], numbers.slice(1)];
  const first = told.search(/\d/);
  const opens = first >= 0 && HOLDS.test(told.slice(0, first)) && !SPENT.test(told.slice(0, first));
  const kind = named && !/^(?:thing|one|that|credit)$/.test(named) ? named : undefined;
  if (numbers.length < 2 || !opens) {
    // The pile itself was named before, or else it is the big number this line begins with.
    gone = numbers.length || !ONE_GONE.test(text) ? numbers : [1];
    total = gone.length
      ? pileOf(
          kind,
          past,
          gone.reduce((sum, one) => sum + one, 0),
        )
      : undefined;
    const rest = numbers.slice(1).reduce((sum, one) => sum + one, 0);
    if (total === undefined && numbers.length > 1 && numbers[0]! >= rest)
      [total, gone] = [numbers[0], numbers.slice(1)];
  }
  if (numbers.length > 1 && !SPENT.test(told.slice(first + 1))) return undefined;
  if (total === undefined || !gone.length) return undefined;
  return takenOff(total, gone);
};

/** "adds up right?" after a split of some number of points. */
export const solveAddsUp: Solver = ({ text }, { past }) => {
  const asks = /\badds? up(?: to (\d+))?\b|\b(?:make|makes|come to|comes to|is that) (\d+)\b/.exec(text);
  // "do 4 and 6 make 10", and not "i make 65 a go"
  if (asks?.[2] && (!/^(?:so )?(?:do|does|will)\b|\bis that\b/.test(text) || ASKS_MORE.test(text))) return undefined;
  const before = asks && text.slice(0, asks.index);
  const numbers = numbersIn(before ?? '');
  if (!asks || numbers.length < 2 || sumIn(before!)) return undefined;
  const made = numbers.reduce((sum, one) => sum + one, 0);
  const given = asks[1] ?? asks[2];
  const total = given ? +given : pileOf(undefined, past, 1);
  const say = numeral(tidy(made));
  const work = `${numbers.join(' and ')} make ${say}.`;
  const shape = { move: 'quiz.check', short: say, work, value: made };
  if (total === undefined) return { ...shape, says: [`It comes to ${say}.`] };
  return {
    ...shape,
    says:
      made === total
        ? [`It does. ${capital(say)} on the nose.`]
        : [`No, it comes to ${say}. You have ${numeral(total)}.`],
  };
};

const EACH = /\b(\d+(?:\.\d+)?)(?: (\w+))?(?: \w+)? (?:each|apiece|a piece|per (?:person|head)|a pop)\b/;

/** So many of something at so much each, and how many one sum buys. */
export const solveTotal: Solver = ({ text }) => {
  if (/\b(?:percent|%|until|alarm)\b/.test(text)) return undefined;
  const move = 'quiz.total';
  const numbers = numbersIn(text);
  const done = (value: number, work: string, tail = ''): Solved => {
    const short = `${isRounded(value) ? 'about ' : ''}${/\bhours?\b/.test(text) ? numeral(value) : priced(value)}`;
    return {
      move,
      says: [`${capital(short)}${tail}.`, `That makes ${short}${tail}.`],
      short,
      value: tidy(value),
      work,
    };
  };
  const buys =
    /\bhow many\b.*\b(?:buy|afford|get|hire|fit|make)\b/.test(text) && !/\b(?:need|have to|more)\b/.test(text);
  const each =
    EACH.exec(text) ??
    /\b(?:cost|costs|are|is|at) (\d+(?:\.\d+)?)()(?: credits?)? (?:each|a go|a pop|for one|for 1)\b/.exec(text) ??
    /\b(?:one|1)(?: of them)? (?:costs?|is) (\d+(?:\.\d+)?)()\b/.exec(text) ??
    new RegExp(String.raw`\bhow many (\d+)() (?:${MONEY}) \w+ can\b`).exec(text);
  const rate = RATE.exec(text);
  const price = Number(each?.[1] ?? rate?.[1] ?? rate?.[4] ?? NaN);
  if (numbers.length === 2 && price) {
    const other = numbers[0] === price ? numbers[1]! : numbers[0]!;
    if (buys && other >= price) {
      const many = Math.floor(other / price);
      const over = tidy(other - many * price);
      return done(
        many,
        `${numeral(price)} goes into ${numeral(other)} ${numeral(many)} times.`,
        over ? `, with ${numeral(over)} left over` : '',
      );
    }
    const asks = new RegExp(
      String.raw`\b(?:how (?:many|much|long)|what is that|what does that|total|altogether|in all|` +
        String.raw`come to|what (?:do|did) i (?:get|make|owe|earn)|i want|i need)\b`,
    ).test(text);
    const per = rate?.[2] ?? rate?.[3];
    // "how many runs for 450 at 90 each" wants the runs, and not what they pay.
    const asksTimes = new RegExp(String.raw`\bhow many (?:more )?(?:${TIMES})e?s?\b`).test(text);
    const counts = each
      ? !per && !asksTimes
      : !!per && new RegExp(String.raw`\b${other} (?:more )?${per}(?:e?s)?\b`).test(text);
    if (asks && counts && !/\bor \d+ total\b/.test(text) && !/\b(?:more|left|until|need)\b/.test(text))
      return done(other * price, `${numeral(other)} times ${numeral(price)}.`);
  }
  const asksMany = /\bhow (?:many|much)\b|\btotal\b|\baltogether\b/.test(text);
  // "2 guys carrying 4 rockets each plus 1 on the ground"
  const more = /\b(\d+) (?:\w+ ){1,3}(\d+) (?:\w+ )?each,? (?:plus|and|\+|with) (\d+)\b/.exec(text);
  if (more && numbers.length === 3 && asksMany && !/\b(?:left|lost|lose|gone|less)\b/.test(text))
    return done(+more[1]! * +more[2]! + +more[3]!, `${more[1]} times ${more[2]}, and ${more[3]} on top.`);
  // "2 hours a night, 5 nights a week"
  const often = new RegExp(String.raw`\b(\d+) \w+ (?:a|per|every|each) (${TIMES})\b.*?\b(\d+) \2e?s\b`).exec(text);
  if (often && numbers.length === 2 && asksMany && !/\b(?:left|more|until|need)\b/.test(text))
    return done(+often[1]! * +often[3]!, `${often[1]} times ${often[3]}.`);
  // "each crate has 5 kits and we have 7 crates"
  const holds = /\beach (\w+?) (?:has|holds|have|carries|gets|takes) (\d+)\b.*?\b(\d+) \1(?:e?s)?\b/.exec(text);
  if (holds && numbers.length === 2 && asksMany) return done(+holds[2]! * +holds[3]!, `${holds[3]} times ${holds[2]}.`);
  // "3 pizzas with 8 slices", "4 squads of 4", asked for how many in all.
  const groups = /\b(\d+) ((?!out)\w+) (?:with|of|have|has|that have|, each with|holding) (\d+) (\w+)?/.exec(text);
  if (numbers.length === 2 && groups && asksMany && !/\b(?:left|buy|spend|to go|credits)\b/.test(text))
    return done(+groups[1]! * +groups[3]!, `${groups[1]} times ${groups[3]}.`);
  if (
    numbers.length > 1 &&
    new RegExp(
      String.raw`\b(?:altogether|in total|in all|all together|combined|how many is that|how much is ` +
        String.raw`that|what does that (?:make|come to)|total is)\b`,
    ).test(text) &&
    !sumIn(text) &&
    !SPENT.test(text.replace(/\b(?:for|on|in|to|each)\b/g, '')) &&
    !rate &&
    !each &&
    !/\b(?:for|per) (?:an?|one|each|every)\b/.test(text)
  )
    return done(
      numbers.reduce((sum, one) => sum + one, 0),
      `${numbers.join(' and ')}, added up.`,
    );
  return undefined;
};

const WHOLE_THINGS = new RegExp(
  String.raw`\b(?:slices?|meds?|medpacks?|rockets?|mags?|crates?|bottles|potions|kits?|` +
    String.raw`cookies|medpatch(?:es)?|grenades?|frags?|cakes?|eggs?|sweets|` +
    String.raw`apples|recruits|cards|boxes|tickets|seats|guns?|biscuits|cupcakes|donuts|doughnuts)\b`,
);

const HEADS = new RegExp(
  String.raw`\b(\d+) (?:people|persons?|kids?|guys?|of us|of them|soldiers?|friends|players|men|heads|` +
    String.raw`brothers|sisters|squads?|teams?|crews?|families)\b|` +
    String.raw`\bwe are (\d+)\b(?! (?:credits|coins))`,
);
/** "the bill is 84 and we are 7, how much each": one number counts heads, and the other is shared. */
function byHeads(text: string): readonly string[] | undefined {
  const heads = HEADS.exec(text);
  const asks = /\b(?:how (?:much|many) (?:\w+ ){0,2}|what (?:is|does|do) )(?:each|everyone|everybody)\b/;
  const numbers = numbersIn(text);
  if (!heads || !asks.test(text) || numbers.length !== 2 || EACH.test(text)) return undefined;
  const head = heads[1] ?? heads[2]!;
  const other = numbers[0] === +head ? numbers[1]! : numbers[0]!;
  return [text, String(other), head];
}

/** "split 90 between 4 of us", "8 slices and 3 people, how many each". */
export const solveShare: Solver = ({ text }) => {
  const move = 'quiz.share';
  const ofUs = /\b(\d+) of us (?:share|split|are splitting|are sharing) (\d+(?:\.\d+)?)\b/.exec(text);
  const friends = /\b(?:me|myself) (?:and|\+|plus) (\d+)\b/.exec(text);
  const split =
    ofUs ??
    (friends && /\bfriends? (?:split|share|divide) (\d+(?:\.\d+)?)\b/.exec(text)) ??
    (friends ? undefined : byHeads(text)) ??
    new RegExp(
      String.raw`\b(?:split|share|sharing|splitting|divide|dividing|divided)\b(?: a| the| up| ` +
        String.raw`it)*(?: bill of)? ?(\d+(?:\.\d+)?)(?: \w+)?(?: \w+)? (?:between|among|amongst|with|` +
        String.raw`by|for|across|into) (?:the )?(?:(\d+)|me)`,
    ).exec(text) ??
    new RegExp(
      String.raw`\b(\d+(?:\.\d+)?)(?: \w+)?(?: \w+)? (?:between|among|amongst|split (?:between|by|` +
        String.raw`among|with)?|shared (?:between|by|among)|divided (?:between|among)) (?:the ` +
        String.raw`)?(?:(\d+)|me)\b`,
    ).exec(text) ??
    /\b(\d+(?:\.\d+)?) split (\d+) ways\b/.exec(text) ??
    /\bsplit (\d+(?:\.\d+)?)(?: \w+)? (\d+) ways\b/.exec(text) ??
    (friends && /\b(\d+(?:\.\d+)?)\b.*\bhow much\b.*\beach\b/.exec(text));
  if (
    !split ||
    !/\b(?:split|share|shared|sharing|divide|between|among|across|each|every(?:one|body)|ways)\b/.test(text)
  )
    return undefined;
  if (
    !/\b(?:how (?:much|many)|what|each|ways|split|share|divide)\b|^\d+ (?:\w+ )?shared\b/.test(text) ||
    /%|\bpercent\b|\bnumber between\b|\bdifference\b/.test(text)
  )
    return undefined;
  if (/\bfor\b/.test(split[0]!) && !/\bhow (?:much|many)\b|\beach\b/.test(text)) return undefined;
  const [all, heads] = ofUs
    ? [+ofUs[2]!, +ofUs[1]!]
    : [+split[1]!, friends ? +friends[1]! + 1 : Number(split[2] ?? NaN)];
  if (!heads || Number.isNaN(heads) || numbersIn(text).length !== 2) return undefined;
  const work = `${numeral(all)} over ${numeral(heads)}.`;
  const share = all / heads;
  // A tenth of a gun each means the two were taken the wrong way round.
  if (share < 1 && /\bhow many\b/.test(text)) return undefined;
  if (WHOLE_THINGS.test(text) && !Number.isInteger(share) && share >= 1) {
    const [many, over] = [Math.floor(share), all % heads];
    const short = `${numeral(many)} each`;
    return { move, says: [`${capital(short)}, and ${numeral(over)} left to argue over.`], short, work, value: many };
  }
  const short = `${isRounded(share) ? 'about ' : ''}${priced(share)} each`;
  return { move, says: [`${capital(short)}.`, `That is ${short}.`], short, work, value: tidy(share) };
};

/** A thing and its number, as the talk put them: "the vest is 45". */
interface Priced {
  readonly words: string;
  readonly value: number;
}
function pricesIn(past: readonly HeardTurn[]): readonly Priced[] {
  for (const { text } of past.slice(-REACH).toReversed()) {
    const found = plainly(text)
      .split(/ ?[,.;:?!] ?| (?:and|but|or|while|then) /)
      .flatMap((piece) => {
        const [value, ...more] = numbersIn(piece);
        return value === undefined || more.length ? [] : [{ value, words: piece.replace(/\d[\d.]*/g, ' ') }];
      });
    if (found.length > 1) return found;
  }
  return [];
}

const CHEAP = new RegExp(
  String.raw`\b(?:the |that )?(?:cheap(?:er|est)|low(?:er|est)|small(?:er|est)|less ` +
    String.raw`expensive)(?: 1| one| of (?:them|the 2|those))?\b`,
);
const DEAR = new RegExp(
  String.raw`\b(?:the |that )?(?:pric(?:ier|iest)|dear(?:er|est)|(?:more |most )expensive|` +
    String.raw`expensive|bigg?(?:er|est)|high(?:er|est)|costl(?:ier|iest))(?: 1| one| of (?:them|` +
    String.raw`the 2|those))?\b`,
);

/** "130 minus the cheaper one", where the talk gave the prices: the same line with the number in its place. */
export function named(text: string, { past }: Moment): string | undefined {
  if (
    !/\b(?:the|both|that|those|them)\b/.test(text) ||
    !new RegExp(
      String.raw`\b(?:minus|plus|take away|less|times|\+|-|cheaper|cheapest|dearer|more expensive|` +
        String.raw`pricier|together|between|difference)\b`,
    ).test(text)
  )
    return undefined;
  const prices = pricesIn(past);
  if (!prices.length) return undefined;
  const values = prices.map(({ value }) => value);
  let line = text
    .replace(CHEAP, String(Math.min(...values)))
    .replace(DEAR, String(Math.max(...values)))
    .replace(/\b(?:the )?(?:first|1st) (?:one|1)\b/, String(values[0]))
    .replace(/\b(?:the )?(?:second|2nd|last|other) (?:one|1)\b/, String(values.at(-1)))
    .replace(
      new RegExp(
        String.raw`\b(?:both|all)(?: of (?:them|those))?(?: together)?\b|\bthe 2(?: of them)?(?: ` +
          String.raw`together)?\b|\bthose 2(?: together)?\b|\bthem both\b`,
      ),
      `( ${values.join(' + ')} )`,
    );
  line = line.replace(/\bthe ([a-z]+)\b/g, (all, noun: string) => {
    const one = prices.find(({ words }) => new RegExp(String.raw`\b${noun}\b`).test(words));
    return one ? String(one.value) : all;
  });
  return line === text ? undefined : line;
}

/** "which one is cheaper", "how much more is the gun", of what the talk gave prices for. */
export const solvePrices: Solver = ({ parts }, { past }) => {
  const asked = parts.find(
    (part) =>
      /^(?:the )?difference(?: between .*)?$/.test(part) ||
      new RegExp(
        String.raw`\b(?:which|whats? is|what|how much)\b.*\b(?:cheap(?:er|est)|pric(?:ier|iest)|` +
          String.raw`dear(?:er|est)|(?:more|most) expensive|difference)\b`,
      ).test(part),
  );
  const prices = asked ? pricesIn(past) : [];
  if (!asked || prices.length !== 2 || numbersIn(asked).length) return undefined;
  const [low, high] = prices.toSorted((a, b) => a.value - b.value) as [Priced, Priced];
  const gap = numeral(high.value - low.value);
  if (/difference/.test(asked))
    return {
      move: 'quiz.left',
      says: [`${capital(gap)}.`, `There is ${gap} in it.`],
      short: gap,
      value: high.value - low.value,
    };
  const thing = /cheap/.test(asked) ? low : high;
  const noun = thing.words
    .replace(
      new RegExp(
        String.raw`\b(?:the|a|an|is|are|was|costs?|for|at|i|you|have|credits?|one|found|got|it|there|` +
          String.raw`and|this|that|gun shop|only|or|its?)\b`,
        'g',
      ),
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  const say = noun && noun.split(' ').length < 3 ? `The ${noun}` : `The ${numeral(thing.value)} one`;
  return {
    move: 'quiz.left',
    says: [`${say}, by ${gap}.`],
    short: say,
    work: `${numeral(high.value)} against ${numeral(low.value)}.`,
  };
};

/** Every story sum, in the order they are tried. */
export const STORIES: readonly Solver[] = [solveLeft, solveAddsUp, solveShare, solveTotal, solveNeed];
