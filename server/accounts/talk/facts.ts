// The part of a commander that knows the game's numbers and how the war stands. It answers what has a number or a
// name in the game's own tables, and says nothing where the game does not tell.
import { type Asked, askedOf, type Topic } from './factsAsk.ts';
import { GUN_TOPICS } from './factsGuns.ts';
import { HOLDER_TOPICS, PLANET_TOPICS } from './factsPlanets.ts';
import { PRICE_TOPICS } from './factsPrices.ts';
import { RULE_TOPICS } from './factsRules.ts';
import { WAR_TOPICS } from './factsWar.ts';
import type { Moment, Offer, Part } from './types.ts';

/** In the order they are tried: the first whose question it is answers it. */
export const TOPICS: readonly Topic[] = [
  ...RULE_TOPICS,
  ...PRICE_TOPICS,
  ...GUN_TOPICS,
  ...PLANET_TOPICS,
  ...WAR_TOPICS,
  ...HOLDER_TOPICS,
];
const BY_MOVE = new Map(TOPICS.map((topic) => [topic.move, topic]));

/** How sure an answer is where the words are plainly such a question, and where it is the last question over again. */
const SURE = 0.96;
const AGAIN = 0.85;
/** A longer line has more in it than a question for a number. */
const LONG = 30;

const WHY = new RegExp(
  String.raw`^(?:(?:ok|hm+|oh|and|but|really) )*(?:why|how come|how so|why is that|why that(?: one)?|` +
    String.raw`why not)(?: (?:though|tho))?$`,
);
const MORE = /^(?:(?:ok|and|or|hm+|oh|so) )*(?:what about|how about|and|or|same for|what of)\b/;

/** What the commander answered last, where that was one of these. */
function lastTopic({ past }: Moment): Topic | undefined {
  const last = past.findLast((turn) => turn.by === 'me');
  return BY_MOVE.get(last?.mark?.move ?? '');
}

/** "what about the Sentry", or only a name: the same question of something else. */
function again({ line, names }: Asked): boolean {
  const names_ = names.planets.length + names.regions.length + names.sides.length + names.guns.length;
  const some =
    names_ +
    names.models.length +
    names.levels.length +
    names.fires.length +
    Number(names.tier !== undefined) +
    Number(!!names.rank);
  const words = line.split(' ').length;
  return some > 0 && ((MORE.test(line) && words <= 8) || words <= 3);
}

/** What was asked before with what is named now: the words of the one and the names of the other. */
function moved(asked: Asked): Asked {
  const then = asked.before.find(({ mine }) => !mine);
  return then ? { ...asked, line: `${then.line} ${asked.line}` } : asked;
}

/** What a topic says of a line it did not know for its own, or nothing where that is too little for it. */
function saysOf(topic: Topic, asked: Asked): readonly string[] | undefined {
  try {
    return topic.say(asked);
  } catch {
    return undefined;
  }
}

function answer(asked: Asked, moment: Moment): { topic: Topic; says: readonly string[]; sure: number } | undefined {
  const last = lastTopic(moment);
  if (last && WHY.test(asked.line)) {
    const why = last.why?.(asked);
    return why ? { topic: last, says: [why], sure: SURE } : undefined;
  }
  for (const topic of TOPICS) {
    const says = topic.is(asked) ? topic.say(asked) : undefined;
    if (says) return { topic, says, sure: asked.line.split(' ').length > LONG ? AGAIN : SURE };
  }
  if (last && again(asked)) {
    const says = last.say(moved(asked));
    if (says) return { topic: last, says, sure: AGAIN };
  }
  // The reader knows more ways to ask than the words above do.
  for (const { move, sure } of moment.reads) {
    const topic = BY_MOVE.get(move);
    // Its words name nothing the topic could look up: a guess of the reader's is then no reason to ask it.
    const says = topic && saysOf(topic, asked);
    if (says) return { topic, says, sure };
  }
  return undefined;
}

export const facts: Part = (moment) => {
  for (const asked of askedOf(moment)) {
    const found = answer(asked, moment);
    if (!found) continue;
    const said = new Set(moment.past.map(({ text }) => text));
    const fresh = found.says.filter((say) => !said.has(say));
    return (fresh.length ? fresh : found.says).map((say): Offer => ({
      say,
      sure: found.sure,
      mark: { move: found.topic.move },
      news: true,
    }));
  }
  return [];
};
