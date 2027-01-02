// Guessing games with a number. The commander's number is fixed by the moment the player asked for one and never looked
// up anew: every later line works it out from that same moment, so each clue is true and the number they give up at the
// end is the one they had. A number of the player's is hunted down by what the player says to each guess.
import { roll } from '../commandTemper.ts';
import { capital, type Line, numbersIn, numeral, plainly, type Solved } from './quizWords.ts';
import type { HeardTurn, Moment } from './types.ts';

const hash = (text: string, from: number) =>
  [...text].reduce((sum, letter) => roll(sum + letter.charCodeAt(0)), roll(from));

/** How many turns may pass without a word of the game before it is over. */
const NEAR = 8;

interface Range {
  readonly low: number;
  readonly high: number;
}
/** The limits a line sets: "1 to 20", "up to 10", "under 50". One to ten where it sets none. */
function rangeIn(text: string): Range {
  const both = /\b(\d+) ?(?:to|and|-|until|through) ?(\d+)\b/.exec(text);
  if (both && +both[1]! < +both[2]!) return { low: +both[1]!, high: +both[2]! };
  const top = /\b(up to|under|below|less than|max|out of) (\d+)\b/.exec(text);
  if (top && +top[2]! > 2) return { low: 1, high: +top[2]! - (/under|below|less/.test(top[1]!) ? 1 : 0) };
  return { low: 1, high: 10 };
}
const within = (key: number, { low, high }: Range) => low + (key % (high - low + 1));

interface Game extends Range {
  readonly number: number;
  /** What was said since it began. */
  readonly since: readonly HeardTurn[];
  /** The number is out: guessed, or given up. */
  readonly out: boolean;
}

/** The number in a line that is a guess and little else. */
function guessIn(text: string): number | undefined {
  const plain = text
    .replace(/[?!.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:is it|it is|i say|maybe|then) )?one$/, '1');
  const [number, more] = numbersIn(plain);
  if (number === undefined || more !== undefined || !Number.isInteger(number)) return undefined;
  const around = plain.replace(/\d+/, ' ').trim();
  return new RegExp(
    String.raw`^(?:(?:is|it|its|i|am|going|with|my|guess|say|final|answer|maybe|then|um|no|wait|` +
      String.raw`the|number|be|must|could|so|think|a|lets|let|us|try|what|about|how|or|one|and|now|` +
      String.raw`that|was)(?: +|$))*$`,
  ).test(around)
    ? number
    : undefined;
}

/** The game the commander's own number is in, the latest there is. */
function gameIn({ past, ask }: Moment): Game | undefined {
  const start = past.findLastIndex((turn) => turn.by === 'me' && turn.mark?.move === 'play.number_pick');
  const asked = past.slice(0, Math.max(0, start)).findLast((turn) => turn.by === 'you');
  if (start < 0 || !asked) return undefined;
  const range = rangeIn(plainly(asked.text));
  const number = within(hash(ask.self.id + asked.text, asked.at % 2 ** 31), range);
  const since = past.slice(start + 1);
  const out = since.some((turn) =>
    turn.by === 'me' ? turn.mark?.move === 'play.number_giveup' : guessIn(plainly(turn.text)) === number,
  );
  return { ...range, number, since, out };
}

const isPrime = (value: number) =>
  value > 1 &&
  Array.from({ length: value }, (_unused, step) => step).every((divisor) => divisor < 2 || value % divisor > 0);

/** Clues that are all true of a number and never name it, the widest first. */
function clues({ number, low, high }: Game, key: number): readonly string[] {
  const middle = Math.floor((low + high) / 2);
  const near = Math.max(2, Math.round((high - low) / 5));
  const [down, up] = [number - 1 - (key % near), number + 1 + ((key >>> 5) % near)];
  const wide = [
    number % 2 ? "It's odd. So am I, some nights." : "It's even.",
    number > middle ? `It's above ${numeral(middle)}.` : `It's below ${numeral(middle + 1)}.`,
    number % 3 ? "Three doesn't go into it." : 'Three goes into it evenly.',
  ];
  const first = key % wide.length;
  const list = [...wide.slice(first), ...wide.slice(0, first)];
  if (down >= low - 1 && down >= 0) list.push(`It sits between ${numeral(down)} and ${numeral(up)}.`);
  if (Number.isInteger(Math.sqrt(number)) && number > 1) list.push('Some other number times itself makes it.');
  list.push(isPrime(number) ? "It's a prime." : "It isn't a prime.");
  if (number <= 12) list.push(`Written out, it has ${numeral(numeral(number).length)} letters.`);
  list.push(
    number < high
      ? `One more and it would be ${numeral(number + 1)}. That's all but telling you.`
      : "It's as high as you let me go.",
  );
  return list;
}

const CLUE = /\b(?:clues?|hints?|narrow it down|help me(?: out)?|tell me something about it)\b/;
const NEXT = /^(?:(?:ok|and) )?(?:another(?: one| 1)?|one more|1 more|more|go on|next)$/;
const GIVE_UP = new RegExp(
  String.raw`\b(?:give up|i quit|just tell me|tell me(?: then| now| already| what it (?:is|` +
    String.raw`was))?$|what (?:was|is) (?:it|the number|your number)(?: then)?$|(?:what|which) ` +
    String.raw`number (?:was it|did you|were you|is it|do you)|reveal|you win|say it|spill)\b`,
);
const HONEST = new RegExp(
  String.raw`\b(?:really|actually|honest(?:ly)?|cheat(?:ed|ing)?|made? (?:it|that) up|making it ` +
    String.raw`up|chang(?:e|ed)|switch(?:ed)?|did you (?:pick|have|choose|decide)|had you|from the ` +
    String.raw`start|at the start|beforehand|on the spot|lying|liar|let me win)\b`,
);
const SAME = /\bsame (?:as|number)\b|\byours too\b/;

/** What they ask of the number itself: "is it bigger than 5", "is it even". */
function asksOf(text: string, game: Game): boolean | undefined {
  const { number } = game;
  const than = /\b(bigger|higher|more|greater|larger|over|above|smaller|lower|less|under|below)(?: than)? (\d+)\b/.exec(
    text,
  );
  if (than)
    return /bigger|higher|more|greater|larger|over|above/.test(than[1]!) ? number > +than[2]! : number < +than[2]!;
  const between = /\bbetween (\d+) and (\d+)\b/.exec(text);
  if (between) return number >= +between[1]! && number <= +between[2]!;
  if (/\bodd\b/.test(text)) return number % 2 === 1;
  if (/\beven\b/.test(text)) return number % 2 === 0;
  if (/\bprime\b/.test(text)) return isPrime(number);
  if (/\b(?:double|2|two) (?:digits?|figures?)\b/.test(text)) return number > 9 && number < 100;
  if (/\b(?:single|1|one) (?:digit|figure)\b/.test(text)) return number < 10;
  const digit = /\b(?:have|has|got|contain|with) (?:a |an |the )?(\d)\b/.exec(text);
  if (digit) return String(number).includes(digit[1]!);
  const step = /\b(?:divisible by|multiple of) (\d+)\b/.exec(text);
  if (step && +step[1]!) return number % +step[1]! === 0;
  if (/\b(?:big|high|large)\b/.test(text)) return number > (game.low + game.high) / 2;
  if (/\b(?:small|low|little)\b/.test(text)) return number <= (game.low + game.high) / 2;
  return undefined;
}

const told = (move: string, short: string, says: readonly string[], value?: number): Solved => ({
  move,
  short,
  says,
  ...(value !== undefined && { value }),
});

/** A line of the game where the commander has the number. */
function inGame(line: Line, moment: Moment, game: Game): Solved | undefined {
  const { number, since, out, low, high } = game;
  const { text } = line;
  const say = numeral(number);
  const bare = text
    .replace(/[?!.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const recent = !since.length || since.slice(-NEAR).some(({ mark }) => mark?.move.startsWith('play.number_'));
  const read = moment.reads[0]?.move;
  if (
    HONEST.test(text) &&
    /\b(?:pick|picked|number|one|1|it|that|cheat\w*|start|win)\b/.test(text) &&
    recent &&
    !/\b(?:bot|human|ai|person)\b/.test(text)
  )
    return told(
      'play.number_honest',
      'when you asked',
      out
        ? [
            `When you asked. It was ${say} the whole way.`,
            `I had ${say} from the start. I don't cheat at small things.`,
          ]
        : ["I've had it since you asked. It hasn't moved.", 'It was picked when you asked, and it stays put.'],
    );
  if (SAME.test(text) && /\b(?:mine|yours|number|it|one|1)\b/.test(text))
    return told(
      'play.number_yours',
      say,
      [`${capital(say)}. You gave that one away.`, `${capital(say)}, if it's the same as mine.`],
      number,
    );
  if (out) {
    if (
      new RegExp(
        String.raw`\b(?:what|which) (?:was|is) (?:your|the) number\b|\bwhat number (?:did|was|were)\b|` +
          String.raw`\bwhat was it(?: again)?$`,
      ).test(bare) &&
      since.length < 24
    )
      return told('play.number_giveup', say, [`${capital(say)}.`, `It was ${say}.`], number);
    return undefined;
  }
  if (!recent) return undefined;
  const last = since.at(-1);
  const near = !last || /^play\.number/.test(last.mark?.move ?? '');
  const guesses = [
    ...since.filter(({ by }) => by === 'you').map((turn) => guessIn(plainly(turn.text))),
    guessIn(text),
  ].filter((one) => one !== undefined);
  if (
    CLUE.test(text) ||
    (near &&
      (NEXT.test(bare) || read === 'play.number_clue') &&
      !/\d/.test(text) &&
      asksOf(text, game) === undefined &&
      !/\bhigher or lower\b/.test(text))
  ) {
    const given = new Set(since.filter(({ by }) => by === 'me').map((turn) => turn.text.replace(/[’]/g, "'")));
    const next = clues(game, roll(number * 31 + high)).find((clue) => !given.has(clue));
    return told('play.number_clue', 'a clue', [next ?? "I'm out of clues. You have everything but the number."]);
  }
  if (!near && !/\bnumber\b/.test(text)) return undefined;
  if (/\bhigher or lower\b|\b(?:warm|close|hot or cold|warmer)\b/.test(text) && guesses.length) {
    const guess = guesses.at(-1)!;
    if (/\b(?:warm|close|hot|warmer)\b/.test(text))
      return told('play.number_clue', 'close', [
        Math.abs(guess - number) <= Math.max(1, (high - low) / 8) ? 'Warm. Very warm.' : 'Cold, if I am honest.',
      ]);
    return told('play.number_clue', guess < number ? 'higher' : 'lower', [guess < number ? 'Higher.' : 'Lower.']);
  }
  const guess = guessIn(text);
  if (guess !== undefined && !/\b(?:than|over|under|above|below|between|divisible)\b/.test(text)) {
    if (guess === number) {
      const tries = guesses.length;
      return told(
        'play.number_guess',
        say,
        [
          tries === 1
            ? `${capital(say)}. First try. I'd like that looked into.`
            : `${capital(say)}. That's the one, in ${numeral(tries)}.`,
          `That's it. ${capital(say)}.`,
        ],
        number,
      );
    }
    if (guess < low || guess > high)
      return told('play.number_guess', 'no', [`Outside the lines. It's ${numeral(low)} to ${numeral(high)}.`]);
    return told(
      'play.number_guess',
      'no',
      guess < number ? ['No. Higher.', 'Not that one. Go up.'] : ['No. Lower.', 'Not that one. Come down.'],
    );
  }
  const yes = /^(?:is|does|do|can|will|are)\b|\b(?:is it|does it|its|it is)\b|\?/.test(line.raw)
    ? asksOf(text, game)
    : undefined;
  if (yes !== undefined)
    return told(
      'play.number_clue',
      yes ? 'yes' : 'no',
      yes
        ? ['Yes.', 'It is. Careful now, you are getting somewhere.']
        : ['No.', "No, it isn't."].slice(0, /\b(?:does|have|has)\b/.test(text) ? 1 : 2),
    );
  if (GIVE_UP.test(bare) || (near && read === 'play.number_giveup'))
    return told(
      'play.number_giveup',
      say,
      [
        `${capital(say)}. Sitting there the whole time.`,
        `It was ${say}.`,
        `${capital(say)}. You were never far off.`.replace(
          ' You were never far off.',
          guesses.some((one) => Math.abs(one - number) < 2) ? ' You were right beside it.' : ' Good hunting, though.',
        ),
      ],
      number,
    );
  return undefined;
}

/** The number in something said, where a lone "one" is one too. */
const numberSaid = (text: string) => numbersIn(plainly(text.replace(/\bone\b/gi, '1')))[0];
const YOURS = new RegExp(
  String.raw`\bguess (?:my number|what number|the number i|mine)\b|^guess it\b.*\b(?:between|number|\d+)\b|` +
    String.raw`\b(?:am i|i am|i was) thinking (?:of )?(?:a |one |1 |of )?number\b|` +
    String.raw`\b(?:i am|i was) thinking of (?:one|1|a|something)\b.*\b(?:number|guess)\b|` +
    String.raw`\b(?:i|i have|my \w+) (?:have |has |got |picked |wrote down |hid |hidden |thought ` +
    String.raw`of |think )(?:of )?(?:a |one |1 )?number\b(?! \d).*\b(?:guess|go|find|what|between)\b|` +
    String.raw`\b(?:your|ur) turn to guess\b|\bmy number\b.*\bguess\b|\byou guess (?:mine|my)\b`,
);
const HIGHER = /\b(?:higher|up|too low|more|bigger|low)\b/;
const DOWN = /\b(?:lower|down|too high|less|smaller|high)\b/;
const RIGHT = new RegExp(
  String.raw`^(?:(?:ok|haha|omg|wow|wait) )*(?:yes|yeah|yep|yup|ye|correct|right|bingo|spot on|` +
    String.raw`you got it|got it|that is it|exactly|how did you)\b`,
);
const WRONG = /\b(?:no|nope|nah|wrong|cold|not|try again|again)\b/;

/** A guess at the player's number, from every answer they gave to the ones before. */
function hunting(line: Line, moment: Moment): Solved | undefined {
  const { past, ask } = moment;
  const move = 'play.number_yours';
  const starts = YOURS.test(line.text) && !/\bfingers?\b/.test(line.text);
  const last = past.at(-1);
  const isOn = last?.by === 'me' && last.mark?.move === move && numberSaid(last.text) !== undefined;
  if (!starts && !isOn) return undefined;
  const from = starts ? past.length : past.findLastIndex((turn) => turn.by === 'you' && YOURS.test(plainly(turn.text)));
  if (from < 0) return undefined;
  const range = rangeIn(starts ? line.text : plainly(past[from]!.text));
  if (starts) {
    const first =
      range.high === 10 && range.low === 1
        ? 7
        : Math.floor((range.low + range.high) / 2) + (range.high - range.low > 20 ? roll(ask.seed) % 3 : 0);
    const guess = Math.min(range.high, first);
    return told(
      move,
      numeral(guess),
      [`${capital(numeral(guess))}?`, `I'll open with ${numeral(guess)}. Higher or lower?`],
      guess,
    );
  }
  let left = Array.from({ length: Math.min(10_000, range.high - range.low + 1) }, (_unused, spot) => range.low + spot);
  const turns = [...past.slice(from + 1), { by: 'you' as const, text: line.raw }];
  let [guess, tries] = [NaN, 0];
  for (const turn of turns) {
    const text = plainly(turn.text);
    const number = numberSaid(turn.text);
    if (turn.by === 'me') {
      if (number !== undefined) [guess, tries] = [number, tries + 1];
      continue;
    }
    if (HIGHER.test(text) && !/\btoo high\b/.test(text)) left = left.filter((one) => one > guess);
    else if (DOWN.test(text)) left = left.filter((one) => one < guess);
    else if (WRONG.test(text) && !RIGHT.test(text)) left = left.filter((one) => one !== guess);
  }
  const text = plainly(line.raw)
    .replace(/[?!.,]/g, '')
    .trim();
  if (RIGHT.test(text))
    return told(move, 'done', [
      tries === 1 ? "First try. I'm stopping while I'm ahead." : `Got there in ${numeral(tries)}. I'll take it.`,
    ]);
  const shown = numberSaid(text);
  if (shown !== undefined && /\b(?:it was|it is|was|answer)\b|^\d+$/.test(text))
    return told(move, 'done', [shown === guess ? 'Ha. Told you.' : `${capital(numeral(shown))}. I was getting to it.`]);
  if (!HIGHER.test(text) && !DOWN.test(text) && !WRONG.test(text)) return undefined;
  if (!left.length) return told(move, 'nothing', ['Nothing fits everything you told me. One of us moved it.']);
  const next = left[Math.floor((left.length - 1) / 2)]!;
  return told(
    move,
    numeral(next),
    left.length === 1
      ? [`Then it's ${numeral(next)}. There's nothing else left.`]
      : [`${capital(numeral(next))}?`, `${capital(numeral(next))}, then.`],
    next,
  );
}

const PICK = new RegExp(
  String.raw`\b(?:think|thinking|pick|choose|have|got|get)\b (?:of |up )?(?:me )?(?:a|another|` +
    String.raw`one|your|any|a new|a secret|a random|the|1)? ?(?:secret |random |new |different ` +
    String.raw`)?number\b|\bguess (?:the|your) number\b|\bnew number\b|\bnumber game\b`,
);
const ALOUD = new RegExp(
  String.raw`^(?:(?:give|tell|say|pick|throw|generate|need|want|get|choose|name) (?:me )?)?(?:a|` +
    String.raw`any|one|1)? ?random number\b|\b(?:pick|choose) (?:me )?(?:a|any|one|1) ` +
    String.raw`number\b.*\b(?:for me|and (?:tell|say)|lottery)\b`,
);
const DICE = /\broll (?:me )?(?:a|the|1|one|some|2|two)? ?(?:dice|die|d ?(\d+)|(\d+) sided (?:dice|die))\b/;

/** Any line of a guessing game, or a number out of the air. */
export function solveGame(line: Line, moment: Moment): Solved | undefined {
  const { ask } = moment;
  const game = gameIn(moment);
  const { text } = line;
  const dice = DICE.exec(text);
  if (dice) {
    const sides = Number(dice[1] ?? dice[2] ?? 6);
    const many = /\b(?:2|two) dice\b/.test(text) ? 2 : 1;
    if (sides < 2) return undefined;
    const rolled = Array.from({ length: many }, (_unused, spot) => 1 + (roll(ask.seed + spot * 31) % sides));
    const say = rolled.map((one) => numeral(one)).join(' and ');
    return told(
      'quiz.random',
      say,
      [`${capital(say)}.`, `It came up ${say}.`],
      rolled.reduce((sum, one) => sum + one, 0),
    );
  }
  if (ALOUD.test(text) && !/\b(?:guess|do not tell|secret)\b/.test(text)) {
    const number = within(roll(ask.seed), rangeIn(text));
    return told(
      'quiz.random',
      numeral(number),
      [`${capital(numeral(number))}.`, `${capital(numeral(number))}. No reason.`],
      number,
    );
  }
  if (game) {
    const found = inGame(line, moment, game);
    if (found) return found;
  }
  const mine = hunting(line, moment);
  if (mine) return mine;
  const picks = PICK.exec(text);
  // "how do i pick a number", "did you have a number", "my phone number": not asked to think of one.
  const wants =
    picks &&
    !new RegExp(
      String.raw`\b(?:i have|i am|i picked|my|phone|wrong|his|her|favorite|lucky|house|what|why|how|` +
        String.raw`did|didnt|honest|really)\b`,
    ).test(text.slice(0, picks.index + picks[0].length));
  if (!wants && !(moment.reads[0]?.move === 'play.number_pick' && moment.reads[0].sure > 0.6)) return undefined;
  const { low, high } = rangeIn(text);
  return told('play.number_pick', 'picked', [
    `Got one, ${numeral(low)} to ${numeral(high)}. Go on.`,
    'Picked, and it stays picked. Guess.',
    `Done. ${capital(numeral(low))} to ${numeral(high)}, and I'm saying nothing.`,
  ]);
}
