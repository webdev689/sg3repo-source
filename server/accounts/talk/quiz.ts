// The part of a commander that answers what has one right answer and nothing to do with the game: sums, clocks, dates,
// units, spelling, logic, capitals and what everybody learned once. It stands by an answer when it is doubted, shows
// how it got there when it is asked to, and keeps quiet where it does not know.
import { solveSpan, solveSpanSum, solveDial, solveWhen } from './quizClock.ts';
import { solveDays } from './quizDays.ts';
import {
  solveAsked,
  solveDebate,
  solveElement,
  solvePlace,
  solveRiddle,
  solveTrivia,
  solveUnknown,
  solveWord,
} from './quizKnow.ts';
import { solveLetters } from './quizLetters.ts';
import { solveLogic } from './quizLogic.ts';
import { named, solvePrices, STORIES } from './quizNeeds.ts';
import { solveGame } from './quizNumber.ts';
import { carriedOn, solveNumber, solvePercent, solveSum } from './quizSums.ts';
import { solveUnit } from './quizUnits.ts';
import { bare, capital, type Line, linesOf, numbersIn, plainly, type Solved, type Solver } from './quizWords.ts';
import type { Moment, Offer, Part } from './types.ts';

/** How sure an answer is that the words ask for plainly, and one that comes from a doubt about the last. */
const SURE = 0.97;
const AGAIN = 0.95;
/** More words than this are a story, whatever sum is in it. */
const LONG = 45;
/** How many turns back a doubt or an "it" may reach. */
const NEAR = 4;

/** The moves whose answers this part gave, and can give again. */
const isQuiz = (move: string | undefined) => /^(?:quiz\.|play\.(?:number_|riddle_told$|debate$))/.test(move ?? '');

/** Each sentence of a line by itself, for what is asked in one. */
const sentence =
  (solve: (part: string, line: Line) => Solved | undefined): Solver =>
  (line) => {
    for (const part of line.parts) {
      const found = solve(part, line);
      if (found) return found;
    }
    return undefined;
  };

/** "130 minus the cheaper one": the names of things given their numbers, and then it is a sum like any other. */
const solveNamed: Solver = (line, moment) => {
  for (const part of line.parts) {
    const text = named(part, moment);
    const found = text && (solveSum(text, line.raw) ?? solvePercent(text));
    if (found) return found;
  }
  return undefined;
};

/** What the commander's last number was, as they said it. */
function lastNumber({ past }: Moment): number | undefined {
  const last = past
    .slice(-NEAR)
    .findLast(({ by, mark, text }) => by === 'me' && isQuiz(mark?.move) && numbersIn(plainly(text)).length);
  const [number] = last ? numbersIn(plainly(last.text)) : [];
  return number === undefined ? undefined : /^minus\b/i.test(last!.text) ? -number : number;
}

/** "now double it", "and minus 5", and "what about 18" after a sum. */
const solveCarried: Solver = (line, moment) => {
  const value = lastNumber(moment);
  if (value === undefined) return undefined;
  for (const part of line.parts) {
    const text = carriedOn(part, value);
    const found = text && solveSum(text, 'from the number before');
    if (found) return { ...found, move: 'quiz.carry' };
  }
  return undefined;
};

/** In the order they are tried. The first that has an answer gives it, so the narrow ones come before the wide. */
const SOLVERS: readonly Solver[] = [
  solveAsked,
  solveGame,
  solveCarried,
  solveLetters,
  solveDays,
  solveSpanSum,
  solveDial,
  solveWhen,
  solveSpan,
  (line, { reads }) => solveRiddle(line, reads),
  sentence((part) => solveUnit(part)),
  solveNamed,
  sentence((part) => solvePercent(part) ?? solveNumber(part)),
  sentence((part, { raw }) => solveSum(part, raw)),
  ...STORIES,
  solvePrices,
  solveLogic,
  solvePlace,
  solveElement,
  (line) => solveDebate(line, line.asks),
  (line) => solveTrivia(line, line.asks),
  solveWord,
  solveUnknown,
];

/** The answer to a line, or nothing. */
export function solve(moment: Moment): Solved | undefined {
  const lines = linesOf(moment);
  for (const line of lines) {
    if (line.text.split(' ').length > LONG) continue;
    for (const solver of SOLVERS) {
      const found = solver(line, moment);
      if (found) return found;
    }
  }
  return undefined;
}

const DOUBTS = new RegExp(
  String.raw`^(?:(?:no|ok|hm+|wait|really|lol|but|huh|are you) )*(?:(?:are )?you sure(?: about ` +
    String.raw`(?:that|this|it))?|sure|really|final answer|is that (?:right|true|correct)|` +
    String.raw`seriously|positive|certain|for real|you certain|you positive|no way|i do not ` +
    String.raw`(?:believe|think) (?:you|so|that is right)|that is (?:wrong|not right|incorrect)|` +
    String.raw`(?:wrong|nope|incorrect)|check (?:it|that) again|you are wrong)$`,
);
const HOW = new RegExp(
  String.raw`^(?:(?:ok|wait|but|and|so|huh) )*(?:how (?:did|do|would) you (?:get|work|know|do|` +
    String.raw`figure|come up with|calculate)\b.*|how(?: come| so| is that)?|why(?: is that| that| ` +
    String.raw`not| though)?|show (?:me )?(?:your|the) (?:work(?:ing)?|maths?)|(?:explain|prove) ` +
    String.raw`(?:it|that|this|how)?|what is the (?:sum|math|maths)|walk me through (?:it|that)|` +
    String.raw`says who|how does that work)$`,
);
const CLAIMS = new RegExp(
  String.raw`\b(?:i (?:thought|think|swear|always thought|could have sworn|heard|read|was told|` +
    String.raw`was taught|got|make it|have)|(?:is not|isnt|should not|surely|pretty sure|my \w+ ` +
    String.raw`(?:says|said|thinks)|google says|everyone says) ?(?:it|that)?|no,? ?it is|it ` +
    String.raw`is)\b(?: it| that)?(?: was| is| to be)? ?([a-z\d .]+)$`,
);
const RECALLS =
  /\b(?:what was (?:it|that|the answer)|say (?:it|that) again|what did you (?:say|get)|again|i forgot|remind me)\b/;

const ABOUT = new RegExp(
  String.raw`^(?:(?:and|ok|so) )*(?:(?:what|how) about|and|what if it is|same for) (?:the |for ` +
    String.raw`)?(?!you$|me$|now$|that$|it$)([a-z\d .]+)$`,
);

/** "what about chile" after the capital of Peru: the question before it, with its last thing changed for this one. */
function swapped(line: Line, moment: Moment): Solved | undefined {
  const { past } = moment;
  const index = past.length - 1;
  const thing = ABOUT.exec(line.text.replace(/[ ?!.]+$/, ''))?.[1];
  if (!thing || past[index]?.by !== 'me' || !/^quiz\.(?!ask_me)/.test(past[index].mark?.move ?? '')) return undefined;
  // The question it goes back to may lie behind a doubt or another "what about".
  const text = past
    .slice(-NEAR * 3)
    .filter(({ by }) => by === 'you')
    .map((turn) => plainly(turn.text).replace(/[ ?!.]+$/, ''))
    .findLast((one) => !ABOUT.test(one) && / (?:of|for|in) [a-z\d .]+$/.test(one));
  if (!text) return undefined;
  const turned = text.replace(/^(.*) (of|for|in) [a-z\d .]+$/, `$1 $2 ${thing}`);
  return solve({ ...moment, heard: { ...moment.heard, text: turned, clean: turned }, past: [] });
}

/** What the player says to an answer: are you sure, how do you know, I thought it was something else, what was it. */
function stand(line: Line, moment: Moment): Solved | undefined {
  const { past } = moment;
  const index = past.findLastIndex((turn) => turn.by === 'me' && isQuiz(turn.mark?.move));
  if (past[index]?.mark?.move.startsWith('play.number_')) return undefined;
  const since = past.length - 1 - index;
  const asked = past.slice(0, Math.max(0, index)).findLastIndex((turn) => turn.by === 'you');
  if (index < 0 || asked < 0 || since > NEAR * 2) return undefined;
  const { heard, reads } = past[asked]!;
  const text = bare(line.text.replace(/ ?[?!.,]+ ?/g, ' '));
  const before: Moment = { ...moment, heard, reads, past: past.slice(0, asked) };
  const gone = (): Solved | undefined => standBefore(before) ?? solve(before);
  if (!since && HOW.test(text)) {
    const then = gone();
    if (!then) return undefined;
    return then.work ? { ...then, says: [capital(then.work)] } : undefined;
  }
  if (!since && DOUBTS.test(text)) {
    const then = gone();
    if (!then || /^(?:picked|a clue|no|yes)$/.test(then.short)) return undefined;
    if (then.move === 'play.debate')
      return { ...then, move: 'quiz.doubt', says: [`I'd say it again. ${capital(then.short)}.`, 'On this? Entirely.'] };
    return {
      ...then,
      move: 'quiz.doubt',
      says: [`Sure. ${capital(then.short)}.`, `${capital(then.short)}. I'd put Credits on it.`],
    };
  }
  const claim = !since ? CLAIMS.exec(text) : null;
  if (claim) {
    const then = gone();
    if (!then) return undefined;
    const words = plainly(claim[1]!).trim();
    const short = plainly(then.short);
    if (words.split(' ').length > 4 || /^(?:so|that|it|true|right|you|a|funny|wrong|cool|good|great)$/.test(words))
      return undefined;
    const same = short.includes(words) || words.includes(short);
    return {
      ...then,
      move: 'quiz.doubt',
      says: same
        ? [`Then we agree. ${capital(then.short)}.`]
        : [`Still ${then.short}.`, `No, ${then.short}. I'll stand by it.`],
    };
  }
  // "ok so what was it, how many runs til i can get the thing"
  if (
    RECALLS.test(text) &&
    /\b(?:how many|how much|how long|answer|number|sum|it|that)\b/.test(text) &&
    (since < 2 || numbersIn(text).length === 0)
  ) {
    const then = gone();
    const told =
      then &&
      /^quiz\.(?!ask_me)/.test(then.move) &&
      /\bhow (?:many|much|long)|\banswer\b|\bsum\b|^(?:so )?what was (?:it|that)(?: again)?$/.test(text);
    if (told) return { ...then, says: [`${capital(then.short)}.`, `${capital(then.short)}, same as before.`] };
  }
  return undefined;
}

/** A past line that was itself a doubt leads back to what it doubted. */
function standBefore(before: Moment): Solved | undefined {
  const [line] = linesOf(before);
  return line && before.past.length ? stand(line, before) : undefined;
}

export const quiz: Part = (moment) => {
  const [first] = linesOf(moment);
  const stood = first && stand(first, moment);
  const found = stood ?? (first && swapped(first, moment)) ?? solve(moment);
  if (!found) return [];
  const said = new Set(moment.past.filter(({ by }) => by === 'me').map(({ text }) => text));
  const fresh = found.says.filter((say) => !said.has(say));
  return (fresh.length ? fresh : found.says).map((say): Offer => ({
    say,
    sure: found.sure ?? (stood ? AGAIN : SURE),
    mark: { move: found.move },
    news: true,
  }));
};
