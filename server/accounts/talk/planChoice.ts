// What the two choose between: the options a question offers, which of them the commander spoke for, and which the
// player settles on.
import { ifFor } from './planIfs.ts';
import type { Plan } from './planState.ts';
import {
  actOf,
  bare,
  type Cast,
  core,
  MINE,
  PLAYER,
  type Sentence,
  shared,
  turn,
  type Who,
  whoStarts,
} from './planWords.ts';
import { pattern } from './planRe.ts';

const NO_CHOICE = pattern`(?:^|, )(?:are|were|is|was|am) (?:you|he|she|they|that|this|i) (?!\w+ing\b)|^(?:is
  |was) it (?:today
    |tomorrow|tonight|\d|\w+day\b|before|after)|^when (?:is|was|are|were|do|does|did)\b|^ready or\b|^you (?:got
    |have)\b|\bor do i just\b|^you (?:a|an|are|real|actually)\b|\b(?:good|bad|yes|yeah|right|true)(?: idea
    | plan)? or\b|\bor (?:bad|no|not|nah|what|something|whatever|nothing|so|else
    |(?:am|is|are|was|were|did|do|does) (?:i|you|he|she|it|that|they))\b`;
const ASKS_TO = pattern`^.*\b(?:do|should|shall|can|would|could|will|are|is|did|does) (?:we|i|you|it|that
  |somebody|everybody
    |everyone) (?:rather (?:we |i |you )?(?:took |kept to |went )?|like to |want to |go for |say 
    |prefer (?:to )?|pick |take (?=the)|have to |be )*(?:(?:just|actually|really|even|still) )?`;
const BEGINS = pattern`^(?:who|what|which)\b.*?(?:, | (?=the\b|me\b|you\b))|^(?:is it|either|between|choose|pick|we can
    |you can|it is) `;
const ENDS = pattern`(?: (?:tonight|today|now|right now|first|then|(?<!\bthe )next|for (?:those|this|that|me|us
  |you)|instead
    |though|this time|tomorrow|here|ok|it is))+$`;
const CUT = /,? (?:because|since|given|when|while|if|with|who|that is)\b.*$|,.*$/;

const LEVEL = /\b(?:easy|normal|hard|brutal|grim)\b/;
/** An option with what stands round it put aside: "should we run it on hard" is "hard". */
const opt = (text: string) =>
  LEVEL.exec(text)?.[0] ??
  text
    .replace(ENDS, '')
    .replace(/^(?:the|a|an|to|it is|maybe|just|should i|should we|do we|do i|go and|or) (?=\S+)/, '')
    .replace(/^(?:go |going )?(?:straight |right )?(?:through|up|via|by|along|down|over) (?=(?:the|a) )/, '')
    .trim();

/** "me or you": a job for one of them. */
function among(text: string, speaker: Sentence['by'], cast: Cast): { who: Who[]; job: string } | undefined {
  const pair = /^(.*?)[, ]*\b(\S+) or (?:should |do |shall |will )?(\S+)(?: (.+))?$/.exec(text);
  if (!pair) return undefined;
  const lead =
    /^(?:do )?(you|i) (?:want to |want |take |do |get |have )?(.+) or (?:should|shall|do|will|can) (i|you)\b/.exec(
      text,
    );
  const does =
    pattern`^(?:will|would|shall|should|do|can|could) (?:you|i) (?:want to )?(.+?),? or (?:should|shall|do|will|can
      |would) (?:you|i)(?: do it| want to)?$`.exec(text);
  if (does) return { who: [MINE, PLAYER], job: jobText(does[1]!) };
  const should = /^should (?:i|you) (.+?),? or should (?:i|you)$/.exec(text);
  if (should) return { who: [MINE, PLAYER], job: jobText(should[1]!) };
  if (lead) return { who: [MINE, PLAYER], job: jobText(lead[2]!) };
  const who = [pair[2]!, pair[3]!].map((one) => whoStarts(one, speaker, cast)?.who);
  if (!who[0] || !who[1] || who[0] === who[1]) return undefined;
  const verb = pair[4] && /\b(?:do|does|should|will|is|are)\b/.test(pair[1]!) === false ? pair[4] : undefined;
  return { who: who as Who[], job: jobText(pair[1] || verb || '') };
}

/** "who should set off the transmitter" comes down to "set off the transmitter". */
function jobText(text: string): string {
  const bareText = text
    .replace(
      pattern`^(?:who|which of us(?: two)?|is it|should it be|which one of us) ?(?:ought to )?(?:is going to|going to
        |should|will|do you want to|shall|gets to|has to|would|wants to|is|are)? ?`,
      '',
    )
    .replace(/[, ]+$/, '')
    .replace(/ (?:though|then|again)$/, '')
    .replace(/^(?:still |also )?(?:need|needs|have|has|got) to /, '');
  const [first = '', ...rest] = bareText.split(' ');
  return [actOf(first) ?? first, ...rest].join(' ').trim();
}

/** Takes in what a line offers to choose from. */
export function choiceIn(plan: Plan, sentence: Sentence, cast: Cast, turnText: string): boolean {
  const { by, marked, asks } = sentence;
  const text = bare(sentence.text);
  const split = /^one (?:of us )?(.+?)(?: and|,) (?:the )?(?:other(?: one)?|one) (.+)$/.exec(text);
  if (split && !/^(?:for|each|to)\b|\bspare$/.test(split[1]!) && !/^(?:for|spare)\b/.test(split[2]!)) {
    plan.choice = { options: [split[1]!, split[2]!].map((one) => turn(base(one), by, cast)), asked: text, roles: true };
    return true;
  }
  const open = pattern`^(?:who|which(?: one)? of us(?: two)?) (?:ought to |wants to |should|will|is going to|going to
      |do you want to|gets to|has to)?\s*(\S+)`.exec(text);
  const items = text.split(/, (?:and |then )?| and /);
  if (
    items.length > 2 &&
    items.every(
      (one) =>
        one.split(' ').length < 4 && !whoStarts(one, by, cast) && !/\b(?:first|last|then|for|is|\d+)\b/.test(one),
    ) &&
    /\b(?:order|first|which|what)\b/.test(turnText)
  ) {
    plan.choice = { options: items.map((one) => turn(opt(one), by, cast)), asked: text };
    return true;
  }
  if (!/ or /.test(text)) {
    if (
      !open ||
      !asks ||
      (!actOf(open[1]!) && open[1] !== 'be') ||
      /^who (?:does|brings|has) what\b/.test(text) ||
      /\b(?:first|last|behind|ahead)\b/.test(text)
    )
      return false;
    const job = jobText(text);
    const taken = Object.values(plan.jobs).some((jobs) =>
      jobs.some((one) => core(one).some((word) => core(job).includes(word))),
    );
    if (!taken) plan.open = { job, among: [MINE, PLAYER] };
    return true;
  }
  if (NO_CHOICE.test(text)) return false;
  const asked =
    marked ||
    asks ||
    pattern`\b(?:pick|choose|decide|which|rather|should|what do you (?:think|say)|your call|up to you|last (?:seat
      |place|spot))\b`.test(turnText) ||
    text.split(' ').length < 9;
  if (!asked) return false;
  const people = among(text, by, cast);
  if (people) {
    plan.open = { job: turn(people.job, by, cast), among: people.who };
    plan.about = plan.open.job;
    return true;
  }
  const index = text.lastIndexOf(' or ');
  const named = sentence.entities.filter(({ named, kind }) => named && /^(?:person|soldier|commander)$/.test(kind));
  const roles = /\b(?:would you rather|do you want to|would you like to|you want to)\b/.test(text);
  const left = (text.slice(0, index).replace(ASKS_TO, '').replace(/,$/, '').split(', ').at(-1) ?? '').replace(
    BEGINS,
    '',
  );
  const right = text.slice(index + 4).replace(CUT, '');
  const options =
    named.length > 1
      ? named.map(({ text: name }) => name)
      : [...(left.includes(', ') ? left.split(', ') : [left]), right].map((one) =>
          /^(?:the )?mine$/.test(one.trim()) ? 'mine' : turn(base(opt(one)), by, cast),
        );
  if (options.some((one) => !one || one.split(' ').length > 9) || options[0] === options[1]) return false;
  // Asked the same again, the commander's word and what was settled still stand.
  const before = plan.choice;
  const same = before && options.every((one) => before.options.some((other) => shared(one, other) > 0));
  if (same) return true;
  plan.choice = { options, asked: text, ...(roles && { roles }) };
  plan.pick = undefined;
  return true;
}

/** "draws its attention" as somebody would do it: "draw its attention". */
function base(text: string): string {
  const [first = '', ...rest] = text.split(' ');
  return [actOf(first) ?? first, ...rest].join(' ');
}

/** What each option has that the others have not. */
function own(options: readonly string[]): string[][] {
  const all = options.map(core);
  return all.map((words, place) => {
    const only = words.filter((word) => !all.some((other, index) => index !== place && other.includes(word)));
    return only.length ? only : words;
  });
}

/** Which option words speak for: the one they name, or of two the one they name first. */
function pickOf(text: string, options: readonly string[], firstOfTwo: boolean): string | undefined {
  const words = (text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).map((word) => core(word)[0] ?? word);
  const not = (place: number) =>
    words
      .slice(Math.max(0, place - 3), place)
      .some((word) => /^(?:not|no|forget|skip|without|than|over|instead)$/.test(word));
  const spots = own(options).map((only) => {
    const spot = words.findIndex((word, index) => only.includes(word) && !not(index));
    return spot < 0 ? Infinity : spot;
  });
  const best = Math.min(...spots);
  if (best === Infinity) return undefined;
  return firstOfTwo || spots.filter((where) => where < Infinity).length === 1
    ? options[spots.indexOf(best)]
    : undefined;
}

const OTHER = /\bthe other(?: one| way| thing| option)?\b/;
const DECIDES = pattern`\b(?:let us|go with|going with|then|it is|i take|i am taking|i will take|take|taking
  |i want|we do|we go
    |we take|do|fine|pick|prefer|rather|first|sold|i say|we will)\b`;
/** The commander's own word, taken. */
const YOURS = pattern`^(?:go|going|let us go|we go|i go|happy) with (?:that|it|yours?(?: (?:one|pick|idea))?)\b
  |^(?:let us 
    |we )?do (?:that|it|yours)$|^(?:sounds good|deal|as you (?:say|wish)|that one|your way|agreed|you win
    |we do it your way|go with what you said)$|\bwhat you said$|^you win\b`;
const SET_ON = pattern`^(?:let us|we|we will|we should|we are going to|we are|i say we|shall we
  |i want to) (?:just )?(?:do|doing
    |run|running|hit|try|fly|flying|go for|going for|go with|play|take|clear) (.+)$`;

/** What a statement settles. Of the commander's own, what they spoke for. */
export function decide(plan: Plan, { text, by, marked, asks }: Sentence, cast: Cast): boolean {
  const said = bare(text);
  const { choice, open } = plan;
  if (by === 'me') {
    const mine = choice && !choice.mine ? pickOf(said, choice.options, true) : undefined;
    if (mine) {
      choice!.mine = mine;
      if (choice!.roles) {
        plan.jobs[MINE] = [mine];
        plan.jobs[PLAYER] = choice!.options.filter((one) => one !== mine).slice(0, 1);
      }
    }
    const who =
      open && !mine ? (whoStarts(said, by, cast)?.who ?? open.among.find((one) => said.startsWith(one))) : undefined;
    if (open && who && open.among.includes(who)) {
      if (open.job && !(plan.jobs[who] ?? []).some((job) => shared(job, open.job) > 0))
        plan.jobs[who] = [...(plan.jobs[who] ?? []), actOf(open.job.split(' ')[0]!) ? open.job : `take ${open.job}`];
      plan.open = undefined;
    }
    return false;
  }
  if (choice && !asks) {
    const words = said.split(' ').length;
    if (choice.mine && !plan.pick && (YOURS.test(said) || YOURS.test(text))) {
      plan.pick = choice.mine;
      return true;
    }
    const other = OTHER.test(said) ? choice.options.find((one) => one !== (plan.pick ?? choice.mine)) : undefined;
    const pronoun =
      /\b(?:her|him|them)\b/.test(said) && cast.last && choice.options.includes(cast.last) ? cast.last : undefined;
    const nth = /\bthe (first|second|third) (?:one|option|thing|way)\b|\boption (one|two|three|\d)\b/.exec(said);
    const named =
      nth &&
      choice.options[
        ['first', 'second', 'third', 'one', 'two', 'three', '1', '2', '3'].indexOf((nth[1] ?? nth[2])!) % 3
      ];
    const found = named ?? pickOf(said, choice.options, / (?:first|then|before) ?/.test(said)) ?? other ?? pronoun;
    if (found && !(marked && (words > 6 || words < 3)) && words < 16 && (DECIDES.test(text) || words < 5)) {
      if (choice.roles) {
        // Whoever takes the other job leaves the first to the commander.
        plan.jobs[PLAYER] = [found];
        plan.jobs[MINE] = choice.options.filter((one) => one !== found).slice(0, 1);
      }
      plan.pick = found;
      return true;
    }
  }
  const set = SET_ON.exec(said)?.[1]?.replace(ENDS, '');
  if (
    !set ||
    /,| (?:and|then) /.test(set) ||
    set.split(' ').length > 8 ||
    /^(?:it|that|this|what|whatever|the same)\b/.test(set) ||
    / (?:first|last|before|after)\b/.test(said) ||
    ifFor(plan, set)
  )
    return false;
  // The day stands by itself.
  plan.pick = turn(
    set.replace(
      / (?:on |at |this |next )?(?:tomorrow|tonight|\w+day|the weekend|weekend|at \d+.*|\d+ o'clock)(?: .*)?$/,
      '',
    ),
    by,
    cast,
  );
  return true;
}
