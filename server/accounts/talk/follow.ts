// What the player says to the commander's own last line: why, yes, no, something else, say that again, say it simply,
// are you sure. The answer comes from that very reply, which the mark on the line finds, so they stand by their words.
import { roll } from '../commandTemper.ts';
import { asReply, bareWords } from './library.ts';
import { MOVES, type Moves } from './moves.ts';
import { fill, slotsFor, slotsOf, type Slots } from './slots.ts';
import type { HeardTurn, Moment, Offer, Part, Reply } from './types.ts';

/** After this long, or after the player said more than one other thing, a line is no longer being answered. */
const STALE = 2 * 3_600_000;

const SOFT = String.raw`(?:(?:ok|okay|but|and|so|hm+|huh|lol|haha|oh|wait|well|um|uh|sorry|sry|hey|yeah|no|really) )*`;
const TAIL = String.raw`(?: (?:though|tho|then|tbh|lol|haha|so|please|pls|bro|man|mate|dude|exactly|now))*`;
const whole = (...ways: string[]) => new RegExp(`^${SOFT}(?:${ways.join('|')})${TAIL}$`);

const WHY = whole(
  'why',
  'why (?:is that|not|so|that|that one|this|those|him|her|them|do you (?:say|think) (?:that|so)|would you|is it)',
  "why's that",
  'whys that',
  'how (?:come|so)',
  'what for',
  'since when',
  'says who',
  'because',
  'what makes you (?:say|think) (?:that|so)',
  "what(?: is|'s|s) (?:the|your) reason",
  'reason',
);
const AGAIN = whole(
  '(?:can|could|would|will) (?:you|u) (?:say|repeat) (?:that|it)(?: again)?(?: for me)?',
  'say (?:that|it)(?: one)?(?: more time| again)',
  'say again',
  'repeat(?: that| it)?',
  'come again',
  'one more time',
  'pardon',
  'what was that',
  '(?:what|wat|wut)',
  'what did (?:you|u) (?:just )?say',
  "i (?:missed|didn't (?:catch|hear|get)) (?:that|it|you)",
);
const SIMPLER = new RegExp(
  [
    String.raw`\b(?:say|put|explain|write|speak|talk)\b.*\b(?:simpl(?:er|y|e)|eas(?:ier|y)|plainly|slower|shorter)\b`,
    String.raw`^(?:simpler|slower|shorter)\b`,
    String.raw`\b(?:in|plain|simple) english\b|\bdumb it down\b|\bstep by step\b|\beli5\b`,
    String.raw`\b(?:small|easy|simple)(?:er)? words\b`,
    String.raw`\b(?:what|wat) (?:do|does|did) (?:you|u|that|it|this) (?:even )?mean\b|^(?:wdym|meaning)\b`,
    String.raw`\b(?:don't|dont|didn't|do not) (?:understand|follow|get (?:it|that|you|what you))\b`,
  ].join('|'),
);
const STEPS = /\bsteps?\b/;
const DOUBT = whole(
  '(?:for real|seriously|srsly|really)',
  '(?:are )?(?:you|u) (?:really |absolutely |totally )?(?:sure|certain|positive|serious)(?: about (?:that|this|it))?',
  'is (?:that|it) (?:really )?true',
  '(?:do you |you |u )?(?:really |actually )?mean (?:that|it)',
  'final answer',
);
/** Alone and with no question mark, these agree instead. */
const DOUBT_ASKED = /^(?:sure|true|certain|positive|honestly|fr|yeah|yes) ?\?/;
const begins = (...ways: string[]) =>
  new RegExp(`^(?:(?:oh|well|um|uh|ok|hm+|lol|haha) )*(?:${ways.join('|')})(?= |$)`);
const AGREES = begins(
  'yes|yeah|yea|yeh|yep|yup|ye|ya|yh|aye|sure|definitely|totally|of course|ofc|course|probably|always|every time',
  'i (?:do|did|am|have|will|would|was|can)|(?:he|she|it|they) (?:does|did|is|has|was|do|are|have|were)',
  'a bit|a little|kind of|kinda|sort of|i think so|i guess so|go for it',
);
const DENIES = begins(
  "no|nah|nope|naw|na|never|neither|none|nothing|hardly|i doubt it|(?:i )?don't think so",
  'not (?:really|yet|at all|much|anymore|today|tonight|this time)',
  "i (?:don't|didn't|haven't|can't|won't|wasn't|wouldn't|am not)",
  "(?:he|she|it|they) (?:doesn't|didn't|hasn't|isn't|wasn't|don't|haven't|aren't|weren't)",
);
/** Answers that put off the question, which are neither yes nor no. */
const UNSURE = /\b(?:idk|don't know|not sure|no idea|no clue|dunno|maybe|depends)\b/;

/** The line with its marks gone, for the patterns above. */
const plain = (clean: string) =>
  clean
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const sentences = (text: string) => text.match(/[^.?!]+[.?!]*["'”’]?/g)?.map((part) => part.trim()) ?? [text];
const asks = (text: string) => /\?["'”’]?$/.test(text.trim());

/** The commander's last line, if the player can still be answering it. */
function lastLine({ past, ask }: Moment): number {
  const last = past.findLastIndex((turn) => turn.by === 'me');
  const between = past.slice(last + 1).filter((turn) => turn.by === 'you').length;
  return last >= 0 && between < 2 && ask.scene.now - past[last]!.at < STALE ? last : -1;
}

/** Orders in a row, as steps to take one after another. */
function steps({ heard, text }: HeardTurn): string | undefined {
  const verbs = new Set(
    heard.words.filter(({ tag, word, lemma }) => tag === 'verb' && word === lemma).map((w) => w.word),
  );
  const orders = sentences(text).filter((one) => !asks(one) && verbs.has(bareWords(one)[0] ?? ''));
  if (orders.length < 2) return undefined;
  const lower = orders.map((one) => one.charAt(0).toLowerCase() + one.slice(1));
  return `First, ${lower[0]} ${lower
    .slice(1)
    .map((one, after) => (after ? `After that, ${one}` : `Then ${one}`))
    .join(' ')}`;
}

/** How they begin when they say a thing again, which is not said twice. */
const AGAINS = /^(?:I said:|Once more\.|Again, then\.|Short version:) /;
const pick = <Item>(from: readonly Item[], seed: number): Item => from[roll(seed) % from.length]!;
const again = (text: string, seed: number) =>
  pick(['I said: ', 'Once more. ', 'Again, then. '], seed) + text.replace(AGAINS, '');

/** What the last line comes down to: its steps, the reason for it, or the sentence that says the most of it. */
function simpler(turn: HeardTurn, why: string | undefined, line: string): string | undefined {
  const text = turn.text.replace(AGAINS, '');
  const core = sentences(text).find((one) => !asks(one) && bareWords(one).length > 3);
  const inSteps = STEPS.test(line) ? steps(turn) : undefined;
  return inSteps ?? why ?? (core && core !== text ? `Short version: ${core}` : undefined);
}

/** What a line asks of the commander's last one: by its words, or else by the move it was read as. */
type Wish = 'why' | 'simpler' | 'again' | 'doubt';
const READ_AS: Readonly<Record<string, Wish>> = {
  'short.why': 'why',
  'short.why_not': 'why',
  'short.what': 'again',
  'short.what_mean': 'simpler',
  'short.simpler': 'simpler',
  'short.too_long': 'simpler',
  'short.really': 'doubt',
  'short.sure': 'doubt',
};
function wishOf(line: string, { heard, reads }: Moment): Wish | undefined {
  if (WHY.test(line)) return 'why';
  if (SIMPLER.test(line)) return 'simpler';
  if (AGAIN.test(line)) return 'again';
  if (DOUBT.test(line) || DOUBT_ASKED.test(heard.clean)) return 'doubt';
  const [first] = reads;
  return first && first.sure >= 0.5 ? READ_AS[first.move] : undefined;
}

/** Slots from one line, and from another what the first lacks. Whoever it is about comes from one of them whole. */
function joined(first: Slots, second: Slots): Slots {
  if (!first.they) return { ...second, ...first };
  return { ...second, who: '', they: '', them: '', their: '', ...first };
}

export const followOf =
  (moves: Moves): Part =>
  (moment) => {
    const { past, heard, ask } = moment;
    const index = lastLine(moment);
    const last = past[index];
    if (!last?.mark) return [];
    const { mark } = last;
    const reply = asReply(moves.get(mark.move)?.replies[mark.reply ?? -1] ?? '');
    const line = plain(heard.clean);
    const said = new Set(past.filter((turn) => turn.by === 'me').map(({ text }) => bareWords(text).join(' ')));
    const domain = mark.move.split('.')[0]!;

    // Whoever is at the door is asked for by the name that was given.
    if (mark.move === 'play.knock' && line.split(' ').length <= 5 && !heard.questions.length)
      return [
        { say: `${line.charAt(0).toUpperCase()}${line.slice(1)} who?`, sure: 0.97, mark: { move: 'play.knock_who' } },
      ];

    // A reply keeps to what was named when it was said. Only what they make of a new answer takes up the new one first.
    const asked = past.slice(0, index).findLastIndex((turn) => turn.by === 'you');
    const then = asked < 0 ? {} : slotsOf({ ask, heard: past[asked]!.heard, past: past.slice(0, asked) }, domain);
    const now = slotsOf(moment, domain);
    const filled = (key: 'why' | 'yes' | 'no' | 'other') => {
      const slots = key === 'other' ? joined(now, then) : joined(then, now);
      const say = reply[key] === undefined ? undefined : fill(reply[key], slotsFor(reply.if, slots, ask));
      return say && !said.has(bareWords(say).join(' ')) ? say : undefined;
    };
    const offer = (say: string | undefined, sure: number): Offer[] =>
      say ? [{ say, sure, mark, ...(reply.tone && { tone: reply.tone }) }] : [];

    const wish = wishOf(line, moment);
    const why = filled('why');
    if (wish === 'why') return offer(why, 0.97);
    if (wish === 'doubt') return offer(why && `Yes. ${why}`, 0.9);
    if (wish === 'again') return offer(again(last.text, ask.seed), line.includes(' ') ? 0.95 : 0.9);
    if (wish === 'simpler') return offer(simpler(last, why, line), line.length < 70 ? 0.95 : 0.6);
    if (!answersAsked(past.slice(0, index), last, reply) || heard.questions.length || heard.corrects) return [];
    return answered(line).flatMap(([key, sure]) => offer(filled(key), sure));
  };

/** Whether the last line is the reply's own question, and not what the commander made of an answer to it. */
const answersAsked = (before: readonly HeardTurn[], last: HeardTurn, reply: Reply) => {
  const mark = before.findLast((turn) => turn.by === 'me')?.mark;
  return (
    asks(last.text) && reply.say.includes('?') && !(mark?.move === last.mark?.move && mark?.reply === last.mark?.reply)
  );
};

/** How a line answers a question, with how sure that is: a bare "yeah" is surer than one with a story after it. */
function answered(line: string): readonly (readonly ['yes' | 'no' | 'other', number])[] {
  const count = line.split(' ').length;
  const clear = count <= 3 ? 0.97 : count <= 8 ? 0.8 : 0.6;
  const other = ['other', count <= 4 ? 0.7 : count <= 10 ? 0.5 : 0.35] as const;
  if (UNSURE.test(line)) return [other];
  if (DENIES.test(line) || /^(?:yeah|sure|well|ok) (?:no|nah|not)\b/.test(line)) return [['no', clear], other];
  if (AGREES.test(line)) return [['yes', clear], other];
  return [other];
}

export const follow: Part = followOf(MOVES);
