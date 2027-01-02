// Calendar sums: what day it is, how long until a date, what day one falls on, how many days a month has, what comes
// after tuesday. Today is taken from the scene's own clock, which is UTC, and the commander says so where it matters.
import { capital, type Line, numeral, type Solved, type Solver } from './quizWords.ts';

const DAY = 86_400_000;
const DAYS = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ');
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ORDINALS = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');
const DAY_WORD = `(${DAYS.join('|')})s?`;
const MONTH_WORD = `(${MONTHS.map((month) => `${month}|${month.slice(0, 3)}`).join('|')}|sept)`;
/** Days that fall on the same date every year, as month and day. */
const FEASTS: Readonly<Record<string, readonly [number, number]>> = {
  ...{ christmas: [11, 25], xmas: [11, 25], 'christmas day': [11, 25], 'christmas eve': [11, 24], halloween: [9, 31] },
  ...{ 'new years': [0, 1], 'new year': [0, 1], 'new years day': [0, 1], 'new years eve': [11, 31] },
  ...{ 'valentines day': [1, 14], valentines: [1, 14], 'boxing day': [11, 26], 'april fools': [3, 1] },
  ...{ 'the 4 th of july': [6, 4], 'pi day': [2, 14], 'bonfire night': [10, 5], 'summer solstice': [5, 21] },
};
const FEAST_WORD = `(${Object.keys(FEASTS)
  .toSorted((a, b) => b.length - a.length)
  .join('|')})`;

const monthOf = (word: string) => MONTHS.findIndex((month) => month.startsWith(word.slice(0, 3)));
const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const midnight = (spot: number) => Math.floor(spot / DAY) * DAY;
const nth = (day: number) => `${day}${(day > 10 && day < 20 ? undefined : ['th', 'st', 'nd', 'rd'][day % 10]) ?? 'th'}`;
const dated = (spot: number) => `${capital(MONTHS[new Date(spot).getUTCMonth()]!)} ${nth(new Date(spot).getUTCDate())}`;
const dayName = (spot: number) => capital(DAYS[new Date(spot).getUTCDay()]!);

const DATE = new RegExp(
  String.raw`\b${MONTH_WORD} (?:the )?(\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4}))?|` +
    String.raw`\b(\d{1,2})(?:st|nd|rd|th)? (?:of )?${MONTH_WORD}\b(?:,? (\d{4}))?|\b${FEAST_WORD}\b|` +
    String.raw`\bthe (\d{1,2})(?:st|nd|rd|th)\b`,
  'g',
);

/** The dates a sentence names, each the next time it comes round unless it has a year. */
function datesIn(text: string, now: number, past = false): number[] {
  const today = new Date(now);
  return [...text.matchAll(DATE)].flatMap((found) => {
    const [, month1, day1, year1, day2, month2, year2, feast, alone] = found;
    const year = year1 ?? year2;
    if (alone) {
      const spot = (month: number) => Date.UTC(today.getUTCFullYear(), month, +alone);
      const here = spot(today.getUTCMonth());
      const next = here < midnight(now) ? spot(today.getUTCMonth() + 1) : here;
      return +alone > 31 || new Date(next).getUTCDate() !== +alone ? [] : [next];
    }
    const [month, day] = feast ? FEASTS[feast]! : [monthOf((month1 ?? month2)!), +(day1 ?? day2)!];
    if (day < 1 || day > LENGTHS[month]! + (month === 1 ? 1 : 0)) return [];
    if (year) return [Date.UTC(+year, month, day)];
    const minuteAt = (years: number) => Date.UTC(today.getUTCFullYear() + years, month, day);
    return [
      past ? (minuteAt(0) > now ? minuteAt(-1) : minuteAt(0)) : minuteAt(0) < midnight(now) ? minuteAt(1) : minuteAt(0),
    ];
  });
}

const told = (
  move: string,
  short: string,
  says: readonly string[] = [`${capital(short)}.`],
  more: Partial<Solved> = {},
) => ({
  ...{ move, short, says },
  ...more,
});
const days = (count: number) => `${numeral(count)} ${count === 1 ? 'day' : 'days'}`;

/** What is asked of today: the day, the date, the time, the year. */
function today(part: string, now: number): Solved | undefined {
  const spot = new Date(now);
  if (
    new RegExp(
      String.raw`^(?:what (?:day|date) (?:is (?:it|today|now)|it is)(?: today| now)?|(?:the )?date(?: today)?|` +
        String.raw`what is today|what day we have today|` +
        String.raw`what is (?:the |today ?s? ` +
        String.raw`)?(?:date|day)(?: today| of today)?|what is todays (?:date|day)|what day of the ` +
        String.raw`week is (?:it|today)(?: today)?|is it \w+day(?: today)?)$`,
    ).test(part)
  ) {
    const say = /date/.test(part) ? `${dayName(now)}, ${dated(now)}` : dayName(now);
    return told('quiz.today', say, [`${say}, going by UTC.`, `${say}, by the ship's clock. That is UTC.`]);
  }
  if (
    new RegExp(
      String.raw`^(?:time check|what time is it(?: now| there| for you)?|what is the time(?: now)?|do you have ` +
        String.raw`the time|you got the time|got the time)$`,
    ).test(part)
  ) {
    const clock = `${String(spot.getUTCHours()).padStart(2, '0')}:${String(spot.getUTCMinutes()).padStart(2, '0')}`;
    return told('quiz.today', clock, [
      `${clock} UTC. I can't see what yours says.`,
      `${clock} by UTC. Yours will differ.`,
    ]);
  }
  if (/^(?:what|which) year (?:is it|are we in)(?: now)?$/.test(part))
    return told('quiz.today', String(spot.getUTCFullYear()));
  if (/^what (?:month is it|month are we in)(?: now)?$/.test(part))
    return told('quiz.today', capital(MONTHS[spot.getUTCMonth()]!));
  if (/^what (?:day )?(?:is|was|will) (?:it |be )?(?:the day (?:after|before) )?(?:tomorrow|yesterday)$/.test(part)) {
    const far = /the day/.test(part) ? 2 : 1;
    const say = dayName(now + (/tomorrow/.test(part) ? DAY : -DAY) * far);
    return told('quiz.today', say, [`${say}, going by UTC.`]);
  }
  return undefined;
}

/** What comes before and after a day, a month or a letter, and "if today is tuesday what is it in 10 days". */
function order(text: string, part: string): Solved | undefined {
  const move = 'quiz.calendar';
  const row = new RegExp(
    String.raw`\b(?:what|which) (?:day|month)? ?(?:is |comes? |falls )?(?:right |straight )?(after|before|follows) ` +
      `(?:${DAY_WORD}|${MONTH_WORD})$`,
  ).exec(part);
  if (row) {
    const step = row[1] === 'before' ? -1 : 1;
    const [list, spot] = row[2] ? [DAYS, DAYS.indexOf(row[2])] : [MONTHS, monthOf(row[3]!)];
    return told(move, capital(list[(spot + step + list.length) % list.length]!));
  }
  const from = new RegExp(
    `^what day (?:is |comes |falls )?(?:it )?(\\d+|a) (day|week)s? (after|before|from) (?:a )?${DAY_WORD}$`,
  ).exec(part);
  if (from) {
    const step = (from[1] === 'a' ? 1 : +from[1]!) * (from[2] === 'week' ? 7 : 1);
    const spot = DAYS.indexOf(from[4]!) + step * (from[3] === 'before' ? -1 : 1);
    return told(move, capital(DAYS[((spot % 7) + 7) % 7]!));
  }
  const given = new RegExp(`\\b(today|yesterday|tomorrow|it) (?:is|was) (?:a )?${DAY_WORD}\\b`).exec(text);
  const ahead = new RegExp(
    String.raw`\b(?:in (\d+) (day|week)s?(?: ?s? time)?|(\d+) (day|week)s? (?:from (?:now|today)|` +
      String.raw`later|after (?:that|today)|ago)|(the day after tomorrow|the day before yesterday|` +
      String.raw`tomorrow|yesterday|today))\b`,
  ).exec(given ? text.replace(given[0], ' ') : part);
  if (given && ahead && /\bwhat day\b|\bwhich day\b|\bwhat (?:is|will)\b/.test(text)) {
    const from = DAYS.indexOf(given[2]!) + ({ yesterday: 1, tomorrow: -1 }[given[1]!] ?? 0);
    const names: Readonly<Record<string, number>> = {
      'the day after tomorrow': 2,
      'the day before yesterday': -2,
      tomorrow: 1,
      yesterday: -1,
      today: 0,
    };
    const many = ahead[5]
      ? names[ahead[5]]!
      : +(ahead[1] ?? ahead[3])! * ((ahead[2] ?? ahead[4]) === 'week' ? 7 : 1) * (/ago/.test(ahead[0]) ? -1 : 1);
    return told(move, capital(DAYS[(((from + many) % 7) + 7) % 7]!), undefined, {
      work: 'sevens come back to the same day, so only count what is over.',
    });
  }
  const until = new RegExp(`\\bhow (?:many days|long) (?:is it )?(?:until|to|before|from \\w+ to) ${DAY_WORD}\\b`).exec(
    text,
  );
  if (given && until && !/tomorrow|yesterday/.test(given[1]!)) {
    const gap = (DAYS.indexOf(until[1]!) - DAYS.indexOf(given[2]!) + 7) % 7 || 7;
    return told('quiz.date_span', days(gap), undefined, { value: gap });
  }
  return undefined;
}

/** How a month or a year is made, and the seasons. */
function shape(part: string, now: number): Solved | undefined {
  const move = 'quiz.calendar';
  const month = new RegExp(
    `^how many days (?:are (?:there )?|does |has |is )?(?:in |there in )?${MONTH_WORD}(?: have| got)?(?: (\\d{4}))?$`,
  ).exec(part);
  if (month) {
    const spot = monthOf(month[1]!);
    if (spot === 1) {
      if (month[2]) return told(move, isLeap(+month[2]) ? '29' : '28');
      return told(move, '28', ['28, or 29 in a leap year.', 'It has 28, and one more every fourth year.']);
    }
    return told(move, String(LENGTHS[spot]));
  }
  const leap = /^(?:is|was|will) (?:(\d{4})|this year|it|next year) (?:be )?a leap year$/.exec(part);
  const year = new Date(now).getUTCFullYear();
  if (leap) {
    const asked = leap[1] ? +leap[1] : year + (/next/.test(part) ? 1 : 0);
    const next = asked + (4 - (asked % 4));
    return isLeap(asked)
      ? told(move, 'yes', ['Yes. February gets its extra day.'])
      : told(move, 'no', [`No. ${isLeap(next) ? next : next + 4} is the next one.`]);
  }
  if (/^when is the next leap year$/.test(part)) {
    let next = year + 1;
    while (!isLeap(next)) next++;
    return told(move, String(next), [`${next}.`]);
  }
  if (/^(?:what|which) months (?:have|has|are) 31(?: days)?(?: long)?$/.test(part))
    return told(move, 'seven of them', ['January, March, May, July, August, October and December.']);
  if (/^how many days (?:are |is )?(?:there )?(?:in |has |does )(?:a )?leap year(?: have)?$/.test(part))
    return told(move, '366');
  const claim = new RegExp(`^(?:does|has|is) ${MONTH_WORD} (?:have |got )?(28|29|30|31)(?: days)?(?: long)?$`).exec(
    part,
  );
  if (claim) {
    const days31 = LENGTHS[monthOf(claim[1]!)]!;
    return told(move, String(days31), [`${days31 === +claim[2]! ? 'Yes' : 'No'}. ${days31}.`]);
  }
  const which = /^(?:what|which)(?: number)? month is (\w+)$/.exec(part) ?? /^what number month is (\w+)$/.exec(part);
  if (which && MONTHS.some((one) => one.startsWith(which[1]!)) && which[1]!.length > 2)
    return told(move, `number ${numeral(monthOf(which[1]!) + 1)}`);
  const ordinal = ORDINALS.findIndex((one) => new RegExp(`^(?:what|which) (?:month )?is the ${one} month$`).test(part));
  if (ordinal >= 0) return told(move, capital(MONTHS[ordinal]!));
  const number =
    /^(?:what|which) month is (?:number )?(\d{1,2})$/.exec(part) ??
    /^(?:what|which) (?:month is|is) (?:the )?(\d{1,2})(?:st|nd|rd|th)? month(?: of the year)?$/.exec(part) ??
    /^(?:what|which) is (?:the )?(\d{1,2})(?:st|nd|rd|th)? month/.exec(part);
  if (number && +number[1]! >= 1 && +number[1]! <= 12) return told(move, capital(MONTHS[+number[1]! - 1]!));
  return undefined;
}

/** How long until a date, between two of them, and what day one falls on. */
function spans(part: string, now: number): Solved | undefined {
  const asksLong = /\bhow (?:many (?:more )?(days|weeks|sleeps)|long)\b/.exec(part);
  if (asksLong) {
    const weeks = (count: number) => {
      if (asksLong[1] === 'weeks' && count >= 7) {
        const [whole, over] = [Math.floor(count / 7), count % 7];
        return `${numeral(whole)} ${whole === 1 ? 'week' : 'weeks'}${over ? ` and ${days(over)}` : ''}`;
      }
      return asksLong[1] === 'sleeps' ? `${numeral(count)} sleeps` : days(count);
    };
    const between = /\b(?:between|from)\b/.test(part) && datesIn(part, now);
    if (between && between.length === 2) {
      const gap = Math.round((between[1]! - between[0]!) / DAY);
      const count = gap < 0 ? gap + 365 : gap;
      return told('quiz.date_span', weeks(count), undefined, { value: count });
    }
    const since = /\b(?:since|ago)\b/.test(part);
    const [date] = datesIn(part, now, since);
    if (date === undefined || !/\b(?:until|to|before|till|since|ago|away|is it)\b/.test(part)) return undefined;
    const count = Math.abs(Math.round((date - midnight(now)) / DAY));
    if (!count) return told('quiz.date_span', 'that is today', ['That is today, by UTC.']);
    return told('quiz.date_span', weeks(count), [`${capital(weeks(count))}, counting from today in UTC.`], {
      value: count,
    });
  }
  const ahead = new RegExp(
    String.raw`^(?:what|which) (day|date) (?:is it|will it be|is|will that be|was it)? ?(?:in ` +
      String.raw`)?(\d+) (day|week)s?(?: (?:from (?:now|today)|time|ago))?$`,
  ).exec(part);
  if (ahead) {
    const spot = now + +ahead[2]! * (ahead[3] === 'week' ? 7 : 1) * DAY * (/ago$/.test(part) ? -1 : 1);
    const say = `${dayName(spot)}, ${dated(spot)}`;
    return told('quiz.date_span', say, [`${say}, going by UTC.`]);
  }
  if (
    (/^(?:what|which) day (?:of the week )?(?:is|was|will|does|did)\b/.test(part) &&
      !/\bin \d+ (?:day|week)/.test(part)) ||
    /\bwhat day is (?:that|it)$/.test(part)
  ) {
    const [date, more] = datesIn(part, now, /\b(?:was|did)\b/.test(part));
    if (date === undefined || more !== undefined) return undefined;
    return told('quiz.date_span', dayName(date), [`A ${dayName(date)}.`, `${dayName(date)}.`]);
  }
  return undefined;
}

/** "born in 1990, how old does that make me" and the year somebody of an age was born. */
function ages(text: string, now: number): Solved | undefined {
  const year = new Date(now).getUTCFullYear();
  const stretch =
    /^how many years (?:is it )?(?:from|between|since) (\d{4})(?: (?:to|and|until) (?:(\d{4})|now|today))?$/.exec(text);
  if (stretch) {
    const gap = Math.abs((stretch[2] ? +stretch[2] : year) - +stretch[1]!);
    return told('quiz.date_span', numeral(gap), undefined, { value: gap });
  }
  const born = /\bborn in (\d{4})\b/.exec(
    text.replace(/\bborn in (\d\d)\b(?!\d)/, (_all, tail: string) => `born in ${+tail > year % 100 ? 19 : 20}${tail}`),
  );
  if (born && /\bhow old\b|\bwhat age\b/.test(text) && +born[1]! > 1900 && +born[1]! <= year) {
    // "how old will i be in 2040"
    const then = /\bin (\d{4})\b/.exec(text.replace(/\bborn in \d+/, ''));
    const age = (then ? +then[1]! : year) - +born[1]!;
    return told(
      'quiz.date_span',
      numeral(age),
      [`${capital(numeral(age))}, or ${numeral(age - 1)} if the birthday is still to come.`],
      { value: age },
    );
  }
  const back =
    /^(?:what|which) year (?:was (?:it|that)|is|will it be)? ?(?:in )?(\d+) years?(?: (ago|from now|time))?$/.exec(
      text,
    );
  if (back) return told('quiz.date_span', String(year + +back[1]! * (back[2] === 'ago' ? -1 : 1)));
  const grown = /\bi am (\d{1,2})\b.*\bhow (?:many years|long) (?:is it )?(?:until|before) i am (\d{1,3})$/.exec(text);
  if (grown && +grown[2]! > +grown[1]!) {
    const gap = +grown[2]! - +grown[1]!;
    return told('quiz.date_span', `${numeral(gap)} years`, undefined, { value: gap });
  }
  const old = /\b(?:i am|is|turned|turning) (\d{1,3})\b/.exec(text);
  if (old && /\b(?:what|which) year (?:was|were) (?:i|he|she|they) born\b/.test(text))
    return told('quiz.date_span', String(year - +old[1]!), [
      `${year - +old[1]! - 1} or ${year - +old[1]!}, depending on the birthday.`,
    ]);
  return undefined;
}

export const solveDays: Solver = (line: Line, { ask }) => {
  const { now } = ask.scene;
  for (const part of line.parts) {
    const found =
      today(part, now) ?? order(line.text.replace(/ ?[,.?!]+/g, ''), part) ?? shape(part, now) ?? spans(part, now);
    if (found) return found;
  }
  return ages(line.text.replace(/ ?[,.?!]+/g, ''), now);
};
