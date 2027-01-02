// When the two mean to go: the day and the hour they settled on, where a new hour keeps the day and a new day the hour.
import type { Plan } from './planState.ts';
import type { Sentence } from './planWords.ts';
import { pattern } from './planRe.ts';

const OURS = pattern`\b(?:we|us|make it|then|meet|instead|works|better|same time|let us|say|how about|rather
  |see you|go at
    |push it|move it)\b`;
/** A life told, or the hour it is: "i start at 6", "it is twenty to twelve". */
const THEIRS = pattern`^it is\b|\b(?:i|he|she|they|it|my \w+) (?:am |is |have to |has to |got to |need to 
  |usually )?(?:be )?(?:up
    |start|starts|work|works|finish|finishes|get up|leave|have|has|was|woke|ends?|said)\b|\b(?:since|until
    |past midnight|ago)\b`;

const plainTime = (text: string) =>
  text
    .toLowerCase()
    .replace(/^(\d{1,2})[.:](\d\d)/, '$1:$2')
    .replace(/^at /, '');

/** "Shall we say eight?" settles it as well as "let us say eight". */
const PROPOSED = /^(?:shall|can) we (?:say|make it|do)\b/;
const HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');

export function whenIn(plan: Plan, sentence: Sentence): boolean {
  const { entities, asks } = sentence;
  const text = sentence.text
    .replace(/^push (?:it|that) back (?:by )?(.+)$/, '$1 later')
    .replace(/\bmake it (\w+)$/, (whole, hour: string) =>
      HOURS.includes(hour) ? `make it ${HOURS.indexOf(hour) + 1}` : whole,
    );
  if ((asks && !PROPOSED.test(text)) || (THEIRS.test(text) && !/\bmake it\b|\bbetter\b|\binstead\b/.test(text)))
    return false;
  const shift = /\b(?:(half an|an|one|two|\d+) (hours?|min(?:utes?|s)?)) (earlier|later)\b/.exec(text);
  if (shift && plan.when?.time) {
    plan.when = { ...plan.when, time: moved(plan.when.time, shift) };
    return true;
  }
  const day = entities.find(
    ({ kind, head }) => (kind === 'day' || kind === 'date') && !/^(?:yesterday|today|tonight|now)$/.test(head),
  );
  const time = entities.find(
    ({ kind, text: said }) => kind === 'time' && /\d|noon|midnight|o'clock|past|half|quarter/.test(said),
  );
  // "We said 9": a bare number where an hour is meant.
  const bareHour =
    !time &&
    pattern`\b(?:said|say|make it|then at|at|like|around|about|maybe
      |instead of) (\d{1,2}(?:[:.]\d\d)?)(?:ish)?(?! ?(?:\w*s\b|for\b|each\b|%))`.exec(text)?.[1];
  const better = plan.when?.time
    ? /\b(\d{1,2}(?:[:.]\d\d)?) (?:is better|is fine|works|suits|would be better|instead)\b/.exec(text)?.[1]
    : undefined;
  const short = text.split(' ').length <= 8;
  if (better && !day) {
    plan.when = { ...plan.when, time: plainTime(better) };
    return true;
  }
  if (!(day || time || bareHour) || !(OURS.test(text) || short)) return false;
  if (!day && !plan.when && !OURS.test(text)) return false;
  const said = time ? plainTime(time.text) : bareHour && plainTime(bareHour);
  const part = said && /\b(?:in the (?:morning|afternoon|evening)|at night)\b/.exec(said)?.[0];
  plan.when = {
    ...plan.when,
    ...(day && { day: /\bday after tomorrow\b/.test(text) ? 'the day after tomorrow' : day.text.toLowerCase() }),
    ...(said && { time: said.replace(/ (?:in the (?:morning|afternoon|evening)|at night)$/, '') }),
    ...(part && { part }),
  };
  return true;
}

/** A time of day some minutes or hours on or back. */
function moved(time: string, [, many, unit, way]: RegExpExecArray): string {
  const [, hour, minute = '0', rest = ''] = /^(\d{1,2})(?::(\d\d))?(.*)$/.exec(time) ?? [];
  if (!hour) return time;
  const count = many === 'half an' ? 0.5 : many === 'two' ? 2 : /^(?:an|one)$/.test(many!) ? 1 : Number(many);
  const all =
    (Number(hour) * 60 +
      Number(minute) +
      (way === 'later' ? 1 : -1) * count * (unit!.startsWith('h') ? 60 : 1) +
      1440) %
    1440;
  return `${Math.floor(all / 60)}${all % 60 ? `:${String(all % 60).padStart(2, '0')}` : ''}${rest}`;
}

const capital = (day: string) =>
  day.replace(
    /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/g,
    (word) => word.charAt(0).toUpperCase() + word.slice(1),
  );

/** "tomorrow at 8:15 in the evening", "Sunday at 9". */
export function whenText({ when }: Plan): string | undefined {
  if (!when) return undefined;
  if (when.day === 'weekend' || when.day === 'the weekend') return 'this weekend';
  const named =
    when.day && /day$/.test(when.day) && !/^(?:next|this|on) /.test(when.day)
      ? capital(when.day)
      : when.day && capital(when.day);
  const time = when.time && `at ${when.time}${when.part ? ` ${when.part}` : ''}`;
  return [named, time].filter(Boolean).join(' ') || undefined;
}
