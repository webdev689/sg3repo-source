// What a player and a commander have agreed, rebuilt from the talk's lines each time: what they do, who does what, in
// which order, what is shared out, when, and what they do if something goes wrong. A later line changes an earlier one.
import type { HeardTurn, Moment } from './types.ts';
import { choiceIn, decide } from './planChoice.ts';
import { isPlan, isUnderway, ofTheGame } from './planGate.ts';
import { asksIf, cameTrue, ifsIn, isRule, ruleIn } from './planIfs.ts';
import { changeOrder, changeSteps } from './planOrder.ts';
import { changeJobs, swapJobs } from './planJobs.ts';
import { type Share, shareOut } from './planShare.ts';
import { whenIn } from './planTime.ts';
import {
  bare,
  type Cast,
  core,
  meet,
  MINE,
  piecesIn,
  PLAYER,
  type Sentence,
  sentencesOf,
  shared,
  type Who,
  whoStarts,
} from './planWords.ts';
import { pattern } from './planRe.ts';

export interface Plan {
  /** What they choose between, which of it the commander spoke for, and what was settled. */
  choice?: { readonly options: readonly string[]; readonly asked: string; readonly roles?: boolean; mine?: string };
  pick?: string | undefined;
  /** Who does what, in the commander's words: "cover you". */
  jobs: Record<Who, string[]>;
  /** A job somebody has to do, asked and not settled. */
  open?: { readonly job: string; readonly among: readonly Who[] } | undefined;
  /** The last job they asked about, which "it" then means. */
  about?: string;
  /** Who goes first, second and last. */
  order: Who[];
  /** What is done first, second and last. */
  steps: string[];
  share?: Share;
  ifs: { readonly when: string; readonly then: string }[];
  rules: string[];
  when?: { day?: string; time?: string; part?: string };
  /** What they said would happen and now is so. */
  now?: { readonly when: string; readonly then: string } | undefined;
  /** What a line last changed. */
  latest?: Change;
  /** The steps were turned round in this very line. */
  turned?: boolean;
}

/** What a line did to the plan. */
export type Change =
  | 'pick'
  | 'jobs'
  | 'swap'
  | 'order'
  | 'steps'
  | 'share'
  | 'if'
  | 'when'
  | 'rule'
  | 'scrap'
  | 'keep'
  | 'now'
  | 'leave'
  | 'away';

export interface Planned {
  readonly plan: Plan;
  /** The plan before the last line, and what that line did to it. */
  readonly before: Plan;
  readonly changes: readonly Change[];
  readonly cast: Cast;
  readonly sentences: readonly Sentence[];
}

const empty = (): Plan => ({ jobs: {}, order: [], steps: [], ifs: [], rules: [] });
export const isEmpty = ({ pick, jobs, order, steps, share, ifs, rules, when }: Plan): boolean =>
  !pick && !Object.keys(jobs).length && !(order.length + steps.length + ifs.length + rules.length) && !share && !when;

const SCRAP = pattern`\b(?:scrap|forget|ditch|bin|cancel|drop|never mind|throw out|tear up|delete|undo|ignore
  |abandon) (?:that|it
    |this|all that|all of (?:that|it)|everything|what we said|(?:the|this|that) (?:whole |old )?(?:plan|thing
    |idea|order|one))\b(?! (?:and|then) )|\bstart (?:over|again|from (?:scratch|zero))\b|\bnew plan\b|\b(?:throw
    |tear) (?:it|that) (?:all )?(?:away|up|out)\b|\bclean slate\b|\bthe plan is (?:off|dead)\b|\b(?:none
    |no to all|not do any) of (?:that|this)\b|^all of that, no$|\bthat was a bad plan\b|\bfrom the top$`;
const WHOLE = /\b(?:all|everything|whole|plan|over|scratch|zero|slate|none|any|top)\b/;
const UNDO = /^(?:(?:oh|ok|hm+|no|sorry) )*(?:no wait|wait no|no no|scratch that|nope|i mean|wait)\b/;
const SWAP = pattern`\bswap(?:ped)? (?:us|with (?:me|you)|sides|jobs|roles|places|that|it|this|round|around|over
    |now)\b(?! for\b)|\b(?:let us|we|can we|lets) (?:swap|switch|trade)(?:ped|d)?\b|\b(?:switch|trade
    |exchange|change) (?:us|sides|jobs|roles|places)\b|\b(?:the )?other way (?:round|around)\b|\breverse\b
    |\b(?:flip|switch|turn) (?:it|that|us)(?: up| around| round)?(?:$|,)|\bflip (?:it|that|us)\b
    |\bother way\b(?!.*\b(?:in|out|if|to)\b)|\bswap \S+ and \S+|^(?:swap|switch|trade you)(?:$|,)|\b(?:give me
    |rather have|doing|take) your (?:job|side|spot|bit|part)\b|\b(?:change|trade|switch) with you\b|\b(?:take
    |do) (?:mine|my (?:job|side|spot|bit|part)),?(?: and)? i (?:will )?(?:take|do) (?:yours|your)\b
    |^(?:i )?(?:take|do) (?:yours|your (?:job|side|spot|bit|part)) and you (?:take|do) mine$`;
/** Only a place in the line, once they have swapped: "no flip it, you go first". */
const PLACES = /\b(?:first|last|front|back|behind)\b/;
/** "You hit them when they are close" gives a job, and the time for it goes without saying. */
const WHENEVER = /(?<=\b(?:i|you)\b.*) (?:when|once|as soon as) (?:we|they|it|he|she|everyone|i|you)\b(?!.*,).*$/;
/** "When we get there" is no condition either. */
const ONCE_THERE = pattern`^(?:and |then |so )*(?:when|once|as soon as) we (?:get (?:there|in|down|inside)
  |are (?:in|there|inside
    |down)|land|arrive|start|go in),? `;
const COUNTED = /\b(?:\d+|one|two|three|four|five|six|half|none|rest|each|spare)\b/;
/** Somebody of the plan is not there after all. */
const AWAY = pattern`\b(?:is|has|had|went|fell|left)\b.*\b(?:asleep|away|off(?:line)?|busy|gone|to (?:go|leave
  |bed)|left|sick)\b
    |\b(?:can not|will not|is not|could not)\b.*\b(?:make it|come|coming|join)\b|\b(?:is|drops?|dropped) out\b`;
/** Called off in the middle of it. */
const LEAVING = pattern`^(?:(?:leave|drop|forget) it,? )?(?:we (?:are (?:going|leaving|out)|bail|out|leave
  |go home|go)|i am out
    |(?:go|run)(?: go| run)*|(?:get out ?)+(?: now)?|(?:let us )?(?:bail|leave|abort|get out of here)(?: (?:bail
    |abort))*|out out(?: out)?|everybody out|run for it|turn around(?: turn around)?|pull out
    |leave him(?: and go)?|back to the (?:ring|pad|ship)(?: now)?|fall back to the (?:ring|pad
    |ship)(?: (?:everyone|everybody))?|drop everything(?: and .+)?|(?:everybody |everyone )?out of the \w+
    |we are leaving|call the ride)$|^leave it$`;
/** What they are afraid of, or only tell of, is not what is to be done. */
const FEARED = pattern`\b(?:my (?:worry|fear|only worry|concern)|(?:am|are|bit|little) (?:worried|afraid
    |scared)|i worry)\b
    |^(?:so |and |but )*who (?:do|does|did|is|are|was|were|has|have|would)\b
    |\b(?:says?|said|thinks?|told me|swears?) (?:that )?i\b
    |^i (?:am|will be) (?:telling|going to tell)\b|^i will tell\b`;
/** Asked to say it all again, which gives nobody a job. */
const TOLD_BACK = /\b(?:say|read|repeat|tell|go over)\b.*\b(?:back|plan|again|one more time|once more)\b/;
const KEEP = pattern`\b(?:rest|everything else|all else|other parts|the others?|(?:the )?other stuff) (?:of (?:it
    |the plan) )?(?:stays?|is|was|remains?|as|stands?|like|how|i like|we keep)\b|\bsame (?:as before|plan|roles
    |order)\b|\b(?:leave|keep|touch|stick with|as for) (?:the rest|everything else|what we had)\b
    |^(?:the )?remainder\b|\bno(?:thing)? (?:other|else) (?:changes?|moves?)\b|\bnothing changes\b
    |\bonly change\b|\bcarry on as\b`;
const WITHOUT = pattern`^(?:(?:let us|we|we can|we will) )?(?:skip|forget(?: about)?|no|without|drop|leave out
    |cut) (.+?)(?: (?:then|now|actually|after all|this time|today|tonight|anymore))?$`;

/** "… if that suits you" is good manners and no condition. */
const POLITE = pattern`,? if (?:nobody minds|(?:that|this|it) (?:suits|works for|is (?:ok|fine|alright) (?:with|for))\b
    |you (?:do not )?(?:mind|like|want|please|agree|have no|can bear)\b|possible\b).*$`;
/** A sentence without the piece that says the rest stays: that piece gives nobody a job. */
function withoutRest(text: string): string {
  if (!KEEP.test(text)) return text;
  return text
    .split(/, | but (?=swapped|\w+ \w+ \w+)/)
    .filter((piece) => !KEEP.test(piece) && !/^keep (?:it|that)$/.test(piece))
    .join(', ');
}

function replace(plan: Plan, other: Plan): void {
  for (const key of Object.keys(plan)) delete plan[key as keyof Plan];
  Object.assign(plan, structuredClone(other));
}

/** "No Conquest" settles on the option that skips it, where there is one, and else on the other. */
function without(options: readonly string[], gone: string): readonly string[] {
  const skips = options.filter((one) => /\b(?:skip|no|without|leave out)\b/.test(one) && shared(one, gone));
  return skips.length ? skips : options.filter((one) => !shared(one, gone));
}

/** What one line of either of them does to the plan. */
function take(
  plan: Plan,
  turn: HeardTurn,
  sentences: readonly Sentence[],
  cast: Cast,
  earlier: Plan,
  last: Plan,
): Change[] {
  const changes: Change[] = [];
  const note = (change: Change, done: boolean) => {
    if (done) changes.push(change);
    return done;
  };
  for (const one of sentences) {
    const sentence = {
      ...one,
      text: withoutRest(
        one.text
          .replace(WHENEVER, '')
          .replace(ONCE_THERE, '')
          .replace(POLITE, '')
          .replace(/,? (?:because|since) .*$/, ''),
      ),
      asks: one.asks && !ONCE_THERE.test(one.text),
    };
    if (sentence.text !== one.text && KEEP.test(one.text)) note('keep', true);
    const { text } = sentence;
    if (!text || FEARED.test(text)) continue;
    const said = bare(text);
    if (turn.by === 'me') {
      decide(plan, sentence, cast);
      continue;
    }
    if (SCRAP.test(text)) {
      replace(plan, WHOLE.test(text) ? empty() : last);
      changes.push('scrap');
      continue;
    }
    if (UNDO.test(text) && changes.length && turn.heard.words.length > 3) {
      replace(plan, earlier);
      changes.length = 0;
    }
    if ((SWAP.test(text) || SWAP.test(said)) && !/\bswap .+ for /.test(text)) {
      if (note('swap', swapJobs(plan, said, cast, sentence.by)) && /\bswap \S+ (?:and|with) /.test(text)) continue;
      const others = text.split(/, | and (?=you\b|i\b)/).filter((piece) => !SWAP.test(piece) && PLACES.test(piece));
      if (changes.includes('swap') && !plan.turned) {
        note('order', changeOrder(plan, { ...sentence, text: others.join(', ') }, cast));
        continue;
      }
    }
    const now = cameTrue(plan, sentence);
    if (note('now', Boolean(now))) {
      plan.now = now;
      const then = { ...sentence, by: 'me' as const, text: now!.then.toLowerCase() };
      changeOrder(plan, then, cast);
      changeJobs(plan, then, cast);
      plan.pick = plan.choice?.options.find((one) => shared(one, now!.then)) ?? plan.pick;
      continue;
    }
    if (note('if', ifsIn(plan, sentence, cast))) {
      // "you do the breaker too if it trips" gives the job as well.
      const own = /^((?:i|you) .+?),? if /.exec(said)?.[1];
      if (own) note('jobs', changeJobs(plan, { ...sentence, text: own }, cast));
      continue;
    }
    if (asksIf(sentence, cast) && !/ or /.test(text)) continue;
    if (choiceIn(plan, sentence, cast, turn.heard.clean)) continue;
    if (/ or /.test(text) && (sentence.marked || / or (?:am i|is|are|not|no|what|nah)\b/.test(text))) continue;
    if (note('share', shareOut(plan, sentence, cast))) {
      // "You hold the left and i the right, 2 kits each" gives jobs as well.
      const jobs = text.split(', ').filter((piece) => !COUNTED.test(piece));
      if (jobs.length && text.includes(','))
        note('jobs', changeJobs(plan, { ...sentence, text: jobs.join(', ') }, cast));
      continue;
    }
    note('when', whenIn(plan, sentence));
    if (sentence.asks) continue;
    if (note('rule', ruleIn(plan, sentence, cast)) && piecesIn(text).every((piece) => isRule(piece.text))) continue;
    if (TOLD_BACK.test(said) || (one.marked && /\bstill\b/.test(text))) continue;
    if (said.split(/, /).some((piece) => LEAVING.test(piece)) && !isEmpty(plan) && !changes.includes('when')) {
      plan.steps = [];
      plan.pick = plan.choice?.options.find((one) => /\b(?:out|home|leave|go back)\b/.test(one)) ?? plan.pick;
      changes.push('leave');
      continue;
    }
    const [opening = ''] = text.split(',');
    const away = AWAY.test(said) ? whoStarts(said, sentence.by, cast)?.who : undefined;
    if (away && away !== MINE && away !== PLAYER && (plan.jobs[away] || plan.order.includes(away))) {
      delete plan.jobs[away];
      plan.order = plan.order.filter((who) => who !== away);
      changes.push('away');
      continue;
    }
    const gone = (pattern`^(?:(?:and|but|so|ok|right|then) )?no (?!.*\b(?:first|last|wait|no|one|way|idea
        |problem)\b)(?:more )?(\S+(?: (?!then\b)\S+)?)(?: then| today| tonight| this time)?$`.exec(opening) ??
      WITHOUT.exec(said.split(',')[0]!))?.[1];
    const plainNo = opening.split(' ').length < 3 && !text.includes(',');
    const other =
      !plainNo && gone && plan.choice?.options.length === 2 && plan.choice.options.some((one) => shared(one, gone))
        ? without(plan.choice.options, gone)
        : [];
    if (other.length === 1) {
      plan.pick = other[0];
      changes.push('pick');
      if (!said.includes(',')) continue;
    } else if (gone && leaveOut(plan, gone)) {
      changes.push(plan.steps.length ? 'steps' : 'jobs');
      if (!said.includes(',')) continue;
    }
    const steps = (plan.turned || !changes.includes('swap')) && note('steps', changeSteps(plan, sentence, cast));
    if (steps) {
      const first = plan.choice?.options.find((one) => shared(one, plan.steps[0]!));
      if (first && /\bfirst\b/.test(text)) plan.pick = first;
    } else if (note('pick', decide(plan, sentence, cast)) && !/,| then /.test(said)) continue;
    const order = note('order', changeOrder(plan, sentence, cast));
    if (!steps || order) note('jobs', changeJobs(plan, sentence, cast));
  }
  return changes;
}

/** Takes a thing out of the plan wherever it stands. */
function leaveOut(plan: Plan, gone: string): boolean {
  if (!core(gone).length) return false;
  const stays = (one: string) => !shared(one, gone);
  const steps = plan.steps.filter(stays);
  let done = steps.length < plan.steps.length;
  plan.steps = steps;
  for (const [who, jobs] of Object.entries(plan.jobs)) {
    const left = jobs.flatMap((job) => {
      const items = job.split(/, | and /);
      if (items.length < 2) return stays(job) ? [job] : [];
      const verb = items[0]!.split(' ')[0]!;
      const kept = items
        .filter(stays)
        .map((item, index) => (index || item.startsWith(`${verb} `) ? item : `${verb} ${item}`));
      return kept.length ? [kept.join(' and ')] : [];
    });
    done ||= left.join() !== jobs.join();
    plan.jobs[who] = left;
  }
  return done;
}

/** The whole talk, line by line, down to the line being answered. */
export function planned(moment: Moment): Planned {
  const { ask, heard, past } = moment;
  const cast: Cast = { names: new Map(), sex: new Map() };
  const own = [ask.self.name.toLowerCase(), ask.listener.name.toLowerCase()];
  let plan = empty();
  let before = plan;
  let last = plan;
  let changes: Change[] = [];
  let sentences: Sentence[] = [];
  let [game, begun] = [false, false];
  const now: HeardTurn = { by: 'you', text: ask.line, at: ask.scene.now, heard, reads: moment.reads };
  for (const turn of [...past, now]) {
    if (turn.by === 'other') continue;
    meet(cast, turn, own);
    before = plan;
    plan = structuredClone(plan);
    plan.turned = false;
    sentences = sentencesOf(turn);
    changes = take(plan, turn, sentences, cast, before, last);
    game = turn.by === 'you' ? ofTheGame(turn) || (game && !changes.length) : game;
    if (turn.by === 'you' && !begun && !isPlan(plan, changes, sentences, game)) {
      plan = before;
      changes = [];
    }
    begun ||= isUnderway(plan);
    if (changes.length) last = before;
    const kind = changes.findLast((one) => one !== 'keep');
    if (kind && kind !== 'swap') plan.latest = kind;
  }
  return { plan, before, changes: [...new Set(changes)], cast, sentences };
}
