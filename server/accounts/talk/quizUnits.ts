// Changing units and how many of one make another: "5 miles in km", "how many ounces in a pound", "70 f in c". What is
// exact is said exactly, and the rest is rounded the way a person would and called "about".
import { capital, numeral, type Solved, tidy } from './quizWords.ts';

interface Unit {
  readonly outOf: 'length' | 'mass' | 'volume' | 'time' | 'data' | 'speed';
  /** How many of the kind's own small measure it is: meters, grams, milliliters, seconds, megabytes, km an hour. */
  readonly size: number;
  readonly one: string;
  readonly many: string;
}
const unit = (kind: Unit['outOf'], size: number, one: string, many = `${one}s`): Unit => ({
  outOf: kind,
  size,
  one,
  many,
});
const UNITS: readonly (readonly [string, Unit])[] = [
  ['mm millimeter millimeters millimetre millimetres', unit('length', 0.001, 'millimeter')],
  ['cm cms centimeter centimeters', unit('length', 0.01, 'centimeter')],
  ['m meter meters', unit('length', 1, 'meter')],
  ['km kms kilometer kilometers', unit('length', 1000, 'kilometer')],
  ['inch inches', unit('length', 0.0254, 'inch', 'inches')],
  ['ft foot feet', unit('length', 0.3048, 'foot', 'feet')],
  ['yd yard yards', unit('length', 0.9144, 'yard')],
  ['mile miles mi', unit('length', 1609.344, 'mile')],
  ['mg milligram milligrams', unit('mass', 0.001, 'milligram')],
  ['g gram grams', unit('mass', 1, 'gram')],
  ['kg kgs kilo kilos kilogram kilograms', unit('mass', 1000, 'kilo')],
  ['oz ounce ounces', unit('mass', 28.349523125, 'ounce')],
  ['lb lbs pound pounds', unit('mass', 453.59237, 'pound')],
  ['stone stones', unit('mass', 6350.29318, 'stone', 'stone')],
  ['tonne tonnes ton tons', unit('mass', 1e6, 'metric ton')],
  ['ml milliliter milliliters millilitre millilitres', unit('volume', 1, 'milliliter')],
  ['l liter liters', unit('volume', 1000, 'liter')],
  ['cup cups', unit('volume', 236.588, 'cup')],
  ['pint pints', unit('volume', 473.176, 'pint')],
  ['quart quarts', unit('volume', 946.353, 'quart')],
  ['gallon gallons', unit('volume', 3785.41, 'gallon')],
  ['tablespoon tablespoons tbsp', unit('volume', 14.7868, 'tablespoon')],
  ['teaspoon teaspoons tsp', unit('volume', 4.92892, 'teaspoon')],
  ['second seconds', unit('time', 1, 'second')],
  ['minute minutes', unit('time', 60, 'minute')],
  ['hour hours', unit('time', 3600, 'hour')],
  ['day days', unit('time', 86400, 'day')],
  ['week weeks', unit('time', 604800, 'week')],
  ['fortnight fortnights', unit('time', 1209600, 'fortnight')],
  ['year years', unit('time', 31536000, 'year')],
  ['decade decades', unit('time', 315360000, 'decade')],
  ['century centuries', unit('time', 3153600000, 'century', 'centuries')],
  ['mb megabyte megabytes', unit('data', 1, 'megabyte')],
  ['gb gig gigs gigabyte gigabytes', unit('data', 1000, 'gigabyte')],
  ['tb terabyte terabytes', unit('data', 1e6, 'terabyte')],
  ['kmh kph', unit('speed', 1, 'kilometer an hour', 'kilometers an hour')],
  ['mph', unit('speed', 1.609344, 'mile an hour', 'miles an hour')],
];
const BY_NAME = new Map(UNITS.flatMap(([names, one]) => names.split(' ').map((name) => [name, one] as const)));
const NAME = `(${[...BY_NAME.keys()].toSorted((a, b) => b.length - a.length).join('|')})`;
const MANY = String.raw`(a|an|1|half an?|\d+(?:\.\d+)?)`;
/** Months do not come in one length, so these are said as people say them. */
const SET: Readonly<Record<string, string>> = {
  ...{ 'week year': '52 weeks, and a day over', 'month year': 'twelve', 'day month': '30 or 31, and 28 in February' },
  ...{ 'quarter year': 'four', 'byte kilobyte': '1,000, or 1,024 if you ask the machine' },
  ...{ 'week month': 'a bit over four', 'year century': '100', 'year decade': 'ten', 'year millennium': '1,000' },
  ...{
    'day year': '365, and one more in a leap year',
    'season year': 'four',
    'day fortnight': '14',
    'egg dozen': 'twelve',
  },
  ...{
    'decade century': 'ten',
    'hour day': '24',
  },
  ...{ 'thing dozen': 'twelve', 'century millennium': 'ten', 'degree circle': '360' },
};
/** A pair everybody knows by another number than the sum gives, or that the two sides of the sea count differently. */
const DIFFERS: Readonly<Record<string, string>> = {
  'milliliter pint': 'About 473 for an American pint, 568 for a British one.',
  'milliliter cup': 'About 240.',
  'milliliter tablespoon': 'About 15.',
  'milliliter teaspoon': 'About five.',
  'liter gallon': 'About 3.8 in an American gallon, 4.5 in a British one.',
  'pint gallon': 'Eight.',
  'cup pint': 'Two.',
  'quart gallon': 'Four.',
  'cup gallon': '16.',
  'tablespoon cup': '16.',
  'cup quart': 'Four.',
  'pint quart': 'Two.',
  'teaspoon tablespoon': 'Three.',
  'pound metric ton': 'About 2,205 in a metric ton, 2,000 in an American one.',
};

const amount = (word: string) => (/^half/.test(word) ? 0.5 : /^an?$/.test(word) ? 1 : Number(word));
const said = (value: number, { one, many }: Unit) => `${numeral(value)} ${value === 1 ? one : many}`;
/** As near as anybody would say it: whole from fifty up, and one place below. */
function near(value: number): { readonly value: number; readonly about: boolean } {
  const exact = tidy(value);
  if (Math.abs(exact - value) < 1e-9 * Math.max(1, value)) return { value: exact, about: false };
  const places = value >= 50 ? 1 : value >= 1 ? 10 : 100;
  return { value: value < 0.05 ? tidy(value) : Math.round(value * places) / places, about: true };
}

const made = (short: string, work?: string, value?: number): Solved => ({
  ...{ move: 'quiz.unit', says: [`${capital(short)}.`, `That is ${short}.`], short },
  ...(work && { work }),
  ...(value !== undefined && { value }),
});

const DEGREES = String.raw`((?:minus |- ?)?\d+(?:\.\d+)?) ?(?:° ?|degrees? )?`;
function heat(part: string): Solved | undefined {
  const scale = String.raw`(c|f|celsius|centigrade|fahrenheit|farenheit|fahrenheight)`;
  const found = new RegExp(`${DEGREES}${scale} (?:in|to|into|as|is what in) (?:degrees? )?${scale}$`).exec(part);
  const lone = new RegExp(`${DEGREES}(celsius|centigrade|fahrenheit) (?:is what|in the other one)$`).exec(part);
  const match = found ?? lone;
  if (!match) return undefined;
  const from = match[2]!.startsWith('f') ? 'f' : 'c';
  if (found && found[3]!.startsWith('f') === (from === 'f')) return undefined;
  const value = Number(match[1]!.replace('minus', '-').replace(' ', ''));
  const other = from === 'f' ? ((value - 32) * 5) / 9 : (value * 9) / 5 + 32;
  const round = Math.round(other);
  const about = Math.abs(round - other) > 1e-9 ? 'about ' : '';
  const short = `${about}${numeral(round)} ${from === 'f' ? 'Celsius' : 'Fahrenheit'}`;
  return made(
    short,
    from === 'f' ? 'take off 32, then five ninths of that.' : 'nine fifths of it, then add 32.',
    round,
  );
}

/** "6 foot 2 in cm" and "180 cm in feet", which comes out as feet and inches. */
function height(part: string): Solved | undefined {
  const tall = new RegExp(
    String.raw`\b(\d) ?(?:ft|foot|feet|') ?(\d{1,2})(?: ?(?:inches|inch|in|"))? (?:in|to|into|as) ` +
      String.raw`(cm|centimeters?|m|meters?)$`,
  ).exec(part);
  if (tall) {
    const size = (+tall[1]! * 12 + +tall[2]!) * 2.54;
    const short = tall[3]!.startsWith('c')
      ? `about ${Math.round(size)} centimeters`
      : `about ${(size / 100).toFixed(2)} meters`;
    return made(short, 'twelve inches to the foot, 2.54 centimeters to the inch.');
  }
  const feet = new RegExp(
    String.raw`\b(\d{2,3}|\d\.\d+) ?(cm|centimeters?|m|meters?) (?:tall )?(?:in|to|into|as) ` +
      String.raw`(?:feet|foot|ft)(?: and inches)?$`,
  ).exec(part);
  if (!feet) return undefined;
  const inches = Math.round((+feet[1]! * (feet[2]!.startsWith('c') ? 1 : 100)) / 2.54);
  if (inches > 96 || inches < 36) return undefined;
  const over = inches % 12;
  return made(
    `about ${numeral(Math.floor(inches / 12))} foot${over ? ` ${numeral(over)}` : ''}`,
    '2.54 centimeters to the inch.',
  );
}

const HOW_MANY = new RegExp(
  `^how many ([a-z]+)s?(?: are| is| does| do| have| has| make up| make| go| fit)*(?: there)? ?(?:in(?:to)? )?` +
    `${MANY} ([a-z]+)(?: have| has| make)?$`,
);
const INTO = new RegExp(`(?:^|\\b(?:is|convert|are|as|what|change|turn) )${MANY} ?${NAME} (?:in|to|into|as) ${NAME}$`);

export function solveUnit(given: string): Solved | undefined {
  const part = given
    .replace(/\bkm ?\/ ?h\b|\bkm an hour\b|\bkilometers (?:an|per) hour\b/g, 'kmh')
    .replace(/\bmiles (?:an|per) hour\b/g, 'mph')
    .replace(/ " ?/g, ' inches ');
  const other = heat(part) ?? height(part);
  if (other) return other;
  const asked = HOW_MANY.exec(part) ?? undefined;
  const turned = asked ? undefined : INTO.exec(part);
  const [small, many, large] = asked
    ? [asked[1]!, asked[2]!, asked[3]!]
    : turned
      ? [turned[3]!, turned[1]!, turned[2]!]
      : [];
  if (!small || !many || !large) return undefined;
  const key = `${small
    .replace(/(?<=centur)ies$/, '')
    .replace(/s$/, '')
    .replace(/^centur$/, 'century')} ${large.replace(/s$/, '')}`;
  if (key === 'month year' && amount(many) !== 1) return made(numeral(amount(many) * 12), 'twelve to the year.');
  const fixed = amount(many) === 1 ? SET[key] : undefined;
  if (fixed) return made(fixed);
  const [to, from] = [BY_NAME.get(small) ?? BY_NAME.get(`${small}s`), BY_NAME.get(large)];
  if (!to || !from || to === from || to.outOf !== from.outOf) return undefined;
  const differs = amount(many) === 1 ? DIFFERS[`${to.one} ${from.one}`] : undefined;
  if (differs) return { move: 'quiz.unit', says: [differs], short: differs.replace(/\.$/, '') };
  // An American ton is 2,000 pounds, and a year is not quite 365 days: neither goes into a sum unasked.
  const { value, about } = near((amount(many) * from.size) / to.size);
  const short = `${about ? 'about ' : ''}${asked && !about ? numeral(value) : said(value, to)}`;
  const each = near(from.size / to.size);
  const work = `${each.about ? 'about ' : ''}${numeral(each.value)} ${to.many} to the ${from.one}.`;
  return made(short, work, value);
}
