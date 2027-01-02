// The questions a player asks about the plan, answered from what stands agreed: whose job is what, who is behind whom,
// what comes first, what is left over, what they said they would do if something happens, and the whole of it again.
import { isUnderway } from './planGate.ts';
import { asksIf, ifFor } from './planIfs.ts';
import { fits, isPerson } from './planMatch.ts';
import { placeIn } from './planOrder.ts';
import { leftOver, forWhom } from './planShare.ts';
import type { Plan, Planned } from './planState.ts';
import {
  capital,
  ifText,
  partOf,
  placeOf,
  recap,
  ruleText,
  shareText,
  stepText,
  stepsText,
  the,
  together,
} from './planSay.ts';
import { whenText } from './planTime.ts';
import { isCareful, whoView } from './planViews.ts';
import { whatIf, isKnown } from './planWhatIf.ts';
import { actOf, bare, MINE, PLAYER, type Sentence, shared, type Who, whoStarts } from './planWords.ts';
import type { Moment } from './types.ts';
import { pattern } from './planRe.ts';

export interface Reply {
  readonly move: string;
  readonly says: readonly (string | undefined)[];
  readonly sure: number;
}
interface Asked {
  readonly q: string;
  readonly sentence: Sentence;
  readonly plan: Plan;
  readonly planned: Planned;
  readonly moment: Moment;
}
type Answerer = (asked: Asked) => Reply | undefined;

const KNOWN = 0.95;
const OPINION = 0.9;
/** A sum is right or wrong, and no other part can do it. */
const SUMMED = 0.99;
export const reply = (move: string, sure: number, ...says: (string | undefined)[]): Reply | undefined => {
  const some = says.filter(Boolean);
  return some.length ? { move: `plan.${move}`, says: some, sure } : undefined;
};
/** Who a word of the question means. */
const whoIs = (word: string, { sentence, planned }: Asked): Who | undefined =>
  whoStarts(word, sentence.by, planned.cast)?.who;
const nameOf = (who: Who) => (who === MINE ? 'Me' : who === PLAYER ? 'You' : who);

const RECAP = pattern`\b(?:recap|(?:say|read|give|tell|list|run|walk|repeat|send)\b.*\b(?:back|again|once more
  |plan|order|line
    |split|it for me|through (?:it|everything)|what (?:i|you|we)(?: have)? got|so i know)|who (?:has|is|does
    |got) (?:got |doing |on |has )?what|what does (?:everyone|everybody|each of us) (?:have|do)|what(?: is
    | was)? the (?:whole |full |final )?(?:plan|order|split)(?! for (?:the|dinner)\b)|remind me (?:of )?(?:the
    |who|what)|sum it up|where(?: is| am| are)? (?:me|i|you)\b.*\bwhere(?: is| am| are)? (?:me|i|you)|(?:whole
    |full) (?:plan|order|thing|line)|what did we (?:decide|agree|settle|end up)(?: on)?|plan again|go over (?:it
    |the plan)|sum up|summary|(?:short|long) version|hear the plan|what we agreed|repeat (?:it|all|the)
    |who (?:brings|takes|carries) what)\b|\bplan is(?: what)?$|^(?:the |of the )?(?:plan|order)$|^tell (?:him
    |her|them|\w+) the plan`;

const NOT_BACK =
  /\b(?:never mind|cancel|scrap|forget|drop|good plan|what (?:i|you) (?:do|should)|falls? to me|my job|your job)\b/;

const recapOf: Answerer = ({ q, plan, planned, sentence }) => {
  // "Never mind the plan" and "order: you, me" ask for nothing, and neither does "good plan?".
  if (
    !RECAP.test(q) ||
    NOT_BACK.test(sentence.text) ||
    (/^(?:the )?(?:plan|order)$/.test(q) && planned.sentences.length > 1)
  )
    return undefined;
  const about =
    /\border\b|\bline\b/.test(q) && plan.order.length
      ? 'order'
      : /\bwho\b|\bsplit\b|\beveryone|\bgot\b/.test(q)
        ? 'jobs'
        : 'all';
  const all = recap(plan, about) ?? recap(plan);
  const first = planned.before.choice?.mine;
  return all
    ? reply('recap', KNOWN, all)
    : first
      ? undefined
      : reply('recap', 0.75, 'We have no plan yet. Tell me what you want, and I will say it back.');
};

const MY_JOB = pattern`\b(?:what|which|where)(?: one| side| part| gate| spot)? (?:is|was|are) (?:my (?:job|part
  |role|task|spot
    |side|gate)|mine)\b|\bwhat(?: do| should| must| am| was)? i (?:must )?(?:do|doing|have to do|supposed to do
    |on)\b|\bwhat (?:do|should|must) i (?:do|have)\b|\b(?:which|what) (?:side|gate|one|spot|part|job) (?:am|do
    |did|was) i\b|^where (?:am|was) i\b|^(?:so )?what am i$|\b(?:tell me|remind me)\b.*\bwhat i (?:am|do
    |should)\b|\bwhat falls to me\b|\b(?:which|what) (?:duty|door|corner) (?:is mine|did i|do i)\b
    |\bi am on what\b|\bi forgot my (?:job|part)\b|\bmy job is$|^(?:and )?(?:me|mine)$|\bmy (?:one |only 
    |own )?(?:job|part|role|task|spot|side|bit)(?: again| then)?$`;
const YOUR_JOB = pattern`\b(?:what|which|where)(?: one| side| part| gate)? (?:is|was|are) (?:your (?:job|part
  |role|task|spot|side
    |gate|bit|duty)|yours)\b|\bwhat are you (?:doing|on|up to)\b(?! (?:tonight|today|after|now))
    |\bwhat do you do\b|^(?:and )?(?:you|yours)$|^where (?:are|will) you(?: be)?(?: (?:going to|gonna) \w+)?$
    |\byou are (?:where|doing what|on what)\b|\b(?:tell me|remind me) what you are\b|\byou (?:are going to
    |will) do what$|\bwhat will you (?:be doing|do)\b|\bwhat did i tell you to do\b|\byou (?:remember your
    |know what you have)\b|\b(?:which|what) (?:side|gate|one|spot|part|job) (?:are|do|did|have) you\b
    |\byour (?:job|part|role|task)(?: again| then)?$`;

/** What one of them has to do, or where they stand in the line. */
function jobAnswer(plan: Plan, who: Who, sentence: Sentence): Reply | undefined {
  const line = /\bwhere\b|\bspot\b|\bplace\b/.test(sentence.text);
  const [job, place] = [partOf(plan, who), placeOf(plan, who)];
  const said = line ? [place, job] : [job, place];
  return reply('job', KNOWN, together(...said) || undefined);
}
const jobsAsked: Answerer = (asked) => {
  const { q, plan, sentence, planned } = asked;
  if (/\b(?:like|hate|rather|give me|sucks?|swap|switch|change)\b/.test(q)) return undefined;
  const who = MY_JOB.test(q) ? PLAYER : YOUR_JOB.test(q) ? MINE : undefined;
  const verb = /^(?:so )?(?:what|whom?) (?:do|am|are|should) (i|you) (\w+?)(?:ing)?(?: again| then| now)?$/.exec(q);
  const doer = verb && (verb[1] === 'i' ? PLAYER : MINE);
  const task = doer ? (plan.jobs[doer] ?? []).filter((job) => job.startsWith(verb[2]!.slice(0, 4))) : [];
  if (task.length)
    return reply('job', KNOWN, `${capital(partOf({ ...plan, jobs: { [doer!]: task } }, doer!) ?? task[0]!)}.`);
  if (who) {
    if (/\bwaiting\b/.test(q)) return undefined;
    const watches = plan.ifs.findLast(({ then }) => actOf(then.split(' ')[0]!));
    return (
      jobAnswer(plan, who, sentence) ??
      (who === MINE && watches ? reply('job', KNOWN, `${capital(ifText(watches))}.`) : undefined) ??
      (Object.keys(plan.jobs).length || plan.choice
        ? reply(
            'job',
            0.75,
            `${nameOf(who)}? Nothing yet. ${who === MINE ? 'Where do you want me?' : 'What would you like?'}`,
          )
        : undefined)
    );
  }
  const named = pattern`^(?:and |what (?:is|does|about|will) |where (?:is|does|did i (?:say i (?:would|will) )?(?:put
      |want)) )?(\S+?)(?:'s)?(?: (?:do|doing|on|up to|go|stand|job|again|at|then|have|be|supposed to (?:do|be|go
      |stand)))*$`.exec(q);
  const other = named && whoIs(named[1]!, asked);
  if (!other || other === MINE || other === PLAYER || !isPerson(other, planned.cast)) return undefined;
  return jobAnswer(plan, other, sentence);
};

const BESIDE = pattern`\bwho(?: is going in| is| goes| comes| do i have| will be)? (?:right |just 
  |directly )?(behind|after
    |in front of|ahead of|before|next to) (\S+)`;
const ALSO = /^(?:and )?(?:right |just )?(behind|after|in front of|ahead of|before) (\S+)$/;
const beside: Answerer = (asked) => {
  const { q, plan } = asked;
  const found = BESIDE.exec(q) ?? ALSO.exec(q);
  const who = found && whoIs(found[2]!, asked);
  if (/^who is (?:behind|ahead of|in front of) who(?:m)?$/.test(q)) return reply('place', KNOWN, recap(plan, 'order'));
  if (!found || !who || !plan.order.length) return undefined;
  const index = plan.order.indexOf(who);
  if (index < 0) return undefined;
  const back = /^(?:behind|after|next)/.test(found[1]!);
  const other = plan.order[back ? index + 1 : index - 1];
  if (!other)
    return reply(
      'place',
      KNOWN,
      back
        ? `Nobody. ${who === PLAYER ? 'You are' : who === MINE ? 'I am' : `${who} is`} last.`
        : `Nobody. ${who === PLAYER ? 'You are' : who === MINE ? 'I am' : `${who} is`} in front.`,
    );
  return reply('place', KNOWN, `${nameOf(other)}.`, `${nameOf(other)}, as we said.`);
};

const RANKS = ['first', 'second', 'third', 'fourth'];
const WHO_FIRST = pattern`\b(?:who(?:'s)?|which(?: one)? of us)\b.*\b(first|last|second|third|fourth|front|back
  |rear|lead|leads
    |leading|point|middle|starts|begins)\b`;
const ranked: Answerer = ({ q, plan, moment }) => {
  const found = WHO_FIRST.exec(q);
  if (!found) return undefined;
  const [, word = ''] = found;
  const last = /^(?:last|back|rear)$/.test(word);
  const holder =
    last && !plan.order.length
      ? Object.entries(plan.jobs).find(([, jobs]) => jobs.some((job) => /\bbacks?\b|\brear\b/.test(job)))?.[0]
      : undefined;
  const index = word === 'middle' ? Math.floor(plan.order.length / 2) : Math.max(0, RANKS.indexOf(word));
  const who = holder ?? (last ? plan.order.at(-1) : plan.order[index]);
  if (who && (holder || plan.order.length > 1 || index === 0)) {
    const how = last ? 'last' : word === 'middle' ? 'in the middle' : RANKS[index];
    const goes = who === PLAYER ? 'You go' : who === MINE ? 'I go' : `${who} goes`;
    return reply('first', KNOWN, `${nameOf(who)}.`, `${goes} ${how}.`);
  }
  return /\b(?:first|lead|front|through|point)\b/.test(q)
    ? reply('first', OPINION, ...whoView('first', moment))
    : undefined;
};

const STEP = pattern`\b(?:which(?: one| of them)?|what|where)\b.*\b(first|last|second|third|next|start|starting|begin
    |beginning)\b|^(?:and )?(?:then|next|after (?:that|this|it)|then what|what then)$
    |\bwhat(?: do we do)? (?:is |comes? |was )?(?:next|then)$`;
const AFTER = /\b(?:what|which)?\b.*\b(after|before) (?:the |we )?(.+)$|^(?:and |so )?(?:what )?(after)(?: that)?$/;
/** "It's been 5 minutes", "camp is clear": a step is behind them, and the next one comes. */
const DONE = /\b(?:done|been|is up|over|cleared|is clear|dead|down|finished|dealt with|open|got it|got the)\b/;
const behind: Answerer = ({ q, plan, planned, sentence }) => {
  if (planned.changes.length || sentence.asks || sentence.marked || plan.steps.length < 2 || !DONE.test(q))
    return undefined;
  const index = plan.steps.findIndex((one) => fits(q, one));
  const next = plan.steps[index + 1];
  return index >= 0 && next
    ? reply('next', OPINION, `Then ${stepText(next)}.`, `Good. Now ${stepText(next)}.`)
    : undefined;
};

const steps: Answerer = ({ q, plan, moment, sentence }) => {
  if (
    (!plan.steps.length && !plan.pick) ||
    !(sentence.asks || sentence.marked || /^(?:and |then |so )?(?:what|which|then|next|after)\b/.test(q))
  )
    return undefined;
  const list = plan.steps.length ? plan.steps : [plan.pick!];
  if (/^how many\b.*\b(?:is that|in all|altogether|are we doing|do we do)$/.test(q))
    return reply('step', KNOWN, `${list.length}. ${capital(stepsText(plan) ?? the(list[0]!))}.`);
  const told = moment.past.findLast(({ by }) => by === 'me')?.heard.clean ?? '';
  const way = AFTER.exec(q);
  // "What comes before the log?" and then "and after?" still asks about the log.
  const earlier =
    way && !/^(?!that|this|it)./.test(way[2] ?? '')
      ? AFTER.exec(moment.past.findLast(({ by }) => by === 'you')?.heard.clean ?? '')
      : undefined;
  const about = (earlier?.[1] === 'before' ? earlier[2] : way?.[2])?.split(',')[0];
  const named = about && !/^(?:that|this|it)$/.test(about) ? list.findIndex((one) => fits(about, one)) : -1;
  if (way && named >= 0) {
    const after = (way[1] ?? way[3]) === 'after';
    const one = list[named + (after ? 1 : -1)];
    return reply(
      'step',
      KNOWN,
      one ? sentenceOf(one) : after ? 'Nothing. That is the last of it.' : 'Nothing. We start with that.',
    );
  }
  const found = STEP.exec(q);
  if (
    !found &&
    !/\bwhat do we (?:end|finish) (?:with|on)\b/.test(q) &&
    !/^(?:and )?(?:what )?(?:comes )?after(?: that| this| it)?$|^and what after$/.test(q)
  )
    return undefined;
  const word = /\b(?:end|finish) (?:with|on)\b/.test(q) ? 'last' : (found?.[1] ?? 'then');
  if (/^(?:first|start|begin)/.test(word))
    return reply('step', KNOWN, sentenceOf(list[0]!), `${sentenceOf(list[0]!).slice(0, -1)} first.`);
  if (word === 'last') return reply('step', KNOWN, sentenceOf(list.at(-1)!));
  if (word === 'second' || word === 'third')
    return list[RANKS.indexOf(word)] ? reply('step', KNOWN, sentenceOf(list[RANKS.indexOf(word)]!)) : undefined;
  const index = list.findIndex((one) => fits(told, one));
  const one = list[index + 1];
  return reply('step', KNOWN, one ? sentenceOf(one) : 'Nothing. That was the last of it.');
};
const sentenceOf = (step: string) => `${stepText(step).charAt(0).toUpperCase()}${stepText(step).slice(1)}.`;

/** Who has something, or does it. */
const holder: Answerer = ({ q, plan, planned }) => {
  const found = pattern`^(?:who|which of us|which one of us)(?: of us)?(?: is| has| got| have| does| do| will| was
      | should)*(?: got| doing| on| with| going to| supposed to| still)* (.+?)(?: again| then| now
      | though)*$`.exec(q);
  if (!found || /\b(?:coming|with us|faster|better|stronger|turn|what|who)\b|\bwants? to\b/.test(found[1]!))
    return undefined;
  const what = found[1]!
    .replace(/^(?:takes?|gets?|has|does|holds?|ought to hold) (?=\S)/, '')
    .replace(/ while .*$/, '');
  const heals = /\b(?:hurt|hit|bleeding|heal|heals|healing)\b/.test(what);
  const who = Object.entries(plan.jobs).find(([, jobs]) =>
    jobs.some((job) => fits(what, job) || (heals && /\b(?:medic|medpatch(?:es)?|patch(?:es)?|heal)\b/.test(job))),
  )?.[0];
  if (who) {
    const part = partOf({ ...plan, jobs: { [who]: plan.jobs[who]!.filter((job) => heals || fits(what, job)) } }, who);
    return reply(
      'who',
      KNOWN,
      `${nameOf(who)}.`,
      part && `${nameOf(who)}. ${part.charAt(0).toUpperCase()}${part.slice(1)}.`,
    );
  }
  if (plan.open) return undefined;
  const busy = Object.values(plan.jobs).some((jobs) => jobs.length);
  const was = Object.values(planned.before.jobs).some((jobs) => jobs.some((job) => fits(what, job)));
  return busy || was
    ? reply('who', 0.85, 'Nobody at the moment. Do you want me on it?', 'No one yet. I can take it.')
    : undefined;
};
/** "Who is coming": the one they picked, or whom a condition named once it came true. */
const coming: Answerer = ({ q, plan }) => {
  if (!/\b(?:who|where|which|what) (?:is|are|do|does)?\b.*\b(?:coming|with us|going|take|taking|take)\b/.test(q))
    return undefined;
  const then = plan.now?.then;
  const said = then ? sentenceOf(then.replace(/^we /, 'we ')) : plan.pick && sentenceOf(plan.pick);
  return reply('pick', KNOWN, said);
};

const SUM = pattern`\bwhat\b.*\b(?:leaves?|left|over|remains?)\b|\bwhat (?:do|does) (?:i|you|we|the \w+|\w+) get\b
    |\bhow (?:many|much)\b|\bin total\b|\btotal is$|\bwhat(?: is|'s)? left\b|^(?:so )?(?:\d+|one|two
    |three) (?:spare|left|over|to spare)\b|\badds? up\b|^(?:so )?(?:the )?\w+ (?:has|gets)$`;
const sum: Answerer = (asked) => {
  const { q, plan, planned } = asked;
  const { share } = plan;
  const left = share && leftOver(share);
  if (
    left &&
    left > 0 &&
    /\bwhat (?:do|should|shall) (?:we|i) (?:do|buy|use)\b.*\b(?:last|rest|left|remaining|other)\b/.test(q)
  )
    return reply(
      'left_over',
      OPINION,
      `Keep the ${left} back. Something always breaks.`,
      `Medpatches, if ${left} buys any. Nobody ever had one too many.`,
    );
  // A sum put in one breath is a riddle, unless it asks what is left.
  if (!share || !SUM.test(q) || (!planned.before.share && !/\b(?:left|leaves?|over|adds? up|get)\b/.test(q)))
    return undefined;
  const spent = share.parts.reduce((all, { count }) => all + count, 0);
  if (/\badds? up\b/.test(q)) {
    if (share.total === undefined) return reply('share', OPINION, `That makes ${spent}. How many do we have?`);
    const over = spent - share.total;
    return reply(
      'share',
      SUMMED,
      over === 0
        ? `It does. ${shareText(plan)}, all ${share.total}.`
        : over > 0
          ? `No, that is ${spent} and we have ${share.total}.`
          : `Almost. That is ${spent} of ${share.total}, so ${-over} over.`,
    );
  }
  const who =
    /\b(?:do|does|have|has|am|are|did) (i|you|we)\b|\b(?:i|you) (?:have|get|got)\b|\bleave (me|you|us)\b/.exec(q);
  const to = who?.[1] ?? who?.[2] ?? who?.[0]!.split(' ')[0];
  const person = to && to !== 'we' && to !== 'us' ? whoIs(to, asked) : undefined;
  const part =
    (person && share.parts.find((one) => one.to === person)) ??
    (person ? undefined : share.parts.find((one) => one.to !== MINE && one.to !== PLAYER && fits(q, one.to)));
  if (part)
    return reply(
      'share',
      KNOWN,
      `${part.count} ${forWhom(/^(?:me|you)$/.test(part.to) ? part.to : the(part.to))}.`,
      `${part.count}.`,
    );
  if (left === undefined)
    return share.parts.length
      ? reply('share', 0.85, `Depends on how many we start with. So far that is ${spent}.`)
      : undefined;
  if (left < 0) return reply('share', SUMMED, `Nothing. That is ${-left} more than we have.`);
  return reply(
    'share',
    SUMMED,
    left ? `${left}.` : 'None. They are all spoken for.',
    left ? `${left} left over.` : undefined,
  );
};
/** Nobody has said how to share it yet, and the commander is asked. */
const splits: Answerer = ({ q, plan, moment }) => {
  const { share } = plan;
  if (!share?.total || share.parts.length || !/\b(?:how|what)\b.*\b(?:split|share|divide|do it|spread)\b/.test(q))
    return undefined;
  const { total } = share;
  const each = Math.max(1, Math.floor(total / (isCareful(moment.ask.self) ? 5 : 4)));
  if (share.between && share.between.length === 3)
    return reply(
      'share',
      OPINION,
      `${each} for each gate and ${total - 2 * each} for the core. The core loses us the mission.`,
    );
  return reply(
    'share',
    OPINION,
    `Half each, and one kept back. ${Math.floor((total - 1) / 2)} and ${Math.floor((total - 1) / 2)}.`,
  );
};

const LONG = /^(?:so |and )?how long (?:do|can|did|have|are|will|is)\b/;
const when: Answerer = ({ q, plan }) => {
  const doing = /^(?:so |and )?when (?:do|does|will|are|should|can|is) (?:we|you|i|\w+) (.+)$/.exec(q)?.[1];
  const sign = doing && plan.ifs.find(({ then }) => fits(doing, then));
  if (sign) return reply('when', KNOWN, `When ${sign.when}.`, `${capital(ifText(sign).replace(/^if/, 'when'))}.`);
  const limit = LONG.test(q) && plan.rules.find((one) => / at most$/.test(one));
  if (limit) return reply('rule', KNOWN, `${capital(limit)}.`, `${capital(limit)}, then we are out.`);
  if (
    !pattern`^(?:so |and )?(?:when|what (?:time|day)|(?:at the )?same time|which day|what (?:is|was) the time)\b`.test(
      q,
    ) ||
    !plan.when
  )
    return undefined;
  const text = whenText(plan)!;
  return reply('when', KNOWN, `${text.charAt(0).toUpperCase()}${text.slice(1)}.`);
};

/** "What if we get jumped": what they agreed for it, or what the commander would do. */
const troubles: Answerer = ({ sentence, plan, planned, moment }) => {
  const what = asksIf(sentence, planned.cast);
  const last = moment.past.findLast(({ by }) => by === 'me')?.mark?.move;
  if (
    !what &&
    last === 'plan.what_if' &&
    /\b(?:not|without)\b.*\b(?:run|running|retreat|fall back|falling back|leave|leaving|back)\b/.test(sentence.text)
  ) {
    const before = moment.past.filter(({ by }) => by === 'you').at(-1)!.heard.clean;
    return reply('what_if', OPINION, ...whatIf(before, true));
  }
  if (!what) return undefined;
  const agreed = ifFor(plan, what);
  if (agreed) return reply('what_if', KNOWN, `${capital(ifText(agreed))}.`, `As we said, ${ifText(agreed)}.`);
  const rule = plan.rules.find((one) => shared(one, what) > 0);
  if (rule) return reply('what_if', KNOWN, `We stick to it. ${capital(ruleText(rule))}.`);
  // "If they come, do you shoot or hide him" asks to choose.
  if (plan.choice && plan.choice.asked !== planned.before.choice?.asked) return undefined;
  // What nobody foresaw is a question about a plan only where there is one.
  return reply('what_if', isKnown(what) ? 0.86 : isUnderway(plan) ? 0.6 : 0.28, ...whatIf(what));
};

/** "The gate is nearly gone, what do we do": a rule they made for it holds. */
const ruled: Answerer = ({ q, sentence, plan, planned, moment }) => {
  if (
    !pattern`\bwhat (?:do|should|would) (?:we|you|i) do\b(?! with)|\bwhat now\b|\bwhat then\b|\bwhat (?:are
      |do) you wait(?:ing)?\b|\bthen what\b|\bwhen do you\b`.test(`${q} ${sentence.text}`)
  )
    return undefined;
  const wait = /\bwait(?:ing)?\b/.test(q)
    ? /\bwait for (.+?)(?: before| until|$)/.exec([...(plan.jobs[MINE] ?? []), ...plan.rules].join(' . '))?.[1]
    : undefined;
  if (wait) return reply('rule', KNOWN, `${capital(wait)}.`, `For ${wait}, as you said.`);
  const line = planned.sentences.map(({ text }) => text).join(' . ');
  const rule =
    planned.before.rules.find((one) => shared(one, line) > 0) ??
    (/\bwait(?:ing)?\b|\bwhen do you\b/.test(q) ? plan.rules.at(-1) : undefined);
  if (rule)
    return reply(
      'rule',
      KNOWN,
      `${capital(ruleText(rule))}. We said so.`,
      `We keep to it. ${capital(ruleText(rule))}.`,
    );
  const before =
    /^(?:and |so )?(?:then what|what then|what)$/.test(q) && !isKnown(line)
      ? moment.past.findLast(({ by }) => by === 'you')
      : undefined;
  if (before && isKnown(before.heard.clean)) return reply('what_if', 0.8, ...whatIf(before.heard.clean));
  const agreed = ifFor(plan, line);
  return agreed
    ? reply('what_if', KNOWN, `${capital(ifText(agreed))}.`)
    : isKnown(line)
      ? reply('what_if', 0.8, ...whatIf(line))
      : undefined;
};

/** "How do we get out", where they have said how. */
const wayOut: Answerer = ({ q, plan }) => {
  if (!/\b(?:how|where) do we (?:get|go|come|head) (?:back )?(?:out|home|back)\b/.test(q)) return undefined;
  const leaves = (one: string) => /\b(?:leave|out|home|ring|exit|back to)\b/.test(one);
  const sign = plan.ifs.find(({ then }) => leaves(then));
  const step = plan.steps.find(leaves);
  return sign
    ? reply('way_out', KNOWN, `${capital(ifText(sign))}.`)
    : step
      ? reply('way_out', KNOWN, sentenceOf(step))
      : undefined;
};

/** "Your left or mine": the one who speaks is right. */
const whose: Answerer = ({ q, sentence, planned }) =>
  /\b(?:yours?|my|mine)(?: \w+)? or (?:yours?|my|mine)\b/.test(q) &&
  /\b(?:left|right)\b/.test(planned.sentences.map(({ text }) => text).join(' ') + sentence.text)
    ? reply(
        'whose_left',
        OPINION,
        'Yours. I turn round and make it mine.',
        'Yours, as you come in. I face the same way.',
      )
    : undefined;

/** "What was the rule again". */
const rules: Answerer = ({ q, plan }) =>
  /\b(?:what|which)\b.*\brules?\b/.test(q) && plan.rules.length
    ? reply('rule', KNOWN, ...plan.rules.slice(-1).map((one) => `${capital(ruleText(one))}.`))
    : undefined;

/** "Is Nora in the middle?", "am i on the left?": yes or no, and how it stands. */
const check: Answerer = (asked) => {
  const { q, plan, sentence } = asked;
  const found =
    pattern`^(?:is|are|am|do|does|will|so) (\S+) (?:still |really |not )?(.+?)(?: (?:still|again|then|now|yes
      |yeah))*$`.exec(q.replace(/^so (?=is|are|am|do)/, '').replace(/^you still\b/, 'are you still'));
  const who = found && whoIs(found[1]!, asked);
  if (!found || !who || (!sentence.marked && !sentence.asks)) return undefined;
  const index = placeIn(found[2]!, sentence.by, asked.planned.cast);
  const place = placeOf(plan, who);
  if ((index === 'first' || index === 'last') && place)
    return reply(
      'check',
      KNOWN,
      `${(index === 'first' ? plan.order[0] : plan.order.at(-1)) === who ? 'Yes' : 'No'}. ${capital(place)}.`,
    );
  const part = partOf(plan, who);
  const known = Object.values(plan.jobs).flat();
  if (!part || !known.some((job) => fits(found[2]!, job))) return undefined;
  return reply(
    'check',
    KNOWN,
    `${plan.jobs[who]!.some((job) => fits(found[2]!, job)) ? 'Yes' : 'No'}. ${capital(part)}.`,
  );
};

const ANSWERERS: readonly Answerer[] = [
  check,
  rules,
  wayOut,
  whose,
  troubles,
  ruled,
  recapOf,
  jobsAsked,
  beside,
  ranked,
  coming,
  behind,
  steps,
  splits,
  sum,
  when,
  holder,
];

/** What the plan has to say to one question. */
export function fromPlan(sentence: Sentence, planned: Planned, moment: Moment): Reply | undefined {
  const words = bare(sentence.text).replace(
    /^(?:remind me|tell me|do you remember|and),? (?=(?:who|what|which|where|when)\b)/,
    '',
  );
  const asked: Asked = { q: words, sentence, plan: planned.plan, planned, moment };
  for (const answer of ANSWERERS) {
    const found = answer(asked);
    if (found) return found;
  }
  return undefined;
}
