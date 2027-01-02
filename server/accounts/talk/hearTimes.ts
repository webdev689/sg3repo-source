// Numbers and times: how many of what, how much, how far, how long, and when. A clock time is counted in minutes from
// midnight as it was written, with "am" or "pm" for its unit where the line says which; a date's number is its day of
// the month; an age counts years or months.
import { isWordy, kindOf, nameOf, set } from './hearLexicon.ts';
import { entity, type Finding } from './hearFinding.ts';
import { NUMBERS, ORDINALS } from './hearTags.ts';
import type { Token } from './hearWords.ts';
import type { Kind } from './types.ts';

const UNITS: readonly (readonly [Kind, string, ReadonlySet<string>])[] = [
  ['span', 'second', set('second sec s')],
  ['span', 'minute', set('minute min')],
  ['span', 'hour', set('hour hr h')],
  ['span', 'day', set('day')],
  ['span', 'night', set('night')],
  ['span', 'week', set('week wk')],
  ['span', 'fortnight', set('fortnight')],
  ['span', 'month', set('month')],
  ['span', 'year', set('year yr')],
  ['span', 'decade', set('decade')],
  ['money', 'credit', set('credit cred creds')],
  ['money', 'dollar', set('dollar buck $')],
  ['money', 'pound', set('pound quid £')],
  ['money', 'euro', set('euro €')],
  ['money', 'cent', set('cent penny pence p')],
  ['distance', 'meter', set('meter m')],
  ['distance', 'kilometer', set('kilometer km')],
  ['distance', 'mile', set('mile mi')],
  ['distance', 'foot', set('foot ft')],
  ['distance', 'yard', set('yd')],
  ['distance', 'inch', set('inch')],
  ['distance', 'centimeter', set('centimeter cm')],
];
const unitOf = (word: string, lemma = word) =>
  UNITS.find(([, , ways]) => ways.has(word) || ways.has(lemma) || ways.has(word.replace(/s$/, '')));

const WEEKDAYS = set('monday tuesday wednesday thursday friday saturday sunday');
const DAYS = set('today tonight tomorrow yesterday');
const PARTS = set('morning afternoon evening night');
const MONTHS = set(
  'january february march april may june july august september october november december jan feb apr jul ' +
    'aug sept oct nov dec',
);
const WHICH = /^(?:this|last|next|every|each|that)$/;
const CLOCKED = /^(?:at|by|until|till|til|since|around|about|from|before|after|is|it|almost|nearly|like|past)$/;
const LABELS =
  /^(?:day|week|minute|level|part|number|chapter|room|gate|round|wave|step|stage|year|grade|season|episode)$/;
const PARTICLE = /^(?:up|down|out|off|in|on|back|away|over|at|me|us|you|it|them)$/;
const HALF = /^(?:am|pm)$/;

const dayOf = (token: Token | undefined): string | undefined => {
  if (!token) return undefined;
  const one = token.word.replace(/(?:'s|s)$/, '');
  return WEEKDAYS.has(token.word) || DAYS.has(token.word) ? token.word : WEEKDAYS.has(one) ? one : undefined;
};

/** A number that begins at a word, with how many words it takes. */
function numberAt(
  words: readonly Token[],
  spot: number,
): { readonly value: number; readonly size: number } | undefined {
  const word = words[spot]?.word;
  if (!word) return undefined;
  const digits = /^[$£€]?(\d[\d,]*(?:\.\d+)?)(k?)$/.exec(word);
  if (digits) return { value: Number(digits[1]!.replaceAll(',', '')) * (digits[2] ? 1000 : 1), size: 1 };
  const first = NUMBERS.get(word);
  if (first === undefined) return undefined;
  let [value, size] = [first, 1];
  const next = NUMBERS.get(words[spot + 1]?.word ?? '');
  if (next !== undefined && ((first >= 20 && first < 100 && next < 10) || next >= 100)) {
    value = next >= 100 ? first * next : first + next;
    size = 2;
  }
  return { value, size };
}

/** Whether the words after a number go on to say what it counts. */
const goesOn = (token: Token | undefined) =>
  !!token &&
  /^(?:noun|adjective|number)$/.test(token.tag) &&
  !dayOf(token) &&
  !/^(?:sharp|ish|max|tops|latest|works?|suits?|sounds?|instead)$/.test(token.word);

/** Clock times: "quarter to 2", "9.30", "6am", "8 in the evening", "at 4". */
function clock(finding: Finding, spot: number): number {
  const { words } = finding;
  const word = words[spot]!.word;
  const before = words[spot - 1]?.word ?? '';
  const add = (to: number, minutes: number, unit?: string, head = word) => {
    entity(finding, 'time', spot, to, { head, value: minutes, ...(unit ? { unit } : {}) });
    return to;
  };
  const spell = (from: number, to: number) =>
    words
      .slice(from, to)
      .map((token) => token.word)
      .join(' ');
  /** The hour's half of the day, where the words after it say so. */
  const late = (numberAt(words, spot)?.value ?? 12) < 6;
  const half = (to: number): readonly [number, string | undefined] => {
    const [next, second, third] = [words[to]?.word ?? '', words[to + 1]?.word ?? '', words[to + 2]?.word ?? ''];
    if (HALF.test(next) && second !== 'i') return [to + 1, next];
    if (/^o'?clock$/.test(next)) return half(to + 1)[1] ? half(to + 1) : [to + 1, undefined];
    if (next === 'in' && second === 'the' && PARTS.has(third))
      return [to + 3, third === 'morning' || (third === 'night' && late) ? 'am' : 'pm'];
    if (/^(?:this|tomorrow|tonight)$/.test(next))
      return [to, second === 'morning' ? 'am' : next === 'tonight' || PARTS.has(second) ? 'pm' : undefined];
    return [to, undefined];
  };
  const minutes = (hour: number, minute: number, unit?: string) =>
    ((unit ? (hour % 12) + (unit === 'pm' ? 12 : 0) : hour) * 60 + minute) % 1440;
  if (/^(?:noon|midday|midnight)$/.test(word))
    return add(spot + 1, word === 'midnight' ? 0 : 720, word === 'midnight' ? 'am' : 'pm');
  // "quarter to 2", "twenty past twelve", "half 7".
  const part = word === 'quarter' ? 15 : word === 'half' ? 30 : (numberAt(words, spot)?.value ?? NaN);
  if (part % 5 === 0 && part > 0 && part <= 30) {
    let to = spot + 1;
    if (/^(?:min|mins|minute|minutes)$/.test(words[to]?.word ?? '')) to++;
    const side = words[to]?.word ?? '';
    const hour = numberAt(words, /^(?:to|past)$/.test(side) ? to + 1 : to);
    const sure = word === 'quarter' || word === 'half' || CLOCKED.test(before);
    if (hour && hour.value >= 1 && hour.value <= 12 && sure && !goesOn(words[to + 1 + hour.size])) {
      if (/^(?:to|past)$/.test(side)) {
        const [end, unit] = half(to + 1 + hour.size);
        return add(
          end,
          minutes(hour.value, side === 'past' ? part : -part, unit),
          unit,
          spell(spot, to + 1 + hour.size),
        );
      }
      if (word === 'half' && to === spot + 1)
        return add(to + hour.size, minutes(hour.value, 30), undefined, spell(spot, to + hour.size));
    }
  }
  const glued = /^(\d{1,2})(?:[.:](\d\d))?(am|pm)$/.exec(word);
  if (glued && +glued[1]! <= 12) return add(spot + 1, minutes(+glued[1]!, +(glued[2] ?? 0), glued[3]), glued[3]);
  const split = /^(\d{1,2})([.:])(\d\d)$/.exec(word);
  if (split && +split[1]! < 24 && +split[3]! < 60) {
    const [end, unit] = half(spot + 1);
    if (split[2] === ':' || ((CLOCKED.test(before) || unit) && !goesOn(words[spot + 1])))
      return add(end, minutes(+split[1]!, +split[3]!, unit), unit);
  }
  const bare = numberAt(words, spot);
  if (!bare || !Number.isInteger(bare.value) || bare.value < 1 || bare.value > 24 || /^[$£€]/.test(word)) return spot;
  const [end, unit] = half(spot + bare.size);
  if (end > spot + bare.size) return add(end, minutes(bare.value, 0, unit), unit);
  if (goesOn(words[end]) || /^(?:of|%|percent|x|\/|out|to)$/.test(words[end]?.word ?? '') || bare.value > 12)
    return spot;
  const dayed = finding.entities.some(({ kind }) => kind === 'day') || !!unit;
  const sure =
    /^(?:at|til|till|until|since)$/.test(before) ||
    (dayed && /^(?:by|around|about|before|after|still|it|for)$/.test(before));
  return sure && word !== 'one' ? add(end, minutes(bare.value, 0, unit), unit) : spot;
}

/** Days and dates: "tonight", "next friday", "this morning", "the 14th", "march 3", "in june". */
function calendar(finding: Finding, spot: number): number {
  const { words } = finding;
  const { word } = words[spot]!;
  const [before, next] = [words[spot - 1]?.word ?? '', words[spot + 1]?.word ?? ''];
  const from = WHICH.test(before) ? spot - 1 : spot;
  const day = dayOf(words[spot]);
  if (day) {
    const to = PARTS.has(next) ? spot + 2 : spot + 1;
    entity(finding, 'day', from, to, { head: day });
    return to;
  }
  if (WHICH.test(before) && (PARTS.has(word) || word === 'weekend')) {
    entity(finding, 'day', from, spot + 1, { head: word });
    return spot + 1;
  }
  if (word === 'weekend' && before === 'the') {
    entity(finding, 'day', spot, spot + 1, { head: word });
    return spot + 1;
  }
  if (/^(?:this|last|next)$/.test(before) && /^(?:week|month|year)$/.test(word)) {
    entity(finding, 'date', from, spot + 1, { head: word });
    return spot + 1;
  }
  const ordinal = (token: Token | undefined) => {
    const found = /^(\d{1,2})(?:st|nd|rd|th)$/.exec(token?.word ?? '');
    return found && +found[1]! >= 1 && +found[1]! <= 31 ? +found[1]! : undefined;
  };
  const dayNumber = (token: Token | undefined) =>
    ordinal(token) ?? (/^\d{1,2}$/.test(token?.word ?? '') && +token!.word <= 31 ? +token!.word : undefined);
  const isMonth = (token: Token | undefined) => !!token && MONTHS.has(token.word);
  if (isMonth(words[spot])) {
    const number = dayNumber(words[spot + 1]);
    const sure =
      !/^(?:march|may|august)$/.test(word) || /^(?:in|of|since|last|next|this|by|until|early|late|mid)$/.test(before);
    if (!sure && number === undefined) return spot;
    const to = number === undefined ? spot + 1 : spot + 2;
    entity(finding, 'date', from, to, { head: word, ...(number === undefined ? {} : { value: number }) });
    return to;
  }
  const number = dayNumber(words[spot]);
  if (number !== undefined) {
    const month = next === 'of' ? spot + 2 : spot + 1;
    if (
      isMonth(words[month]) &&
      !(words[month]!.word === 'may' && next !== 'of' && ordinal(words[spot]) === undefined)
    ) {
      entity(finding, 'date', spot, month + 1, { head: words[month]!.word, value: number });
      return month + 1;
    }
  }
  const nth =
    ordinal(words[spot]) ??
    (ORDINALS.includes(word) && before === 'the' && words[spot - 2]?.word === 'on'
      ? ORDINALS.indexOf(word) + 1
      : undefined);
  if (
    nth !== undefined &&
    /^(?:the|\*|on|by|)$/.test(before) &&
    !/^(?:noun|adjective|number|verb)$/.test(words[spot + 1]?.tag ?? '') &&
    !/^(?:one|time|of)$/.test(next)
  ) {
    entity(finding, 'date', spot, spot + 1, { head: word, value: nth });
    return spot + 1;
  }
  return spot;
}

/** What is counted or measured: "12 seats", "3 hours each way", "50m", "20 bucks", "an hour and a half". */
function amount(finding: Finding, spot: number): number {
  const { words } = finding;
  const { word } = words[spot]!;
  const before = words[spot - 1]?.word ?? '';
  const measure = (to: number, value: number | undefined, kind: Kind, unit: string) => {
    entity(finding, kind, spot, to, { head: unit, unit, ...(value === undefined ? {} : { value }) });
    return to;
  };
  const glued = /^([$£€]?)(\d+(?:[.,]\d+)*)([a-z]{1,4}|%)?$/.exec(word);
  if (glued?.[1]) return measure(spot + 1, numberAt(words, spot)?.value, 'money', unitOf(glued[1])![1]);
  if (glued?.[3] && glued[3] !== 'k' && !/^(?:st|nd|rd|th|am|pm)$/.test(glued[3])) {
    const value = Number(glued[2]!.replaceAll(',', ''));
    if (glued[3] === 'yo') return measure(spot + 1, value, 'number', 'year');
    const unit = unitOf(glued[3]);
    return measure(spot + 1, value, unit?.[0] ?? 'number', unit?.[1] ?? glued[3]);
  }
  // "an hour", "half an hour", "a couple of weeks", "a few days".
  if (/^(?:a|an|half|couple|few)$/.test(word)) {
    let to = spot;
    let value: number | undefined = 1;
    if (words[to]?.word === 'half') [to, value] = [to + 1, 0.5];
    if (/^an?$/.test(words[to]?.word ?? '')) to++;
    if (words[to]?.word === 'couple') [to, value] = [words[to + 1]?.word === 'of' ? to + 2 : to + 1, 2];
    else if (words[to]?.word === 'few') [to, value] = [to + 1, undefined];
    const unit = unitOf(words[to]?.word ?? '', words[to]?.lemma);
    if (unit?.[0] !== 'span' || to === spot || /^(?:once|twice|time|times|days|hours|nights|shifts)$/.test(before))
      return spot;
    if (value === 1 && /^(?:second|minute|day|night)$/.test(unit[1])) return spot;
    to++;
    if (
      value !== undefined &&
      words[to]?.word === 'and' &&
      words[to + 1]?.word === 'a' &&
      words[to + 2]?.word === 'half'
    )
      [to, value] = [to + 3, value + 0.5];
    return measure(to, value, unit[0], unit[1]);
  }
  const number = numberAt(words, spot);
  if (!number) return spot;
  const to = spot + number.size;
  const after = words[to];
  if (
    word === 'one' &&
    (!after ||
      after.tag !== 'noun' ||
      /^(?:day|thing|time|night|more)$/.test(after.word) ||
      /^(?:article|adjective|question|not)$/.test(words[spot - 1]?.tag ?? ''))
  )
    return spot;
  const unit =
    after && (after.word === 'm' || after.word.length > 1 || after.word === 's')
      ? unitOf(after.word, after.lemma)
      : undefined;
  const age = /^(?:old)$/;
  if (unit) {
    let [end, value] = [to + 1, number.value];
    if (words[end]?.word === 'and' && words[end + 1]?.word === 'a' && words[end + 2]?.word === 'half')
      [end, value] = [end + 3, value + 0.5];
    if (age.test(words[end]?.word ?? '')) return measure(end + 1, value, 'number', unit[1]);
    return measure(end, value, unit[0], unit[1]);
  }
  if (after?.word === '%' || after?.word === 'percent') return measure(to + 1, number.value, 'number', 'percent');
  // "she is 11": an age, where nothing it could count comes after it.
  const two = words[spot - 2];
  const living =
    /^(?:he|she|i)$/.test(two?.word ?? '') ||
    (!!two?.cap && !two.first) ||
    (!!two && nameOf(two.word) !== undefined && !isWordy(two.word)) ||
    /^(?:person|animal)$/.test(kindOf(two?.word ?? '', two?.lemma) ?? '');
  const aged = (/^(?:is|am|was)$/.test(before) && living) || /^(?:turned|turning|turns|aged|age)$/.test(before);
  if (aged && !goesOn(after) && number.value < 120 && after?.word !== 'of')
    return measure(to, number.value, 'number', 'year');
  // The noun it counts, past the words that describe it.
  let end = to;
  while (words[end]?.tag === 'adjective' && end < to + 3) end++;
  const plural = words[end];
  // "12 kills" are things, though "kills" is a verb elsewhere.
  if (plural?.tag === 'verb' && number.value !== 1 && plural.word === `${plural.lemma}s`) plural.tag = 'noun';
  const counted = /^(?:more|less|left|each|total|other|others|so)$/.test(plural?.word ?? '') ? undefined : plural;
  if (word === 'one' && (PARTS.has(counted?.word ?? '') || counted?.word === 'thing')) return spot;
  const named = (token: Token | undefined) =>
    !!token && (nameOf(token.word) !== undefined || (token.cap && !token.first));
  // "minute 2", "level 18", and "what if 2 show up", where the word after the number is what they do.
  const label = LABELS.test(words[spot - 1]?.lemma ?? '');
  const does =
    number.value !== 1 &&
    counted?.can.includes('v') &&
    counted.word === counted.lemma &&
    PARTICLE.test(words[end + 1]?.word ?? '');
  if (counted?.tag === 'noun' && !dayOf(counted) && !PARTS.has(counted.word) && !label && !does && !named(counted)) {
    let last = end;
    while (
      words[last + 1]?.tag === 'noun' &&
      last < end + 2 &&
      !dayOf(words[last + 1]) &&
      !named(words[last + 1]) &&
      words[last]!.word === words[last]!.lemma
    )
      last++;
    const noun = words[last]!;
    // "2 medpatches": the game's own name was found before the number.
    const held = finding.taken[last];
    const unit = typeof held === 'object' ? held.head : noun.lemma;
    entity(finding, 'number', spot, last + 1, { head: unit, unit, value: number.value }, to);
    return to;
  }
  entity(finding, 'number', spot, to, { head: word, value: number.value });
  return to;
}

export function findTimes(finding: Finding): void {
  const { words, taken } = finding;
  for (const find of [calendar, clock, amount])
    for (let spot = 0; spot < words.length; spot++) {
      if (taken[spot] || words[spot]!.tag === 'mark') continue;
      const to = find(finding, spot);
      if (to > spot) spot = to - 1;
    }
}
