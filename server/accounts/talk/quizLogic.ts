// Questions that only need thinking: if all of these are those, who is the tallest, what comes next, which way you face
// after two turns. It answers only where what was said settles it.
import { capital, type Line, isRounded, numbersIn, numeral, type Solved } from './quizWords.ts';

const told = (move: string, short: string, says: readonly string[], work?: string): Solved => ({
  move,
  short,
  says,
  ...(work && { work }),
});
const single = (word: string) => word.replace(/ies$/, 'y').replace(/s$/, '');

/** "if all bloops are razzies and all razzies are lazzies, are all bloops lazzies". */
function kinds(text: string): Solved | undefined {
  const rules = [
    ...text.matchAll(/\b(all|every|some|no|each) (?:the )?([a-z]+) (?:are|is) (?:an? |also )?(not )?([a-z]+)\b/g),
  ];
  const asked = /\b(?:are|is) (all|some|every|any|no) (?:the )?([a-z]+) (?:also |definitely |an? )*([a-z]+)$/.exec(
    text,
  );
  if (!asked) return undefined;
  const [, how, one, other] = asked;
  const given = rules.filter(({ index, 0: whole }) => index + whole.length <= asked.index);
  if (given.length < 2) return undefined;
  const ends = new Set([single(one!)]);
  for (let round = 0; round < given.length; round++)
    for (const [, all, from, , to] of given)
      if (/all|every|each/.test(all!) && ends.has(single(from!))) ends.add(single(to!));
  const barred = given.some(
    ([, all, from, , to]) =>
      all === 'no' &&
      ((ends.has(single(from!)) && single(to!) === single(other!)) ||
        (ends.has(single(to!)) && single(from!) === single(other!))),
  );
  const work = `follow it along: ${given.map(([whole]) => whole).join(', ')}.`;
  if (ends.has(single(other!)))
    return told('quiz.logic', 'yes', ['Yes. It follows all the way along.', 'Yes, every one.'], work);
  if (barred) return told('quiz.logic', 'no', ['No, not one.'], work);
  if (how === 'all' || how === 'every')
    return told(
      'quiz.logic',
      'not for certain',
      ['Not for certain. Nothing you said settles it.', 'No, it does not follow.'],
      'there can be one that is not, and nothing you said would break.',
    );
  return undefined;
}

/** "all soldiers are brave and sam is a soldier, is sam brave". */
function member(text: string): Solved | undefined {
  const rule = /\b(?:if )?(all|every|no) (?:the )?([a-z]+) (?:are|is) (?:an? )?([a-z]+)\b/.exec(text);
  const asked = /\bis (?:it|this|[a-z]+) (?:an? )?([a-z]+)$/.exec(text);
  if (!rule || !asked) return undefined;
  const [, how, kind, trait] = rule;
  const [subject] = /\bis (?:it|this|[a-z]+)/.exec(asked[0])!;
  const name = subject.slice(3);
  const one = new RegExp(String.raw`\b(?:${name === 'it' ? 'this' : name}) is an? ([a-z]+)\b`).exec(text);
  if (!one || one.index >= asked.index || single(one[1]!) !== single(kind!) || asked[1] !== trait) return undefined;
  return how === 'no'
    ? told('quiz.logic', 'no', ['No. None of them are.'], `no ${kind!} are ${trait!}.`)
    : told('quiz.logic', 'yes', ['Yes. If all of them are, so is that one.'], `all ${kind!} are ${trait!}.`);
}

const MORE: Readonly<Record<string, string>> = {
  ...{ taller: 'shorter', older: 'younger', faster: 'slower', bigger: 'smaller', heavier: 'lighter', richer: 'poorer' },
  ...{ stronger: 'weaker', higher: 'lower', longer: 'shorter', better: 'worse', hotter: 'colder', larger: 'smaller' },
};
const LESS = new Map(Object.entries(MORE).map(([more, less]) => [less, more] as const));
const most = (word: string) =>
  word === 'best' ? 'better' : word === 'worst' ? 'worse' : word.replace(/iest$/, 'ier').replace(/est$/, 'er');

/** "tom is taller than ben and ben is taller than sam. who is the shortest". */
function row(text: string): Solved | undefined {
  const pairs = [...text.matchAll(/\b([a-z]+) (?:is|runs|was) ([a-z]+er|better|worse) than ([a-z]+)\b/g)];
  const asked =
    /\bwho (?:is|runs|was) (?:the )?([a-z]+est|best|worst|last|first|in the middle)\b|\bwho is in the (middle)\b/.exec(
      text,
    );
  const yes = /\bis ([a-z]+) ([a-z]+er|better|worse) than ([a-z]+)$/.exec(text);
  const given = pairs.filter(({ index }) => index !== (yes ? yes.index + 3 : -1));
  if (given.length < 2 || (!asked && !yes)) return undefined;
  const above = new Map<string, Set<string>>();
  const names = new Set<string>();
  const scale = (word: string) => (word in MORE ? word : LESS.get(word));
  const way = scale(given[0]![2]!);
  const put = (high: string, low: string) => {
    [high, low].forEach((name) => names.add(name));
    above.set(high, (above.get(high) ?? new Set()).add(low));
  };
  const sameScale = (word: string) =>
    scale(word) === way || (way === 'taller' && word === 'shorter') || (way === 'longer' && word === 'shorter');
  for (const [, a, word, b] of given) {
    if (!way || !sameScale(word!)) return undefined;
    if (word! in MORE) put(a!, b!);
    else put(b!, a!);
  }
  const under = (name: string, seen = new Set<string>()): Set<string> => {
    for (const low of above.get(name) ?? []) if (!seen.has(low)) under(low, seen.add(low));
    return seen;
  };
  const order = [...names].toSorted((a, b) => under(b).size - under(a).size);
  const settled = order.every((name, spot) => under(name).size === order.length - 1 - spot);
  const work = `from the top: ${order.map(capital).join(', ')}.`;
  if (yes) {
    const [, a, word, b] = yes;
    if (!sameScale(word!)) return undefined;
    const [high, low] = word! in MORE ? [a!, b!] : [b!, a!];
    if (under(high).has(low)) return told('quiz.logic', 'yes', ['Yes, has to be.'], work);
    if (under(low).has(high)) return told('quiz.logic', 'no', ['No. The other way round.'], work);
    return told('quiz.logic', 'no telling', ['You can not tell from that.']);
  }
  const want = asked![1] ?? 'middle';
  if (/middle/.test(want))
    return settled && order.length % 2
      ? told(
          'quiz.logic',
          capital(order[(order.length - 1) / 2]!),
          [`${capital(order[(order.length - 1) / 2]!)}.`],
          work,
        )
      : undefined;
  const step = most(want);
  const top = step in MORE && sameScale(step);
  if (!top && !(LESS.has(step) && sameScale(step))) return undefined;
  const ends = top
    ? order.filter((name) => under(name).size === order.length - 1)
    : order.filter((name) => order.every((one) => one === name || under(one).has(name)));
  return ends.length === 1
    ? told('quiz.logic', capital(ends[0]!), [`${capital(ends[0]!)}.`, `That would be ${capital(ends[0]!)}.`], work)
    : told('quiz.logic', 'no telling', ['You can not tell from that.']);
}

/** The next number of a row, where one plain rule makes all of it. */
function sequence(text: string): Solved | undefined {
  if (!/\b(?:next|sequence|pattern|series|missing)\b/.test(text)) return undefined;
  const run = /\d+(?: ?,? ?\d+){2,}/.exec(text.replace(/\b(?:and|then)\b/g, ','));
  const all = run ? numbersIn(run[0]) : [];
  if (all.length < 3) return undefined;
  const steps = all.slice(1).map((one, spot) => one - all[spot]!);
  const same = (list: readonly number[]) => list.every((one) => one === list[0]);
  const last = all.at(-1)!;
  const answer = (value: number, work: string) => ({
    ...told(
      'quiz.sequence',
      numeral(value),
      [`${capital(numeral(value))}.`, `${capital(numeral(value))} comes next.`],
      work,
    ),
    value,
  });
  if (same(steps))
    return answer(
      last + steps[0]!,
      steps[0]! < 0 ? `down ${numeral(-steps[0]!)} each time.` : `up ${numeral(steps[0]!)} each time.`,
    );
  const times = all.slice(1).map((one, spot) => one / all[spot]!);
  if (same(times) && Number.isFinite(times[0]) && !isRounded(last * times[0]!))
    return answer(
      last * times[0]!,
      times[0] === 2 ? 'it doubles each time.' : `times ${numeral(times[0]!)} each time.`,
    );
  if (all.length > 3 && all.slice(2).every((one, spot) => one === all[spot]! + all[spot + 1]!))
    return answer(last + all.at(-2)!, 'each one is the two before it, added.');
  const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];
  const from = primes.indexOf(all[0]!);
  if (all.length > 3 && from >= 0 && all.every((one, spot) => primes[from + spot] === one) && primes[from + all.length])
    return answer(primes[from + all.length]!, 'they are the primes, in order.');
  const second = steps.slice(1).map((one, spot) => one - steps[spot]!);
  if (all.length > 3 && same(second)) {
    const root = Math.sqrt(all[0]!);
    const squares = Number.isInteger(root) && all.every((one, spot) => one === (root + spot) ** 2);
    return answer(
      last + steps.at(-1)! + second[0]!,
      squares ? 'they are the squares, in order.' : `the gap grows by ${numeral(second[0]!)} each time.`,
    );
  }
  const roots = all.map((one) => Math.round(Math.cbrt(one)));
  if (all.length > 3 && all.every((one, spot) => one === (roots[0]! + spot) ** 3))
    return answer((roots[0]! + all.length) ** 3, 'they are the cubes, in order.');
  return told('quiz.sequence', 'no idea', [
    'I see no pattern I would bet on.',
    "That one won't sit still for me. What's the rule?",
  ]);
}

const WAYS = ['north', 'east', 'south', 'west'];
/** "im facing north and turn right twice, which way am i facing". */
function facing(text: string): Solved | undefined {
  const start = /\b(?:facing|looking|heading|face|going|walking) (north|east|south|west)\b/.exec(text);
  if (!start || !/\b(?:which|what) (?:way|direction)\b|\bwhere am i (?:facing|looking|heading)\b/.test(text))
    return undefined;
  const turns = [
    ...text
      .slice(start.index)
      .matchAll(
        /\b(left|right|around|round|back)\b(?: (twice|2 times|3 times|again|and right again|and left again))?/g,
      ),
  ];
  if (!turns.length) return undefined;
  let [way, last] = [WAYS.indexOf(start[1]!), 0];
  for (const [, turn, more] of turns) {
    last = turn === 'right' ? 1 : turn === 'left' ? 3 : 2;
    way += last * (/^(?:twice|2|again)/.test(more ?? '') ? (more === 'again' ? 1 : 2) : /^3/.test(more ?? '') ? 3 : 1);
  }
  const say = WAYS[way % 4]!;
  return told('quiz.logic', say, [`${capital(say)}.`], `start at ${start[1]!}, a quarter turn each time.`);
}

export function solveLogic({ text, parts }: Line): Solved | undefined {
  const whole = text
    .replace(/ ?[?!.,;:]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (
    kinds(whole) ?? member(whole) ?? row(whole) ?? facing(whole) ?? parts.map(sequence).find(Boolean) ?? sequence(text)
  );
}
