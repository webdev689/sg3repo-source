// Clock sums: how long it is from one time to another, when something will be over, when to set off, how many runs fit.
// Most people leave out "am" and "pm", so of the two times a number can be, the nearest one ahead is meant.
import { capital, type Line, numbersIn, numeral, plainly, type Solved, type Solver } from './quizWords.ts';
import type { HeardTurn } from './types.ts';

const DAY = 1440;
const HALF_DAY = 720;
const REACH = 8;

/** A time of day in minutes. `sure` where the line says which half of the day, or it is past twelve by itself. */
interface Time {
  readonly spot: number;
  readonly sure: boolean;
  /** What the line says of it: it is now, or something happens then. */
  readonly now: boolean;
  /** Where it stands in the line, from and up to. */
  readonly from: number;
  readonly to: number;
}

const HALF =
  String.raw`(?: ?(a ?\.? ?m|p ?\.? ?m|in the (?:morning|afternoon|evening|night)|at night|` +
  String.raw`tonight|o ?clock|oclock))?(?![\w%])`;
const TIME = new RegExp(
  [
    String.raw`\b(half|quarter|20|25|10|5|15|\d+ minutes?) (past|to) (\d{1,2})(?! ?(?:of|%|percent|` +
      String.raw`people|minutes?|hours?|days?))${HALF}`,
    String.raw`\b(half) (\d{1,2})\b(?! (?:an?|hours?|minutes?|of)\b)`,
    String.raw`\b(\d{1,2}) ?[:.] ?(\d\d)(?! ?%)${HALF}`,
    String.raw`\b(noon|midday|midnight)\b`,
    String.raw`\b(\d{1,2}) ?(a ?\.? ?m|p ?\.? ?m|oclock|o ?clock|in the (?:morning|afternoon|` +
      String.raw`evening|night)|at night)(?![\w%])(?: (at night|in the (?:morning|afternoon|evening|` +
      String.raw`night)))?`,
    String.raw`\b(?:from|between|work|sleep|slept|open) (\d{1,2})(?= (?:to|until|and|-) \d)`,
    String.raw`\b(?:at|by|until|to|from|is|now|since|before|after|to|around|alarm|for|starts?|up|` +
      String.raw`between|and|bed|sleep) (\d{1,2}|\d{3,4})(?= ?(?:$|[,.;?!]|(?:and|now|so|how|then|i|` +
      String.raw`but|if|until|is|here|my|when|tomorrow|tonight|already|what|for|it|in the)\b))`,
  ].join('|'),
  'g',
);
const NOW = new RegExp(
  String.raw`\b(?:it is|here(?: it)? is|time is|now|right now|currently|clock says|here)(?: ` +
    String.raw`(?:already|only|like|about|almost|nearly|now|gone|just))* ?$`,
);
const COUNTED = /\b(?:is|costs?|have|got|level|for) $/;

/** Every time of day in a line of plain words. */
function timesIn(text: string): Time[] {
  const found: Time[] = [];
  for (const match of text.matchAll(TIME)) {
    const [
      whole,
      part,
      side,
      hour,
      half1,
      half2Word,
      half2,
      clockHour,
      clockMinute,
      half3,
      word,
      halfHour,
      half5,
      half5b,
      rangeHour,
      looseHour,
    ] = match;
    const bareHour = rangeHour ?? looseHour;
    const from = match.index + (bareHour ? whole.length - bareHour.length : 0);
    const before = text.slice(0, from);
    let minuteAt: number | undefined;
    let half = half1 ?? half3 ?? half5b ?? half5;
    let sure = false;
    if (part && hour) {
      const minutes = part === 'half' ? 30 : part === 'quarter' ? 15 : Number(/\d+/.exec(part)![0]);
      if (+hour > 24 || minutes > 59) continue;
      if (side === 'to' && part === 'half') continue;
      minuteAt = +hour * 60 + (side === 'past' ? minutes : -minutes);
    } else if (half2Word && half2 && +half2 <= 12) minuteAt = +half2 * 60 + 30;
    else if (clockHour && clockMinute && +clockHour < 24 && +clockMinute < 60)
      [minuteAt, sure] = [+clockHour * 60 + +clockMinute, clockHour.length === 2 && clockHour.startsWith('0')];
    else if (word) [minuteAt, sure] = [word === 'midnight' ? 0 : HALF_DAY, true];
    else if (halfHour && +halfHour <= 24) minuteAt = +halfHour * 60;
    else if (bareHour) {
      const [hours, minutes] = bareHour.length > 2 ? [Math.floor(+bareHour / 100), +bareHour % 100] : [+bareHour, 0];
      if (hours > 24 || minutes > 59 || !hours) continue;
      // "the vest is 9", "level 5": a bare number is a time only where the words say so.
      if (
        COUNTED.test(before) &&
        !NOW.test(before) &&
        !/\b(?:alarm|work|shift|start|meeting|train|bus|bed|flight)\b/.test(before)
      )
        continue;
      minuteAt = hours * 60 + minutes;
    }
    if (minuteAt === undefined) continue;
    if (half && /^o/.test(half)) half = undefined;
    const hours = (minuteAt + DAY) % DAY;
    if (half && hours < HALF_DAY + 60) {
      const late = /^p|afternoon|evening/.test(half) || (/night/.test(half) && hours >= 6 * 60 && hours < HALF_DAY);
      minuteAt = (hours % HALF_DAY) + (late ? HALF_DAY : 0);
      sure = true;
    } else sure ||= minuteAt >= 13 * 60;
    found.push({ spot: (minuteAt + DAY) % DAY, sure, now: NOW.test(before), from, to: match.index + whole.length });
  }
  return found;
}

/** How long it is from one to the other, in minutes: the shortest way there that what was said allows. */
function between(from: Time, to: Time): number {
  const ways = [from.spot, ...(from.sure ? [] : [from.spot + HALF_DAY])].flatMap((start) =>
    [to.spot, ...(to.sure ? [] : [to.spot + HALF_DAY])].map((end) => (((end - start) % DAY) + DAY) % DAY || DAY),
  );
  return Math.min(...ways);
}

/** "four and a quarter hours", "2 hours 10 minutes", "45 minutes". */
export function spell(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), Math.round(minutes % 60)];
  const left = `${numeral(rest)} ${rest === 1 ? 'minute' : 'minutes'}`;
  if (!hours) return left;
  const quarters: Readonly<Record<number, string>> = { 15: 'a quarter', 30: 'a half', 45: 'three-quarter' };
  if (!rest) return `${numeral(hours)} ${hours === 1 ? 'hour' : 'hours'}`;
  if (hours === 1 && rest === 30) return 'an hour and a half';
  if (quarters[rest] && hours > 1) return `${numeral(hours)} and ${quarters[rest]} hours`;
  return `${hours === 1 ? 'an hour' : `${numeral(hours)} hours`} and ${left}`;
}

const clock = (minutes: number, sure: boolean): string => {
  const spot = ((Math.round(minutes) % DAY) + DAY) % DAY;
  const [hours, rest] = [Math.floor(spot / 60), spot % 60];
  if (sure && spot === 0) return 'midnight';
  if (sure && spot === HALF_DAY) return 'noon';
  const shown = `${hours % 12 || 12}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`;
  return sure ? `${shown} ${hours < 12 ? 'am' : 'pm'}` : rest ? shown : `${shown} o'clock`;
};

const UNIT: Readonly<Record<string, number>> = { minute: 1, hour: 60, second: 1 / 60, day: DAY, h: 60, m: 1 };
const SPAN = new RegExp(
  String.raw`\b(\d+(?:\.\d+)?) ?(?:more )?(?:and a (half) )?(minute|hour|second|h|m)s?\b(?:(?: and)? ` +
    String.raw`(\d+)(?: ?(?:minutes?|m))?(?=$|[ ,.?!](?!past|to|oclock|hour)))?`,
  'g',
);
const HALVES = /\bhalf (?:an|a|1) hour\b|\bhalf hour\b/g;
const HOURS = new RegExp(
  String.raw`\b(?:an|1|one) hour and (?:a half|(\d+)(?: minutes?)?)\b|\b(?:a|an|1|one) (hour|minute)\b|` +
    String.raw`\b3 quarters of an hour\b`,
  'g',
);

/** Every length of time in a line, in minutes, with where it stands. */
function spansIn(text: string): { readonly minutes: number; readonly from: number; readonly to: number }[] {
  const found: { minutes: number; from: number; to: number }[] = [];
  const add = (minutes: number, from: number, whole: string) => {
    if (!found.some((one) => from < one.to && from + whole.length > one.from))
      found.push({ minutes, from, to: from + whole.length });
  };
  for (const match of text.matchAll(HALVES)) add(30, match.index, match[0]);
  for (const match of text.matchAll(SPAN)) {
    const unit = UNIT[match[3]!]!;
    add(
      +match[1]! * unit + (match[2] ? unit / 2 : 0) + (match[4] && unit === 60 ? +match[4] : 0),
      match.index,
      match[0],
    );
  }
  for (const match of text.matchAll(HOURS))
    add(
      match[0].startsWith('3')
        ? 45
        : match[2] === 'minute'
          ? 1
          : 60 + (match[1] ? +match[1] : /half/.test(match[0]) ? 30 : 0),
      match.index,
      match[0],
    );
  return found.sort((a, b) => a.from - b.from);
}

const SLEEPY = /\b(?:sleep|asleep|bed|alarm|up at|get up|wake|nap)\b/;
const HOW_LONG = new RegExp(
  String.raw`\bhow (?:long|much time|many (?:more )?(?:hours|minutes|hrs))\b|\bwhat (?:is the ` +
    String.raw`)?time (?:left|between)\b|\btime between\b|` +
    String.raw`\bhow much (?:sleep|time|longer)\b`,
);
const BEFORE = new RegExp(
  String.raw`\b(?:is|are|was) (?:that|it|the (?:run|mission|film|movie|flight|trip|drive))\b|` +
    String.raw`\b(?:mission|hold|expedition|operation|film|movie)\b`,
);

/** The time it is, and the time something happens, from this line and the ones before it. */
function endsOf(line: Line, past: readonly HeardTurn[]): { from: Time; to: Time; said: string } | undefined {
  const here = timesIn(line.text);
  const range = /\bfrom (.+?) (?:to|until|till) (.+)/.exec(line.text);
  if (range && here.length === 2 && !here[1]!.now) return { from: here[0]!, to: here[1]!, said: line.text };
  let now = here.find((time) => time.now);
  let then = here.find((time) => time !== now);
  if (here.length === 2 && !now) [now, then] = [here[0], here[1]];
  let said = line.text;
  const turns = past
    .filter(({ by }) => by === 'you')
    .slice(-REACH)
    .toReversed();
  for (const turn of turns) {
    if (now && then) break;
    const text = plainly(turn.text);
    const times = timesIn(text);
    // A question with no time of its own is about the talk's last times only where it speaks of sleep or the time left.
    if (
      !here.length &&
      !/\b(?:if i|sleep|until|till|before|does that (?:give|leave)|is that|have i got|do i have|i have|left)\b/.test(
        line.text,
      )
    )
      break;
    if (!times.length) continue;
    now ??= times.find((time) => time.now);
    then ??= times.findLast((time) => !time.now);
    said += ` ${text}`;
  }
  return now && then ? { from: now, to: then, said } : undefined;
}

/** "its quarter to 2 and my alarms at 6, how long is that". */
export const solveSpan: Solver = (line, { past }) => {
  const { text } = line;
  if (!HOW_LONG.test(text) || spansIn(text).length) return undefined;
  const times = timesIn(text);
  const ends = endsOf(line, past);
  const move = 'quiz.clock_span';
  if (!ends) {
    const one = times.length === 1 && !times[0]!.now && /\b(?:until|to|before|is)\b/.test(text) && !BEFORE.test(text);
    if (!one && !/\buntil (?:my|the) (?:alarm|shift|bus|train|flight|bus|school)\b/.test(text)) return undefined;
    return {
      ...{ move, short: 'not sure', sure: 0.8 },
      says: ['What does your clock say now? Mine runs on UTC.', 'Depends where you are. What time is it there?'],
    };
  }
  // "i came on at 7 and now it is 10" runs from what was to now.
  const isPast = ends.from.now && /\b(?:been|ago|since|came|started|began|slept|did)\b/.test(text);
  const minutes = isPast ? between(ends.to, ends.from) : between(ends.from, ends.to);
  const long = spell(minutes);
  const work = `${clock(ends.from.spot, false)} to ${clock(ends.to.spot, false)}.`.replace(/ o'clock/g, '');
  const shape = { move, short: long, work, value: minutes / 60 };
  if (SLEEPY.test(ends.said) && !/\bbed (?:is )?at\b/.test(ends.said) && ends.from.now && minutes < 9 * 60)
    return {
      ...shape,
      says:
        minutes < 6 * 60
          ? [
              `${capital(long)}, if you drop off right now.`,
              `${capital(long)}. Go and get them.`,
              `${capital(long)} at best. Put the screen down.`,
            ]
          : [`${capital(long)}, if you drop off right now.`, `${capital(long)}. That's a proper night. Take it.`],
    };
  return { ...shape, says: [`${capital(long)}.`, `That is ${long}.`] };
};

const WHEN = /\b(?:when|what time)\b/;
const SET_OFF = new RegExp(
  String.raw`\b(?:leave|set off|start(?: getting ready)?|go|get up|wake up|set my alarm|head ` +
    String.raw`(?:out|off)|begin|need to be up|put it in)\b`,
);
const MUST_BE = new RegExp(
  String.raw`\b(?:be there|be at|be in|(?:need|have|has|got|gotta|must) (?:to )?leave|` +
    String.raw`to get ready|has to be|have to be|need to be|needs to be|ready by|done ` +
    String.raw`by|by|starts?|eat at|due|arrive)\b`,
);

/** When something that takes so long will be over, when to set off for it, and how many of it fit. */
export const solveWhen: Solver = (line, { past }) => {
  const { text } = line;
  const move = 'quiz.clock_end';
  const spans = spansIn(text);
  const times = timesIn(text).filter(({ from, to }) => !spans.some((span) => from < span.to && to > span.from));
  const told = (minuteAt: number, sure: boolean, work: string, tail = ''): Solved => {
    const short = clock(minuteAt, sure);
    return { move, says: [`${capital(short)}${tail}.`, `That makes it ${short}${tail}.`], short, work };
  };
  // "what time is it 3 hours after 10pm", "5 hours before 2am"
  const shift = /\b(after|from|past|before)\b/.exec(text.slice(spans[0]?.to ?? text.length));
  if (WHEN.test(text) || /\bwhat is\b/.test(text) || (spans[0]?.from === 0 && times[0]?.to === text.length)) {
    if (
      spans.length === 1 &&
      times.length === 1 &&
      shift &&
      spans[0]!.to < times[0]!.from &&
      /^ ?(?:after|from|past|before)\b/.test(text.slice(spans[0]!.to))
    ) {
      const step = shift[1] === 'before' ? -spans[0]!.minutes : spans[0]!.minutes;
      return told(
        times[0]!.spot + step,
        times[0]!.sure,
        `${spell(spans[0]!.minutes)} ${step < 0 ? 'back' : 'on'} from ${clock(times[0]!.spot, times[0]!.sure)}.`,
      );
    }
  }
  const fits = /\bhow many\b.*\b(?:fit|runs?|missions?|games?|episodes?|rounds?|before|until|get in)\b/.test(text);
  if (fits && times.length === 2 && spans.length === 1) {
    const [from, to] = times[0]!.now || !times[1]!.now ? [times[0]!, times[1]!] : [times[1]!, times[0]!];
    const long = between(from, to);
    const many = Math.floor(long / spans[0]!.minutes);
    const over = Math.round(long - many * spans[0]!.minutes);
    const short = numeral(many);
    return {
      move,
      says: [`${capital(short)}${over ? `, with ${spell(over)} spare` : ', to the minute'}.`],
      short,
      value: many,
      work: `${spell(long)} in all, at ${spell(spans[0]!.minutes)} each.`,
    };
  }
  if (!WHEN.test(text) || spans.length === 0) return undefined;
  let time = times[0];
  const count =
    /\b(\d+) (?:more )?(?:of (?:them|those)|runs|missions|episodes|games|rounds)\b/.exec(text) ??
    /\b(?:run|mission|episode|game|round|match) (\d+)\b/.exec(text);
  const length = spans.reduce((sum, span) => sum + span.minutes, 0) * (spans.length === 1 && count ? +count[1]! : 1);
  if (times.length > 1) return undefined;
  if (!time)
    for (const turn of past
      .filter(({ by }) => by === 'you')
      .slice(-4)
      .toReversed()) {
      const before = timesIn(plainly(turn.text));
      time ??= before.find(({ now }) => now) ?? before.at(-1);
    }
  if (!time) return undefined;
  const asked = text.slice(text.search(WHEN));
  const toBed =
    /^(?:when|what time) (?:\w+ ){0,4}(?:bed|sleep|asleep)\b/.test(asked) &&
    !/\bget up\b/.test(asked) &&
    /\b(?:wake|up|alarm|work|school)\b/.test(text);
  // "at 6, be there 2 hours before"
  const ahead = /\b(?:hours?|minutes?) (?:before|earlier|ago)\b ?(?:$|[,.?])/.test(text);
  const back = ahead || (!time.now && (toBed || (SET_OFF.test(asked) && MUST_BE.test(text))));
  return told(
    time.spot + (back ? -length : length),
    time.sure,
    `${clock(time.spot, time.sure)}, ${back ? 'back' : 'and'} ${spell(length)}${back ? '' : ' on top'}.`,
    back && !/\b(?:ago|was)\b/.test(text) ? ', and no later' : '',
  );
};

/** Lengths of time added up and taken off: "2 hours 15 minus 40 minutes". */
export const solveSpanSum: Solver = ({ parts }) => {
  for (const part of parts) {
    const spans = spansIn(part);
    // A number that is neither of the two lengths means there is more to the sum than these.
    if (spans.length !== 2 || /\d/.test(part.slice(spans[1]!.to) + part.slice(0, spans[0]!.from))) continue;
    const sign = part.slice(spans[0]!.to, spans[1]!.from).trim();
    const way = /^(?:\+|plus|and)$/.test(sign) ? 1 : /^(?:-|minus|take away|less)$/.test(sign) ? -1 : 0;
    if (!way || !/^(?:what (?:is|do)|how (?:long|much) is|)$/.test(part.slice(0, spans[0]!.from).trim())) continue;
    if (sign === 'and' && !/\bwhat\b|\bhow\b/.test(part)) continue;
    const minutes = spans[0]!.minutes + way * spans[1]!.minutes;
    if (minutes <= 0) continue;
    const long = spell(minutes);
    return {
      move: 'quiz.clock_span',
      says: [`${capital(long)}.`, `That is ${long}.`],
      short: long,
      value: minutes / 60,
    };
  }
  return undefined;
};

/** The same time by the other clock: "whats 1730 in normal time", "what is 5pm in 24 hour". */
export const solveDial: Solver = ({ parts }) => {
  const part = parts.find(
    (one) =>
      new RegExp(
        String.raw`\b(?:in|as|to|into) (?:the )?(?:(?:24|12)(?: ?-? ?h(?:ours?)? ?-?(?: time| clock| ` +
          String.raw`format)?| clock)|(?:military|normal|regular) (?:time|clock))$`,
      ).test(one) && !/\b(?:i|my|me|they|he|she)\b/.test(one),
  );
  const found = part && /(\d{1,2})(?: ?[:.]? ?(\d\d))? ?(am|pm|a m|p m)?\b/.exec(part);
  if (!found || numbersIn(part).length > 3) return undefined;
  const [hours, minutes] = [+found[1]!, +(found[2] ?? 0)];
  if (hours > 24 || minutes > 59) return undefined;
  const late = found[3]?.startsWith('p');
  const [worded] = /\b(?:past|to|half|quarter)\b/.test(part.replace(/\b(?:in|as|to|into) (?:the )?\w+(?: \w+)*$/, ''))
    ? timesIn(part)
    : [];
  const spot = worded?.spot ?? ((found[3] ? (hours % 12) + (late ? 12 : 0) : hours) % 24) * 60 + minutes;
  const short = /\b(?:24|military)\b/.test(part.slice(found.index + found[0].length))
    ? `${String(Math.floor(spot / 60)).padStart(2, '0')}:${String(spot % 60).padStart(2, '0')}`
    : clock(spot, true);
  return { move: 'quiz.clock_end', says: [`${capital(short)}.`], short };
};
