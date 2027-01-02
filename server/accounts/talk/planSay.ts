// The plan put into words, always with the two the right way round: "I" is the commander, "you" the player.
import { gameNameAt } from './hearGame.ts';
import { look } from './hearLexicon.ts';
import type { Plan } from './planState.ts';
import { whenText } from './planTime.ts';
import { actOf, MINE, PLAYER, type Who } from './planWords.ts';
import { forWhom, leftOver } from './planShare.ts';
import { pattern } from './planRe.ts';

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const listed = (items: readonly string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
/** A sentence of its own. */
export const sentence = (text: string) => `${capital(text.trim().replace(/[,.]+$/, ''))}.`;
const words = (text: string) => text.split(/\s+/).length;
/** A planet or a region by its own name, as it is written. */
function ownName(what: string): string | undefined {
  const words = what.split(' ').map((word) => ({ word }));
  const [name, size] = gameNameAt(words, 0) ?? [];
  return size === words.length && /^(?:planet|place)$/.test(name!.kind) ? name!.name : undefined;
}

export const the = (what: string): string =>
  ownName(what) ??
  (pattern`^(?:i|we|you|he|she|it|they|nobody|everybody|whoever|whatever|the|a|an|my|your|his|her|their|our|this|that
    |these|those|both|all|no|\d)\b`.test(what) ||
  /^\p{Lu}/u.test(what) ||
  actOf(what.split(' ')[0]!) ||
  // "play as you", "keep my old one": whatever takes a word like these after it is done, and no thing.
  (look(what.split(' ')[0]!)?.can.includes('v') &&
    /^\w+ (?:as|me|you|it|him|her|them|my|your|the|a|an|off|up|out|to|at|with)\b/.test(what)) ||
  pattern`^(?:for|after|before|behind|beside|through|around|round|over|under|up|down|in|on|at|to|by|with|without|near
    |far|further|closer|here|there|next to|loud|quiet|quick|fast|slow|careful|today|tomorrow|tonight|him|her
    |them|somebody|someone|one|two|three|four|five|six|let|left|right|center|hard|normal|easy|brutal|grim
    |straight|out|back|damage|reload|range)\b`.test(what) ||
  /(?:^\w+(?:ing)\b|^\w+[^s]s$|^(?:expedition|operation|defense|conquest)$)/.test(what)
    ? what
    : `the ${what}`);

const THIRD: Readonly<Record<string, string>> = { be: 'is', have: 'has', do: 'does', go: 'goes', carry: 'carries' };
const third = (verb: string) => THIRD[verb] ?? (/(?:s|x|z|ch|sh)$/.test(verb) ? `${verb}es` : `${verb}s`);

/** "cover you" of the commander is "cover you", of Kai "covers you"; "on the breaker" is "am on the breaker". */
function does(who: Who, job: string): string {
  const [first = '', ...rest] = job.split(' ');
  const being = who === MINE ? 'am' : who === PLAYER ? 'are' : 'is';
  if (first === 'be') return [being, ...rest].join(' ');
  if (!actOf(first)) return `${being} ${job}`;
  if (who === MINE || who === PLAYER) return job;
  return [third(first), ...rest]
    .join(' ')
    .replace(/ and (\w+)/, (whole, word: string) => (actOf(word) ? ` and ${third(word)}` : whole));
}
const nameOf = (who: Who) => (who === MINE ? 'I' : who === PLAYER ? 'you' : who);

/** All somebody is to do, in one sentence that is no longer than people say. */
export function partOf(plan: Plan, who: Who): string | undefined {
  const jobs = (plan.jobs[who] ?? []).filter(Boolean);
  if (!jobs.length) return undefined;
  const said = jobs.map((job) => does(who, job));
  for (let many = said.length; many > 0; many--) {
    const text = `${nameOf(who)} ${listed(said.slice(-many))}`;
    if (words(text) <= 13 || many === 1) return words(text) <= 14 ? text : undefined;
  }
  return undefined;
}

const PLACES = ['first', 'second', 'third', 'fourth', 'fifth'];
/** Where somebody stands in the line: "I go second, behind Rosa". */
export function placeOf(plan: Plan, who: Who): string | undefined {
  const index = plan.order.indexOf(who);
  if (index < 0) return undefined;
  const goes = who === MINE || who === PLAYER ? 'go' : 'goes';
  const last = index === plan.order.length - 1 && index > 0;
  const before = plan.order[index - 1];
  const after = plan.order[index + 1];
  const beside = before
    ? `, behind ${before}`
    : after
      ? `, ${after} behind ${who === MINE ? 'me' : who === PLAYER ? 'you' : 'them'}`
      : '';
  return `${nameOf(who)} ${goes} ${last ? 'last' : PLACES[index]}${beside}`;
}
/** "Rosa first, then you, then me, Danny last". */
export function orderText({ order }: Plan): string | undefined {
  if (order.length < 2) return order.length ? `${order[0]} first` : undefined;
  const middle = order.slice(1, -1).map((who) => `then ${who}`);
  return [`${order[0]} first`, ...middle, order.length > 2 ? `${order.at(-1)} last` : `then ${order.at(-1)}`].join(
    ', ',
  );
}
export const stepText = (step: string) => the(step);
/** "the little one first, then the fat one". */
export function stepsText({ steps }: Plan): string | undefined {
  if (!steps.length) return undefined;
  const acts = actOf(steps[0]!.split(' ')[0]!);
  const first = acts ? `first ${steps[0]}` : `${stepText(steps[0]!)} first`;
  return [first, ...steps.slice(1).map((step) => `then ${stepText(step)}`)].join(', ');
}
/** "2 for you, 1 for me and 3 for the core". */
export function shareText({ share }: Plan): string | undefined {
  if (!share?.parts.length) return undefined;
  const left = leftOver(share);
  const parts = share.parts.map(({ to, count }) => `${count} ${forWhom(/^(?:me|you)$/.test(to) ? to : the(to))}`);
  return `${listed(parts)}${left ? `, ${left} over` : ''}`;
}
/** "if we get jumped, I drop it and shoot". */
export function ifText({ when, then }: { readonly when: string; readonly then: string }): string {
  const first = then.split(' ')[0]!;
  const open = when.startsWith('unless ') ? when : `if ${when}`;
  return `${open}, ${actOf(first) && !/^(?:go|hold|cover) for\b/.test(then) ? `I ${then}` : the(then)}`;
}
/** "no kits on the front gate", "I do not shoot until you say so". */
export const ruleText = (rule: string) =>
  `${/^do not\b/.test(rule) ? 'I ' : ''}${rule}${/\b(?:you|I) say$/.test(rule) ? ' so' : ''}`;

/** As many sentences as a chat line holds, the most wanted first. */
export function together(...parts: readonly (string | undefined)[]): string {
  const said: string[] = [];
  for (const part of parts) {
    if (!part || said.length === 3 || words(part) > 14) continue;
    const next = [...said, sentence(part)].join(' ');
    if (next.length <= 190) said.push(sentence(part));
  }
  return said.join(' ');
}

/** The plan, said back whole, or as much of it as one line holds. */
export function recap(plan: Plan, about: 'all' | 'order' | 'jobs' = 'all'): string | undefined {
  const others = Object.keys(plan.jobs).filter((who) => who !== MINE && who !== PLAYER);
  const jobs = [partOf(plan, PLAYER), partOf(plan, MINE), ...others.map((who) => partOf(plan, who))];
  const order = orderText(plan);
  const when = whenText(plan);
  const steps = stepsText(plan);
  // Short jobs fit two to a sentence, which leaves room for the rest.
  const both =
    jobs[0] && jobs[1] && words(`${jobs[0]}, ${jobs[1]}`) <= 14 ? [`${jobs[0]}, ${jobs[1]}`, ...jobs.slice(2)] : jobs;
  const start =
    when && (steps ?? plan.pick)
      ? `${when}, ${steps ?? `we do ${the(plan.pick!)}`}`
      : (when ?? steps ?? (plan.pick && !plan.steps.length ? the(plan.pick) : undefined));
  const rules = [...plan.rules.map(ruleText), ...plan.ifs.slice(-2).map(ifText)];
  const parts =
    about === 'order'
      ? [order]
      : about === 'jobs'
        ? [...both, ...rules]
        : [...both, order, start, shareText(plan), ...rules];
  return together(...parts) || undefined;
}
