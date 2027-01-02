// Sums in words and digits: "whats 17 times 4", "20% off 80", "is 7 times 8 54". The sum is found in the sentence, and
// what stands around it must be no more than a question, so that a line with two numbers in it is not taken for one.
import { capital, isRounded, numeral, type Solved, tidy } from './quizWords.ts';

const PARTS: Readonly<Record<string, number>> = {
  ...{ half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fourths: 4, fifth: 5, fifths: 5 },
  ...{
    sixth: 6,
    sixths: 6,
    seventh: 7,
    sevenths: 7,
    eighth: 8,
    eighths: 8,
    ninth: 9,
    ninths: 9,
    tenth: 10,
    tenths: 10,
  },
};
/** "seven eights", as the tables are said. */
const ROWS: Readonly<Record<string, number>> = {
  ...{ twos: 2, threes: 3, fours: 4, fives: 5, sixes: 6, sevens: 7, eights: 8, nines: 9, tens: 10, twelves: 12 },
};
const NUM = String.raw`(-?\d*\.?\d+)`;
const PART = Object.keys(PARTS).join('|');

type Rewrite = readonly [RegExp, string | ((...found: string[]) => string)];
const rewrite = (from: string, to: string | ((...found: string[]) => string)): Rewrite => [
  new RegExp(from.replaceAll('NUM', NUM), 'g'),
  to,
];
/** Ways to put a sum in words, each turned into the sum. The narrow ones come first. */
const REWRITES: readonly Rewrite[] = [
  rewrite(String.raw`\bper ?cent\b`, '%'),
  rewrite(
    String.raw`\bNUM % (?:discount |reduction )?(?:off|less than|discount on)(?: of)?(?: a| the)? NUM`,
    '$2 - $1 %',
  ),
  rewrite(String.raw`\bNUM (?:with|at|after|minus|less) NUM % (?:off|discount)`, '$1 - $2 %'),
  rewrite(String.raw`\badd(?:ing)? (?:a )?NUM % (?:tip |tax |vat )?(?:to|on) NUM`, '$2 + $1 %'),
  rewrite(String.raw`\bNUM (?:plus|with) (?:a )?NUM % (?:tip|tax|vat|more)`, '$1 + $2 %'),
  rewrite(String.raw`\b(?:a )?NUM % (?:tip|tax|vat|cut) (?:on|of)(?: a)? NUM`, '( $1 / 100 ) * $2'),
  rewrite(String.raw`\b(\d+) \/ (\d+) of NUM`, '( $1 / $2 ) * $3'),
  rewrite(String.raw`\bNUM (${Object.keys(ROWS).join('|')})(?= ?$|,)`, (_all, many, row) => `${many} * ${ROWS[row]}`),
  rewrite(String.raw`\bNUM % of NUM`, '( $1 / 100 ) * $2'),
  rewrite(String.raw`\b(?:(\d+|a) )?(${PART}) of(?= [\d(])`, (_all, many, part) => {
    const over = many && many !== 'a' ? many : '1';
    return `( ${over} / ${PARTS[part]} ) *`;
  }),
  rewrite(String.raw`(?<!\bit is )\bhalf (?=\d)`, '0.5 * '),
  rewrite(String.raw`\b(?:double|twice) (?=\d)`, '2 * '),
  rewrite(String.raw`\b(?:triple|thrice) (?=\d)`, '3 * '),
  rewrite(String.raw`\bcube(?:d)? root(?: of)?|\b(?:3 ?rd|third) root of`, 'cuberoot'),
  rewrite(String.raw`(?:\bsquare root(?: of)?|\bsqrt(?: of)?|\broot of|√)`, 'root'),
  rewrite(String.raw`\bdifference between NUM and NUM`, (_all, a, b) => `${Math.max(+a, +b)} - ${Math.min(+a, +b)}`),
  rewrite(
    String.raw`\bsum of NUM and NUM(?: and NUM)?`,
    (_all, a, b, other) => `${a} + ${b}${other ? ` + ${other}` : ''}`,
  ),
  rewrite(String.raw`\bproduct of NUM and NUM`, '$1 * $2'),
  rewrite(String.raw`\b(?:increase|raise) NUM by NUM %`, '$1 + $2 %'),
  rewrite(String.raw`\b(?:decrease|reduce|cut|drop|lower) NUM by NUM %`, '$1 - $2 %'),
  rewrite(
    String.raw`\b(?:if )?(?:something|it|an? \w+|the \w+)(?: is| costs?| was) NUM,? (?:and|but) ` +
      String.raw`(?:it is |there is |i get )?NUM % off`,
    '$1 - $2 %',
  ),
  rewrite(String.raw`\badd(?:ing)? NUM (?:and|to|with|\+|plus) NUM`, '$2 + $1'),
  rewrite(String.raw`\b(?:subtract(?:ing)?|tak(?:e|ing)) NUM (?:away )?(?:from|off) NUM`, '$2 - $1'),
  rewrite(String.raw`\bNUM (?:taken )?(?:away )?from NUM(?= ?$)`, '$2 - $1'),
  rewrite(String.raw`\bmultipl(?:y|ying) NUM (?:by|and|with|times) NUM`, '$1 * $2'),
  rewrite(String.raw`\b(?:divid(?:e|ing)|split(?:ting)?) NUM (?:by|into) NUM`, '$1 / $2'),
  rewrite(String.raw`\bhow many times (?:does|do|can|will) NUM (?:go|goes|fit) in(?:to)? NUM`, 'what is $2 / $1'),
  rewrite(
    String.raw`\bhow many NUM s? ?(?:are (?:there )?|is |go |fit |make )?(?:in(?:to)? )?(?:a )?NUM$`,
    'what is $2 / $1',
  ),
  rewrite(String.raw`\b(?:what is|whats) NUM more than NUM`, 'what is $2 + $1'),
  rewrite(String.raw`\b(?:what is|whats) NUM less than NUM`, 'what is $2 - $1'),
  rewrite(String.raw`\b(?:to the power(?: of)?|raised to(?: the)?(?: power of)?|\* \*)`, '^'),
  rewrite(String.raw`\bto the (\d+)(?:st|nd|rd|th)(?: power)?\b`, '^ $1'),
  rewrite(String.raw`\b(?:plus|add|added to)\b`, '+'),
  rewrite(String.raw`\b(?:minus|take away|subtract|takes? off)\b`, '-'),
  rewrite(String.raw`(?<=\d )less(?= \d)`, '-'),
  rewrite(String.raw`\b(?:times|multiplied by|multiply by|multiply|x)\b|×`, '*'),
  rewrite(String.raw`(?<=\d )(?:divided by|divide by|divided|over|split by)\b|÷`, '/'),
  rewrite(String.raw`\b(?:the )?square of (\d+)\b`, '$1 ^ 2'),
  rewrite(String.raw`\b(?:the )?cube of (\d+)\b`, '$1 ^ 3'),
  rewrite(String.raw`\bsquared\b`, '^ 2'),
  rewrite(String.raw`\bcubed\b`, '^ 3'),
];

const OPERATORS = new Set(['+', '-', '*', '/', '^', '%', '(', ')', 'root', 'cuberoot']);
const isNumber = (word: string | undefined) => word !== undefined && /^\d*\.?\d+$/.test(word);
const plural = (word: string) => word.replace(/s$/, '');

/** What a row of numbers and signs comes to, by the usual order. Nothing where it is no sum. */
function worth(tokens: readonly string[]): number | undefined {
  let spot = 0;
  const peek = () => tokens[spot];
  const factor = (): number => {
    const token = tokens[spot++];
    if (token === '(') {
      const inner = adding();
      if (tokens[spot++] !== ')') return NaN;
      return inner;
    }
    if (token === '-') return -power();
    if (token === 'root') return Math.sqrt(factor());
    if (token === 'cuberoot') return Math.cbrt(factor());
    return isNumber(token) ? Number(token) : NaN;
  };
  const power = (): number => {
    const base = factor();
    if (peek() !== '^') return base;
    spot++;
    return base ** power();
  };
  const share = (): number => {
    const value = power();
    if (peek() !== '%') return value;
    spot++;
    return value / 100;
  };
  const scaling = (): number => {
    let value = share();
    while (peek() === '*' || peek() === '/') value = tokens[spot++] === '*' ? value * share() : value / share();
    return value;
  };
  const adding = (): number => {
    let value = scaling();
    while (peek() === '+' || peek() === '-') {
      const sign = tokens[spot++] === '+' ? 1 : -1;
      const start = spot;
      const other = scaling();
      // "80 minus 20%" takes a fifth off the 80.
      value += sign * (spot - start === 2 && tokens[spot - 1] === '%' ? other * value : other);
    }
    return value;
  };
  const value = adding();
  return spot === tokens.length && !Number.isNaN(value) ? value : undefined;
}

interface Found {
  readonly before: string;
  readonly after: string;
  readonly tokens: readonly string[];
  readonly value: number;
  readonly unit: string | undefined;
}

/** The sum in a sentence, with what stands before and after it. */
export function sumIn(part: string): Found | undefined {
  const text = REWRITES.reduce((now, [from, to]) => now.replace(from, to as string), ` ${part} `).trim();
  const words = text.split(/\s+/);
  let best: Found | undefined;
  for (let from = 0; from < words.length; from++) {
    const tokens: string[] = [];
    const units = new Set<string>();
    let to = from;
    for (; to < words.length; to++) {
      const [word, last, next] = [words[to]!, tokens.at(-1), words[to + 1]];
      if (isNumber(word) && (isNumber(last) || last === ')' || last === '%')) break;
      if (isNumber(word) || OPERATORS.has(word)) tokens.push(word);
      // "5 apples plus 3 apples"
      else if (isNumber(last) && /^[a-z]{2,}$/.test(word) && (next === undefined || /^[-+*/^%)]$/.test(next)))
        units.add(plural(word));
      else break;
    }
    while (tokens.length && /^(?:[-+*/^(]|root|cuberoot)$/.test(tokens.at(-1)!)) {
      tokens.pop();
      to--;
    }
    if (!tokens.some((token) => OPERATORS.has(token) && !'()%'.includes(token)) || units.size > 1) continue;
    const value = worth(tokens);
    if (value === undefined || (best && best.tokens.length >= tokens.length)) continue;
    const [unit] = units;
    best = { before: words.slice(0, from).join(' '), after: words.slice(to).join(' '), tokens, value, unit };
  }
  return best;
}

const SMALL_WORDS =
  'what|how|much|many|for|both|is|are|does|do|it|and|so|now|then|if|answer|result|sum|of|to|the|a|be|=|,|:|' +
  'solve|compute|calculate|work|out|give|me|you|know|whole|number|can|hard|maths?|first|another|about|in|your|head';
const LEADS = new RegExp(
  String.raw`^(?:(?:${SMALL_WORDS})(?= |$) ?)*$|` +
    String.raw`\b(?:what (?:is|does|do|are|would be|remains if i)|i need|do my math for me ?,|(?:check|` +
    String.raw`do) (?:my|the|this) (?:math|sum) ?,|quick ?,|` +
    String.raw`what (?:do )?you get if you do|(?:tell me )?i am right ?,|i say|` +
    String.raw`how (?:much|many) (?:is|does|are)|calculate|work out|` +
    String.raw`answer to|result of)(?: the)?$`,
);
const ENDS = new RegExp(
  String.raw`^(?:(?:=|is|are|be|equal(?: to)?|make|makes|come(?:s)? to|again|in total|total|` +
    String.raw`altogether|right now|quick|` +
    String.raw`what|how much|how many|what do i pay|do i pay|what does it cost|what is the price|` +
    String.raw`of that|that|and how|in your head|without a calculator|one more time|` +
    String.raw`it|is it|does it make|do you get|do i get|get|i need it|homework)[ ,?]*)*$`,
);
const CLAIM = new RegExp(
  String.raw`^(?:(?:is|=|equal(?: to)?|make|makes|come(?:s)? to)[ ,]*)*(-?\d*\.?\d+)[ ,]*` +
    String.raw`(?:right|correct|yeah|yes|true|no|or not|is that right|is it|am i right|yes or no|innit|is not it)?$`,
);

/** How it is worked out, in one breath. */
function working({ tokens, value }: Found): string {
  const [a, sign, b] = tokens;
  if (tokens.length === 3 && sign === '*' && Number.isInteger(+a!) && Number.isInteger(+b!)) {
    const [big, small] = +a! >= +b! ? [+a!, +b!] : [+b!, +a!];
    const tens = Math.floor(big / 10) * 10;
    if (big > 12 && big < 100 && small > 1 && small <= 12 && big !== tens)
      return `${numeral(small)} times ${tens} is ${numeral(small * tens)}, and ${numeral(small)} times ${
        big - tens
      } is ${numeral(small * (big - tens))}. Add them.`;
  }
  const signs: Readonly<Record<string, string>> = {
    '*': 'times',
    '/': 'over',
    '+': 'plus',
    '-': 'less',
    '^': 'to the',
  };
  const words = tokens.filter((token) => token !== '(' && token !== ')');
  if (words.length > 7) return 'times and over first, then plus and minus, left to right.';
  if (tokens[0] === 'root') return `${numeral(value)} times itself gives you ${tokens[1]}.`;
  if (tokens[0] === 'cuberoot') return `${numeral(value)}, times itself, times itself again, is ${tokens[1]}.`;
  return `Just ${words.map((word) => signs[word] ?? word).join(' ')}, in one go.`;
}

/** "10/10 day", "5-0 at home": nobody asks what these come to. */
const SCORE = /(?:^|\s)\d+[-/]\d+(?=$|[\s.!])/;

/** The answer to a sum that is asked, or to whether one comes to what they say. */
export function solveSum(part: string, raw: string): Solved | undefined {
  const dozens = raw.includes('dozen') ? /^(?:how (?:much|many) (?:is|are|in)|what is) (\d+)$/.exec(part) : null;
  if (dozens) return { move: 'quiz.sum', says: [`${capital(numeral(+dozens[1]!))}.`], short: numeral(+dozens[1]!) };
  const found = sumIn(part);
  if (!found || (SCORE.test(raw) && found.tokens.length === 3 && !/[?=]|\b(?:what|whats|how|is)\b/.test(raw)))
    return undefined;
  const { before, tokens, value } = found;
  const after = found.after.replace(/^, /, '');
  // "in percent what is 1/8" wants a share, which is not what the sum gives.
  if (/%/.test(before + after)) return undefined;
  // "its minus 15 outside"
  const alone = tokens.filter(isNumber).length < 2 && !/root|\^/.test(tokens.join(' '));
  if (!LEADS.test(before) || alone) return undefined;
  const move =
    tokens.includes('root') || tokens.includes('cuberoot') || tokens.includes('^') ? 'quiz.root' : 'quiz.sum';
  const percent = /%|\bpercent\b/.test(part) ? 'quiz.percent' : move;
  if (!Number.isFinite(value))
    return {
      move,
      says: ["You can't. Nothing divides by zero.", 'No answer. Zero refuses to divide anything.'],
      short: 'no answer',
    };
  if (Math.abs(value) >= 1e15 || (value !== 0 && Math.abs(value) < 1e-6))
    return { move, says: ['Too many digits for me to trust myself with.'], short: 'too many digits', sure: 0.7 };
  const into = /\bhow many (?:times|\d)/.test(part) ? Math.floor(value) : value;
  if (into !== value) {
    const over = tidy(value * Number(tokens[2])) - into * Number(tokens[2]);
    const short = `${numeral(into)} times`;
    return { move, says: [`${capital(short)}, with ${numeral(over)} left over.`], short, value: into };
  }
  const about = isRounded(value) ? 'about ' : '';
  const short = about + numeral(value);
  const pick = /^(\d[\d.]*) or (\d[\d.]*)$/.exec(after);
  if (pick) {
    const right = [pick[1]!, pick[2]!].some((one) => Number(one) === tidy(value));
    return {
      move: 'quiz.check',
      says: [`${right ? '' : 'Neither. '}${capital(short)}.`],
      short,
      work: working(found),
      value,
    };
  }
  const claim = CLAIM.exec(after);
  if (claim && !ENDS.test(after)) {
    const right = Math.abs(Number(claim[1]) - value) < 0.006;
    const says = right
      ? [`Yes. ${capital(short)}.`, `${capital(short)}, yes.`]
      : [`No. ${capital(short)}.`, `Not quite. ${capital(short)}.`];
    return { move: 'quiz.check', says, short, work: working(found), value };
  }
  if (!ENDS.test(after)) return undefined;
  const says = [`${capital(short)}.`, `That is ${short}.`];
  if (!about && Math.abs(value) > 20) says.push(`${capital(short)}, by my count.`);
  return { move: percent, says, short, work: working(found), value: tidy(value) };
}

/** What they say with the number before in place of "it": "now double it", "and minus 5", "10% of that". */
export function carriedOn(part: string, value: number): string | undefined {
  const text = part.replace(/^(?:(?:and|now|then|so|what if you|can you|if you|what is|what about) ?)+/, '');
  const whole = /^(double|triple|halve|half|square|cube) (?:it|that|this|the (?:number|answer))(?: again)?$/.exec(text);
  if (whole) {
    const ways: Readonly<Record<string, string>> = {
      ...{ double: `2 * ${value}`, triple: `3 * ${value}`, halve: `${value} / 2`, half: `${value} / 2` },
      ...{ square: `${value} ^ 2`, cube: `${value} ^ 3` },
    };
    return ways[whole[1]!];
  }
  if (/^(?:double|twice|triple)$/.test(text)) return `${text === 'triple' ? 3 : 2} * ${value}`;
  if (/^(?:plus|minus|times|divided by|add|take away|take off|subtract|[-+*/x]) ?\d+(?:\.\d+)?(?: %)?$/.test(text))
    return `${value} ${text}`;
  if (
    new RegExp(
      String.raw`^(?:add|subtract|take|multiply|divide|times|half|double|a? ?\w+ of|\d+(?:\.\d+)? ` +
        String.raw`(?:%|percent) of)\b.*\b(?:it|that)\b`,
    ).test(text)
  )
    return text.replace(/\b(?:it|that)\b/, String(value));
  if (/^(?:it|that) (?:plus|minus|times|divided by|[-+*/x]) \d+(?:\.\d+)?$/.test(text))
    return text.replace(/^(?:it|that)/, String(value));
  return undefined;
}

const isPrime = (value: number): boolean => {
  for (let step = 2; step * step <= value; step++) if (value % step === 0) return false;
  return value > 1;
};
const smallest = (value: number): number => {
  for (let step = 2; step * step <= value; step++) if (value % step === 0) return step;
  return value;
};
const ROMAN: readonly (readonly [string, number])[] = [
  ...([
    ['m', 1000],
    ['cm', 900],
    ['d', 500],
    ['cd', 400],
    ['c', 100],
    ['xc', 90],
    ['l', 50],
  ] as const),
  ...([
    ['xl', 40],
    ['x', 10],
    ['ix', 9],
    ['v', 5],
    ['iv', 4],
    ['i', 1],
  ] as const),
];
const roman = (value: number): string =>
  ROMAN.reduce(([text, left], [mark, worth]) => [text + mark.repeat(Math.floor(left / worth)), left % worth] as const, [
    '',
    value,
  ] as const)[0].toUpperCase();

/** What a number is and how two of them compare: prime, even, bigger, in Roman numerals. */
export function solveNumber(part: string): Solved | undefined {
  const move = 'quiz.number';
  const yesNo = (yes: boolean, more: string): Solved => ({
    move,
    says: [`${yes ? 'Yes' : 'No'}. ${capital(more)}.`],
    short: more,
  });
  let found = /^(?:what is )?(\d+) factorial$/.exec(part);
  if (found && +found[1]! < 13) {
    const value = Array.from({ length: +found[1]! }, (_unused, step) => step + 1).reduce(
      (all, divisor) => all * divisor,
      1,
    );
    return { move, says: [`${capital(numeral(value))}.`], short: numeral(value), value };
  }
  found = /^how many zero(?:e?s)? (?:are |does |is )?(?:there )?(?:in )?(?:a )?(10+)(?: have)?$/.exec(part);
  if (found) {
    const many = numeral(found[1]!.length - 1);
    return { move, says: [`${capital(many)}.`], short: many, value: found[1]!.length - 1 };
  }
  found = /^is (\d+) (?:a )?prime(?: number)?(?: or not)?$/.exec(part);
  if (found && +found[1]! < 1e9) {
    const value = +found[1]!;
    if (value < 2) return yesNo(false, 'primes start at two');
    const factor = smallest(value);
    return isPrime(value)
      ? yesNo(true, `${numeral(value)} is prime`)
      : yesNo(false, `${numeral(factor)} times ${numeral(value / factor)} makes ${numeral(value)}`);
  }
  found = /^is (\d+) (?:an? )?(even|odd)(?: number)?(?: or (?:odd|even))?$/.exec(part);
  if (found) {
    const kind = +found[1]! % 2 ? 'odd' : 'even';
    return / or /.test(part)
      ? { move, says: [`${capital(kind)}.`], short: kind }
      : yesNo(kind === found[2], `${found[1]!} is ${kind}`);
  }
  found = /^is (\d+) (?:divisible by|a multiple of) (\d+)$/.exec(part);
  if (found && +found[2]!) {
    const [value, factor] = [+found[1]!, +found[2]!];
    return value % factor
      ? yesNo(false, `${numeral(value % factor)} left over`)
      : yesNo(true, `${numeral(value / factor)} times over`);
  }
  found =
    new RegExp(
      String.raw`^(?:what|which)(?: number)?(?: is| one is)? (?:the )?(bigger|larger|more|higher|` +
        String.raw`greater|smaller|less|lower)(?: number)?[ ,:]+(.+?) or (.+?)$`,
    ).exec(part) ??
    new RegExp(
      String.raw`^(?:is )?()(.+?) (?:or|vs) (.+?)[ ,]+(?:which|what)(?: one)?(?: is)? (?:the ` +
        String.raw`)?(bigger|larger|more|higher|greater|smaller|less|lower)$`,
    ).exec(part);
  if (found) {
    const [one, other] = [worthOf(found[2]!), worthOf(found[3]!)];
    if (one === undefined || other === undefined) return undefined;
    if (one === other) return { move, says: ['Neither. They come to the same.'], short: 'the same' };
    const low = /smaller|less|lower/.test(found[1] || found[4]!);
    const say = ((low ? one < other : one > other) ? found[2]! : found[3]!).replace(/ ([/+*-]) /g, '$1');
    return {
      move,
      says: [`${say}.`, `That would be ${say}.`],
      short: say,
      work: `line the two up and compare from the front.`,
    };
  }
  found = /^is (.+?) (?:the same as|equal to|equal|as much as) (.+)$/.exec(part);
  if (found) {
    const [one, other] = [worthOf(found[1]!), worthOf(found[2]!)];
    if (one === undefined || other === undefined) return undefined;
    if (Math.abs(one - other) < 1e-9) return yesNo(true, 'they come to the same');
    return yesNo(false, `${(one > other ? found[1]! : found[2]!).replace(/ ([/+*-]) /g, '$1')} is the bigger`);
  }
  found = /^(?:is) (.+?) (bigger|larger|more|higher|greater|smaller|less|lower) than (.+)$/.exec(part);
  if (found) {
    const [one, other] = [worthOf(found[1]!), worthOf(found[3]!)];
    if (one === undefined || other === undefined) return undefined;
    const low = /smaller|less|lower/.test(found[2]!);
    const more = one === other ? 'they are the same' : `${one > other ? found[1] : found[3]} is the bigger`;
    return yesNo(low ? one < other : one > other, more);
  }
  found = /^(?:what is |write |how do you write |convert )?(\d+) (?:in|to|as) roman(?: numerals?)?$/.exec(part);
  if (found && +found[1]! > 0 && +found[1]! < 4000) {
    const say = roman(+found[1]!);
    // Four capitals in a row read as shouting, and the letters read better apart.
    const apart = say.length > 3 ? say.split('').join(' ') : say;
    return { move, says: [`${apart}.`], short: apart };
  }
  found = /^what (?:number )?is ([mdclxvi]{2,})(?: in (?:numbers?|digits|normal numbers?|roman(?: numerals?)?))?$/.exec(
    part,
  );
  if (found) {
    let [left, value] = [found[1]!, 0];
    for (const [mark, worth] of ROMAN)
      while (left.startsWith(mark)) [left, value] = [left.slice(mark.length), value + worth];
    if (!left && roman(value).toLowerCase() === found[1])
      return { move, says: [`${capital(numeral(value))}.`], short: numeral(value), value };
  }
  found = /^(?:what is |convert )?(\d+) (?:in|to) binary$/.exec(part);
  if (found && +found[1]! < 256) {
    const say = (+found[1]!).toString(2);
    return { move, says: [`${say}.`], short: say };
  }
  found = /^(?:what is |what are )?(?:the )?(average|mean) of ([\d ,.]+(?:and \d[\d.]*)?)$/.exec(part);
  if (found) {
    const all = (found[2]!.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
    const mean = all.reduce((sum, one) => sum + one, 0) / all.length;
    const short = (isRounded(mean) ? 'about ' : '') + numeral(mean);
    if (all.length > 1)
      return {
        move,
        says: [`${capital(short)}.`],
        short,
        value: mean,
        work: `add them up and share by ${numeral(all.length)}.`,
      };
  }
  found = /^(?:what (?:are|is) )?(?:the )?(?:factors|divisors) of (\d+)$/.exec(part);
  if (found && +found[1]! > 0 && +found[1]! <= 400) {
    const all = Array.from({ length: +found[1]! }, (_unused, spot) => spot + 1).filter(
      (factor) => +found[1]! % factor === 0,
    );
    if (all.length <= 12) return { move, says: [`${all.join(', ')}.`], short: all.join(', ') };
  }
  return undefined;
}

/** A number, or a small sum such as 3/4. */
function worthOf(text: string): number | undefined {
  const plain = text.replace(/^(?:a|an|the) /, '').trim();
  if (isNumber(plain)) return Number(plain);
  const part = new RegExp(`^(?:(\\d+) )?(${PART})$`).exec(plain);
  if (part) return Number(part[1] ?? 1) / PARTS[part[2]!]!;
  const found = sumIn(plain);
  return found && !found.before && !found.after ? found.value : undefined;
}

/** What share one number is of another: "what percent of 80 is 20", "15 out of 20 as a percent". */
export function solvePercent(part: string): Solved | undefined {
  const text = part.replace(/\bper ?cent\b/g, '%');
  const move = 'quiz.percent';
  const told = (value: number, tail: string, work: string): Solved => {
    const short = `${isRounded(value) ? 'about ' : ''}${numeral(value)} percent`;
    return { move, says: [`${capital(short)}${tail}.`], short, work, value };
  };
  const pair =
    /^(?:what|how many) (?:is the )?%(?: age)? (?:of|is) (\d[\d.]*) (?:is|out of|of) (\d[\d.]*)$/.exec(text) ??
    new RegExp(
      String.raw`^(?:what is |(?:if )?i (?:got|get|won|hit|made|lost) )?(\d[\d.]*) (?:is what % of|out of|` +
        String.raw`as a % of|is how ` +
        String.raw`many % of) (\d[\d.]*)(?:,? (?:as|in)(?: an?)? %|,? what %(?: is (?:that|it))?|,? ` +
        String.raw`what is that (?:as|in) (?:an? )?%)?$`,
    ).exec(text);
  if (pair && /%/.test(text) && !/% of \d+ is/.test(text.replace('what % of', ''))) {
    const flip = /% of \d/.test(text) && /^what|^how/.test(text) && / is \d[\d.]*$/.test(text);
    const [some, all] = flip ? [+pair[2]!, +pair[1]!] : [+pair[1]!, +pair[2]!];
    if (all) return told((some / all) * 100, '', `${some} over ${all}, times a hundred.`);
  }
  const flip = /^in %,? (?:what is )?(\d+) \/ (\d+)$/.exec(text);
  if (flip && +flip[2]!) return told((+flip[1]! / +flip[2]!) * 100, '', `${flip[1]} over ${flip[2]}, times a hundred.`);
  const piece = /^(?:what is |write |convert )?(\d+) \/ (\d+) (?:as|in|to) (?:an? )?%(?: age)?$/.exec(text);
  if (piece && +piece[2]!)
    return told((+piece[1]! / +piece[2]!) * 100, '', `${piece[1]} over ${piece[2]}, times a hundred.`);
  const change = /(?:from|went) (\d[\d.]*) to (\d[\d.]*)/.exec(text);
  if (change && /%/.test(text) && /^(?:what|how|from|by|%)/.test(text) && +change[1]!) {
    const value = ((+change[2]! - +change[1]!) / +change[1]!) * 100;
    return told(Math.abs(value), value < 0 ? ' down' : ' up', 'the change over where it began, times a hundred.');
  }
  const base =
    /^(\d[\d.]*) is (\d[\d.]*) % of what(?: number)?$/.exec(text) ??
    /^(\d[\d.]*) is (\d[\d.]*) % of (?:a|which) number/.exec(text);
  if (base && +base[2]!) {
    const value = +base[1]! / (+base[2]! / 100);
    return {
      move,
      says: [`${capital(numeral(value))}.`],
      short: numeral(value),
      value,
      work: `${base[1]} over ${base[2]}, times a hundred.`,
    };
  }
  return undefined;
}
