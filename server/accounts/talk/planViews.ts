// What a commander thinks of a choice: the careful ones take the safe side, the bold ones the other, and some things
// settle it for anybody: no rounds left, a soldier hurt, a clock past midnight. Each reason is true in the game.
import { roll } from '../commandTemper.ts';
import { core, MINE, PLAYER, type Who } from './planWords.ts';
import { NEW, NEW_WHY, ROLE_LIKES, SEASONED, SEASONED_WHY, type Side, TOPICS } from './planTopics.ts';
import type { Moment, Self } from './types.ts';
import { pattern } from './planRe.ts';

export interface View {
  readonly pick: string;
  readonly reasons: readonly string[];
  /** What the talk said that settled it. */
  readonly settled?: string;
  /** It is a choice commanders have a reason for, and no toss of a coin. */
  readonly known: boolean;
}

const hash = (text: string) => [...text].reduce((sum, letter) => roll(sum + letter.charCodeAt(0)), 11);
/** From careful, -1, to bold, 1. */
const boldness = ({ nerve }: Self) => Math.max(-1, Math.min(1, (nerve - 50) / 30));

const RISKY = pattern`\b(?:brutal|grim|hard|harder|loud|push|deeper|more|charge|rush|attack|chase|straight|main
  |front|fast
    |now|fight|stay and|big|solo|alone|split|through|open|keep going|risk|heavy|road|bold)\b`;
const SAFE = pattern`\b(?:easy|easier|normal|quiet|sneak|wait|hold|back|out|leave|retreat|bail|home|slow|around
  |side|cover
    |hide|repair|careful|together|small|drain|sewer|tunnel|roof|later|stop|sleep|bed|rest|safe|defend|clear
    |guard|save|keep it)\b`;
const PLAIN_SAFE = [
  'Less to go wrong that way.',
  'I like a plan with a way back in it.',
  'If it goes badly, we can still change our minds.',
];
const PLAIN_BOLD = ['We have the people for it. Let us use them.', 'I would sooner meet it than have it find us.'];
const HASTE = /\b(?:rush|now|fast|straight|push|charge|attack|keep going|first)\b/;
const HASTY = ['Waiting only gives them time to gather.', ...PLAIN_BOLD];
/** Why, for a pick with nothing behind it: said where they are asked why, and not before. */
export const PLAIN: readonly string[] = [
  'There is not much in it. Somebody has to say one.',
  'Nothing clever behind it. It was the one I wanted.',
  'Call it a feeling. I have no better reason.',
];

interface Leaning {
  readonly score: number;
  readonly reasons: readonly string[];
  readonly settled?: string;
}

/** How much one option is theirs, and why. */
function lean(option: string, said: string, self: Self, sides: readonly Side[] | undefined): Leaning {
  const side = sides?.find(({ is }) => is.test(option));
  const settles = side?.when?.find(({ said: fits }) => fits.test(said));
  if (settles) return { score: 9, reasons: settles.why, settled: 'said' };
  const bold = boldness(self);
  const luck = (roll(hash(self.id + option)) % 100) / 1000;
  if (side) return { score: side.risk * bold + (side.worth ?? 0) + luck, reasons: side.why };
  const risk = RISKY.test(option) ? 1 : SAFE.test(option) ? -1 : 0;
  const likes = ROLE_LIKES[self.role]?.test(option) ? 0.3 : 0;
  return {
    score: risk * bold + likes + luck,
    reasons: risk > 0 ? (HASTE.test(option) ? HASTY : PLAIN_BOLD) : risk < 0 ? PLAIN_SAFE : PLAIN,
  };
}

/** What they would choose, with all that was said so far in mind. */
export function viewOf(options: readonly string[], asked: string, moment: Moment): View {
  const { self } = moment.ask;
  const lines = [...moment.past.filter(({ by }) => by === 'you').map(({ heard }) => heard.clean), moment.heard.clean];
  const said = lines.slice(-8).join(' . ');
  const topic = TOPICS.find(
    ({ about, sides }) =>
      about.test(`${asked} ${options.join(' ')}`) &&
      sides.filter(({ is }) => options.some((one) => is.test(one))).length > 1,
  );
  const scored = options.map((pick) => ({ pick, ...lean(pick, said, self, topic?.sides) }));
  const best = scored.reduce((top, one) => (one.score > top.score ? one : top));
  const open = moment.ask.scene.fronts.find(({ planet, region }) =>
    core(`${planet} ${region}`).some((word) => core(best.pick).includes(word)),
  );
  const reasons =
    open && best.reasons === PLAIN
      ? [`${open.region} on ${open.planet} is being fought over right now.`]
      : best.reasons;
  return { pick: best.pick, reasons, known: Boolean(topic || open), ...(best.settled && { settled: best.settled }) };
}

export const isBold = (self: Self) => boldness(self) > 0.3;
export const isCareful = (self: Self) => boldness(self) < -0.3;

/** Which of some people they would take along, by what the player said of each. */
export function personView(names: readonly string[], moment: Moment): View {
  const { self } = moment.ask;
  const lines = [...moment.past.filter(({ by }) => by === 'you').map(({ heard }) => heard.clean), moment.heard.clean];
  const said = names.map((name) => {
    const others = names.filter((one) => one !== name).map((one) => one.toLowerCase());
    // What is said of somebody stands between their name and the next one.
    const about = lines.flatMap((line) => {
      const index = line.indexOf(name.toLowerCase());
      if (index < 0) return [];
      const end = Math.min(
        ...others.map((other) => line.indexOf(other, index + 1)).map((one) => (one < 0 ? Infinity : one)),
      );
      return [line.slice(index, end)];
    });
    return about.join(' ');
  });
  const bold = boldness(self);
  const scored = names.map((pick, place) => {
    const [seasoned, fresh] = [SEASONED.test(said[place]!), NEW.test(said[place]!)];
    const score =
      (fresh ? 0.8 * bold : 0) + (seasoned ? 0.2 - 0.8 * bold : 0) + (roll(hash(self.id + pick)) % 100) / 1000;
    return { pick, score, reasons: fresh && !seasoned ? NEW_WHY : seasoned ? SEASONED_WHY : PLAIN };
  });
  return { ...scored.reduce((top, one) => (one.score > top.score ? one : top)), known: true };
}

interface Doing {
  readonly is: RegExp;
  /** Who should, if not the bold one. */
  readonly who?: Who;
  readonly mine: readonly string[];
  readonly yours: readonly string[];
}
const DOING: readonly Doing[] = [
  {
    is: /\b(?:drive|driving|wheel|steer)\b/,
    who: PLAYER,
    mine: [],
    yours: [
      "You. I never take the wheel of another commander's ride.",
      'You drive, I take the gun. They never let me have the wheel.',
    ],
  },
  {
    is: /\b(?:transmitter|transmat|ride|beacon|call it)\b/,
    who: MINE,
    mine: ['Me. One second at the pad, and you stay free to shoot.', 'I will. You keep your gun up while I do it.'],
    yours: [],
  },
  {
    is: /\b(?:carry|recorder|log|cell|take it)\b/,
    who: MINE,
    mine: ['Me. Whoever carries it is slow, and I want you quick.', 'I will. You shoot, I carry.'],
    yours: [],
  },
  {
    is: /\b(?:aggro|attention|bait|distract|draw)\b/,
    mine: ['Me. I would sooner have it look my way.', 'I will. You get the clean shots.'],
    yours: [
      'You. You move better than I do, and I shoot straighter standing still.',
      'You take it. I make the rounds count.',
    ],
  },
  {
    is: /\b(?:first|front|lead|ahead|through)\b/,
    mine: ['Me. I hate being told what a room looks like.', 'Me first. You catch what I miss.'],
    yours: ['You. I watch the corners you have no time for.', 'You first, and I stay two steps behind.'],
  },
];
const ANY: Doing = {
  is: /./,
  mine: ['Me. You have enough to look after.', 'I will do it. You keep an eye on the way out.'],
  yours: ['You do it, and I cover you while you do.', 'You. I would rather watch the way out meanwhile.'],
};

/** Which of the two should do a thing, as the commander puts it. */
export function whoView(job: string, { ask }: Moment): readonly string[] {
  const way = DOING.find(({ is }) => is.test(job)) ?? ANY;
  const who = way.who ?? (boldness(ask.self) >= 0 ? MINE : PLAYER);
  return who === MINE ? way.mine : way.yours;
}
