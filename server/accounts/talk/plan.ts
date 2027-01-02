// The part of a commander that decides things together with the player. It keeps what the two agreed (`planState.ts`),
// answers what is asked about it, and says yes, or has a doubt, with its own part named rightly.
import { fromPlan, type Reply, reply } from './planAsk.ts';
import { opinion, optionText, viewFor } from './planOpinion.ts';
import {
  capital,
  ifText,
  orderText,
  partOf,
  placeOf,
  ruleText,
  sentence as said,
  shareText,
  stepsText,
  the,
  together,
} from './planSay.ts';
import { weigh } from './planGate.ts';
import { leftOver } from './planShare.ts';
import { type Change, isEmpty, type Plan, type Planned, planned } from './planState.ts';
import { whenText } from './planTime.ts';
import { isBold, isCareful } from './planViews.ts';
import { MINE, PLAYER } from './planWords.ts';
import type { Moment, Offer, Part, Self, Tone } from './types.ts';

const YES: readonly (readonly [string, Tone])[] = [
  ['Good.', 'blunt'],
  ['Fine by me.', 'dry'],
  ['Works for me.', 'warm'],
  ['Agreed.', 'formal'],
  ['Right.', 'dry'],
];
const LOUD = /\b(?:loud|kick|rush|charge|blow|burst|run in)\b/;

/** What a cautious commander adds to a yes, and what a bold one does. */
function aside(plan: Plan, self: Self): string | undefined {
  const theirs = (plan.jobs[PLAYER] ?? []).join(' ');
  const mine = (plan.jobs[MINE] ?? []).join(' ');
  if (isCareful(self))
    return LOUD.test(theirs)
      ? 'They hear that from fifty meters, so be quick.'
      : LOUD.test(mine)
        ? 'I would sooner be quiet, but all right.'
        : 'Know your way back before we start.';
  if (isBold(self))
    return LOUD.test(theirs)
      ? 'I would sooner be the loud one.'
      : LOUD.test(mine)
        ? 'I was hoping you would say that.'
        : undefined;
  return undefined;
}

const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

function jobsSaid({ plan, before }: Planned, swapped: boolean, self: Self): (string | undefined)[] {
  const [mine, yours] = [partOf(plan, MINE) ?? placeOf(plan, MINE), partOf(plan, PLAYER)];
  const wheel = plan.jobs[MINE]?.some((job) => /^drive\b/.test(job)) && !same(plan.jobs[MINE], before.jobs[MINE]);
  if (wheel) return ["You on the gun suits me. The wheel does not. They never let me drive another commander's ride."];
  const others = Object.keys(plan.jobs).filter(
    (who) => who !== MINE && who !== PLAYER && !same(plan.jobs[who], before.jobs[who]),
  );
  const other = others.map((who) => partOf(plan, who)).find(Boolean);
  const changed = !same(plan.jobs[MINE], before.jobs[MINE]);
  if (!mine) return [together(other ?? yours, yours && !other ? 'I stay close' : undefined)];
  if (!changed && !swapped) return [together(other ?? yours, mine)];
  const extra = aside(plan, self);
  return [
    `${swapped ? 'Swapped.' : ''} ${together(mine)}`.trim(),
    together(mine, yours ?? other),
    extra && together(mine, extra.replace(/\.$/, '')),
  ];
}

function orderSaid(planned: Planned): (string | undefined)[] {
  const { plan } = planned;
  const mine = placeOf(plan, MINE);
  const all = orderText(plan);
  const job = partOf(plan, MINE);
  if (!mine) return [all && said(all)];
  return [
    said(mine),
    all && together(mine, plan.order.length > 2 ? all : job && !/\b(?:first|front|last)\b/.test(job) ? job : undefined),
  ];
}

function shareSaid({ plan, before }: Planned): (string | undefined)[] {
  const { share } = plan;
  if (!share) return [];
  const left = leftOver(share);
  const spent = share.parts.reduce((all, { count }) => all + count, 0);
  if (!share.parts.length) return [share.total === undefined ? undefined : `So we have ${share.total}.`];
  if (left !== undefined && left < 0) return [`That is ${spent}, and we only have ${share.total}.`];
  const rest = share.parts.find((part) => part.rest);
  const text = shareText(plan)!;
  if (rest) return [`That leaves ${rest.count} for ${the(rest.to)}.`, said(text)];
  if (left) return [`That leaves ${left}.`, said(text)];
  return before.share?.parts.length
    ? [said(text)]
    : [said(text), share.total ? `${text}. That is all ${share.total}.` : undefined];
}

/** What is said to a change, without the yes before it. */
function echoOf(change: Change, all: Planned, moment: Moment): (string | undefined)[] {
  const { plan, before } = all;
  const { self } = moment.ask;
  switch (change) {
    case 'swap':
      return plan.turned || !(partOf(plan, MINE) || partOf(plan, PLAYER))
        ? [plan.steps.length > 1 && !plan.order.length ? said(stepsText(plan)!) : undefined, ...orderSaid(all)]
        : jobsSaid(all, true, self);
    case 'jobs':
      return jobsSaid(all, false, self);
    case 'order':
      return orderSaid(all);
    case 'steps':
      return [plan.steps.length ? said(stepsText(plan)!) : 'Then that is off.'];
    case 'share':
      return shareSaid(all);
    case 'if':
      return [said(ifText(plan.ifs.at(-1)!))];
    case 'now':
      return [`Then ${plan.now!.then}.`];
    case 'when':
      return [said(`${whenText(plan)!}${all.changes.includes('pick') ? `, ${the(plan.pick!)}` : ''}`)];
    case 'rule':
      return [said(ruleText(plan.rules.at(-1)!))];
    case 'pick': {
      const mine = plan.choice?.mine ?? (plan.choice && !before.pick ? viewFor(before, all, moment)?.pick : undefined);
      const text = optionText(plan.pick!);
      if (/\b(?:night|bed|sleep)\b/.test(plan.pick!)) return ['Good night, then.', 'Good night. The war keeps.'];
      return mine && mine !== plan.pick
        ? [`${text}, then. I would have gone the other way, but this works.`, `${text} it is. You lead.`]
        : [`${text} it is.`, `${text}, then.${plan.choice?.mine ? ' Just what I wanted.' : ''}`];
    }
    case 'scrap':
      return isEmpty(plan)
        ? ['Gone. What do you want instead?', 'Scrapped. Start again from the top.']
        : [together('scrapped', partOf(plan, MINE) ?? stepsText(plan) ?? orderText(plan))];
    case 'away':
      if (placeOf(plan, MINE)) return orderSaid(all);
      return ['Then it is us, and we share what they had.', together('without them, then', partOf(plan, MINE))];
    case 'leave':
      return [
        `Going. ${plan.order[0] === MINE ? 'You first this time, I watch behind us.' : 'I watch behind us.'}`,
        'Out, now. Whatever it is can have the room.',
      ];
    case 'keep':
      return ['The rest stands.', together('the rest stands', partOf(plan, MINE) ?? stepsText(plan))];
  }
}

/** What a line settled, the most telling first. Where somebody else only changes places, it is the line that counts. */
const ORDER: readonly Change[] = [
  'swap',
  'jobs',
  'order',
  'steps',
  'share',
  'now',
  'if',
  'rule',
  'when',
  'pick',
  'scrap',
  'leave',
  'away',
  'keep',
];
/** Changes whose words are the whole answer and need no yes before them. */
const WHOLE = new Set<Change>(['scrap', 'pick', 'now', 'leave', 'away']);

function agree(all: Planned, moment: Moment): Reply | undefined {
  const changes = ORDER.filter((one) => all.changes.includes(one));
  const moves =
    changes.includes('order') && same(all.plan.jobs[MINE], all.before.jobs[MINE]) && !changes.includes('swap');
  const main = moves ? 'order' : changes[0];
  if (!main) return undefined;
  const echoes = echoOf(main, all, moment).filter((one): one is string => Boolean(one));
  // A second thing settled in the same line is said as well, where there is room.
  const next = changes.find(
    (one) => one !== main && /^(?:steps|share|when|if|rule|order)$/.test(one) && !(main === 'jobs' && one === 'order'),
  );
  const more = next && echoOf(next, all, moment).find(Boolean);
  const says = more
    ? echoes.map((one) => `${one} ${more}`).filter((one) => one.length < 180 && (one.match(/[.?]/g) ?? []).length < 4)
    : echoes;
  const sure = sureOf(main, all);
  return reply(MOVE[main], sure, ...(says.length ? says : echoes));
}
const MOVE: Readonly<Record<Change, string>> = {
  swap: 'swap',
  jobs: 'roles',
  order: 'order',
  steps: 'steps',
  share: 'share',
  now: 'pick',
  if: 'if',
  rule: 'rule',
  when: 'when',
  pick: 'pick',
  scrap: 'scrap',
  keep: 'keep',
  leave: 'leave',
  away: 'away',
};

/** An order for when something happens, and no story of it. */
const OPENS = /^(?:and |so |ok )?if (?!i\b).+ (?:you|i) (?!(?:how|what|am|was|have)\b)\w+/;
/** How surely a line was a plan at all. Out of nowhere, "i take the kids and you relax" is none. */
function sureOf(main: Change, { plan, before, sentences }: Planned): number {
  if (!isEmpty(before) || before.choice || before.open) return 0.93;
  if (main === 'jobs')
    return plan.jobs[MINE]?.length && plan.jobs[PLAYER]?.length ? 0.9 : plan.jobs[MINE]?.length ? 0.65 : 0.5;
  if (main === 'pick' || main === 'if' || main === 'when' || main === 'rule')
    return main === 'if' && OPENS.test(sentences[0]?.text ?? '') ? 0.85 : 0.65;
  return 0.9;
}

/** What a player typed may be longer than anybody says in one breath. */
const tooLong = (say: string) =>
  say.length > 200 || say.split(/[.?!]+(?:\s|$)/).some((one) => one.split(/\s+/).length > 14);

export const plan: Part = (moment) => {
  const all = planned(moment);
  const asked = all.sentences
    .map((one) => fromPlan(one, all, moment) ?? opinion(one, all, moment))
    .filter((one): one is Reply => Boolean(one));
  const agreed = agree(all, moment);
  const answer = asked.at(-1);
  // What they asked last and the plan cannot answer is somebody else's to answer.
  const end = all.sentences.at(-1);
  const open =
    end &&
    (end.asks || end.marked) &&
    !fromPlan(end, all, moment) &&
    !opinion(end, all, moment) &&
    all.sentences.length > 1;
  const most = open ? 0.6 : 1;
  const trust = (one: Reply, settles: boolean) => Math.min(most, weigh(one, settles, all, moment));
  const offers: Offer[] = [];
  const add = (one: Reply, yes: boolean, settles = false) => {
    const { move, says } = one;
    const sure = trust(one, settles);
    for (const [index, say] of says.entries()) {
      if (!say || tooLong(say)) continue;
      const [word, tone] = YES[(moment.ask.seed + index) % YES.length]!;
      const full =
        yes && say.length + word.length < 180 && (say.match(/[.?]/g) ?? []).length < 3 ? `${word} ${say}` : say;
      offers.push({ say: capital(full), sure, mark: { move }, ...(yes && { tone }), news: true });
    }
  };
  if (answer) add(answer, false);
  if (agreed && (!answer || answer.sure < agreed.sure - 0.12))
    add(agreed, !all.changes.some((one) => WHOLE.has(one)), true);
  return offers;
};
