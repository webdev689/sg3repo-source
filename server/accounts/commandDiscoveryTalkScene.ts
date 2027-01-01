// Imagined conditions are kept separate from observations. A missing detail remains
// unknown. Nothing said on the radio can establish a field trial or rewrite the rule.
import { decodePlan, describeSteps, matchesPlan } from '../../shared/commandPlan.ts';
import type { Discovery } from './commandDiscovery.ts';
import type { Thread } from './commandDialogue.ts';
import { readDrill } from './commandGrammar.ts';

const clues = [
  [
    1,
    /\b(?:taking fire|pinned(?: down)?|under (?:heavy )?fire|suppressed|being shot at|in a crossfire)\b/,
    /\b(?:no longer (?:pinned|under fire)|(?:not|aren't|weren't|isn't) (?:pinned|under fire|taking fire|suppressed)|nobody's shooting|no incoming fire|no fire|the firing (?:stops|stopped)|all clear)\b/g,
    'we’re under fire',
    'we’re clear of fire',
  ],
  [
    2,
    /\b(?:separated|scattered|split up|spread (?:out|thin)|alone|cut off|isolated|far apart|fall(?:s|ing)? behind)\b/,
    /\b(?:(?:not|aren't|weren't|isn't) (?:separated|scattered|split up|cut off|alone|isolated)|together|within reach|side by side|close ranks|regrouped)\b/g,
    'we’re separated',
    'we’re together',
  ],
  [
    4,
    /\b(?:someone(?:'s| is| goes| went)? down|casualt(?:y|ies)|fallen (?:soldier|squadmate)|a wounded (?:soldier|squadmate)|(?:teammate|squadmate|medic|trooper) (?:is |goes )?down)\b/,
    /\b(?:no casualt(?:y|ies)|(?:no one|nobody)(?:'s| is| goes| went)? down|(?:everybody|everyone)(?:'s| is| stays)? up)\b/g,
    'someone’s down nearby',
    'no one’s down nearby',
  ],
  [
    8,
    /\b(?:extracting|extraction|evac(?:uating|uation)?|exfil|shuttle (?:comes|arrives)|boarding)\b/,
    /\b(?:(?:before|no|outside) (?:evac|extraction)|(?:not|aren't|weren't) (?:extracting|evacuating|at extraction)|still on (?:the )?objective)\b/g,
    'we’re extracting',
    'we’re outside extraction',
  ],
  [
    16,
    /\b(?:enemy in sight|enem(?:y|ies) (?:is |are )?visible|(?:spot|spotted|see|saw) (?:an? |the |one )?(?:enemy|enemies|target|hostile)|(?:target|hostiles?) in sight|visual contact)\b/,
    /\b(?:no (?:visual contact|target|enemy|enemies|hostiles?)|(?:don't|can't|cannot) see (?:an? |the )?(?:enemy|enemies|target|hostiles?)|(?:lost|lose) sight|out of sight|no one in sight)\b/g,
    'I see a target',
    'I see no target',
  ],
  [
    32,
    /\b(?:you(?:'re| are| were)?|we(?:'re| are| were)|your soldier(?:'s| is)?) (?:get |got |badly )?(?:wounded|injured|hurt|hit)|^(?:wounded|injured|hurt)\b/,
    /\b(?:(?:not|aren't|weren't|isn't) (?:wounded|injured|hurt|hit)|healthy|unhurt|uninjured|full health)\b/g,
    'I’m badly hurt',
    'I’m still fit',
  ],
] as const;

export type Scene = { mask: number; value: number };
export function imaginedScene(line: string, prior?: Scene) {
  let mask = 0;
  let value = 0;
  for (const [flag, yes, negative] of clues) {
    const rest = line.replace(negative, ' ');
    const positive = yes.test(rest);
    if (positive && rest !== line) return { conflict: flag };
    if (positive || rest !== line) mask |= flag;
    if (positive) value |= flag;
  }
  if (mask && prior && /^(?:and|but|no|sorry|actually|correction|i meant?|i mean|also|plus|instead)\b/.test(line)) {
    value |= prior.value & ~mask;
    mask |= prior.mask;
  }
  return { mask, value };
}

const fact = (bits: number, flag: number) => {
  const clue = clues.find(([key]) => key === flag)!;
  return bits & flag ? clue[3] : clue[4];
};
const first = (bits: number) => bits & -bits;
const without = (rule: Scene, given: Scene) => (rule.value ^ given.value) & rule.mask & given.mask;

export function conditions(plan: number) {
  const rule = decodePlan(plan);
  const words = clues.filter(([flag]) => flag & rule.mask).map(([flag]) => fact(rule.value, flag));
  const last = words.pop()!;
  return words.length ? words.join(', ') + ' and ' + last : last;
}
export function checkScene(idea: Discovery, assigned: number[], scene: Scene, explain: boolean, drill: boolean) {
  const rule = decodePlan(idea.plan);
  const firstPossible = assigned.find((plan) => !without(decodePlan(plan), scene));
  const known =
    firstPossible !== undefined &&
    (decodePlan(firstPossible).mask & ~scene.mask) === 0 &&
    matchesPlan(firstPossible, scene.value);
  const alternative = known && firstPossible !== idea.plan ? firstPossible : undefined;
  const conflict = without(rule, scene);
  if (conflict) {
    const flag = first(conflict);
    const reason = 'That move only fits when ' + fact(rule.value, flag) + '.';
    if (explain) return reason + ' In your example ' + fact(scene.value, flag) + '. I’d sit that one out.';
    return (
      reason +
      (alternative ? ' Another move fits. I could ' + describeSteps(alternative) + '.' : ' I’d skip that move.')
    );
  }
  const missing = rule.mask & ~scene.mask;
  const steps = describeSteps(idea.plan);
  if (missing) {
    const detail = fact(rule.value, first(missing));
    return explain
      ? 'I still need to know if ' + detail + '. That can change the call.'
      : 'Maybe. Does the rest still hold? I need to know if ' + detail + '.';
  }
  if (!idea.active) return 'Those conditions fit, but I’d keep that one in practice for now.';
  if (drill) return 'That fits. Our standing drill takes priority on the next launch.';
  if (alternative)
    return 'That fits. I’d start with an earlier choice that also fits. I’d ' + describeSteps(alternative) + '.';
  if (!assigned.includes(idea.plan)) return 'It fits. I’m keeping it in reserve on the next launch.';
  if (!known) {
    const needed = decodePlan(firstPossible!);
    return (
      'That fits. Before I commit I’d check if ' +
      fact(needed.value, first(needed.mask & ~scene.mask)) +
      '. That could trigger a different move first.'
    );
  }
  return explain
    ? 'That’s the situation I’m looking for. I could ' + steps + '. Orders and urgent rescues still come first.'
    : 'That fits. I could ' + steps + ' if I’m free to move.';
}

const costs = [
  'I’d want a clear lane.',
  'If I stay put, the others could outrun me.',
  'I might need to reload when someone crosses.',
  'Closing the gap could cost us ground.',
  'If I go wide, I could lose touch with the crew.',
  'If I press ahead, the others might get cut off.',
] as const;

export function riskOf(idea: Discovery) {
  const { first, second } = decodePlan(idea.plan);
  const next = first !== second ? ' ' + costs[second]! : '';
  return costs[first]! + next;
}

export function suggestedStep(line: string) {
  const { draft } = readDrill(line.replace(/why not /, 'why ').split(/\bthen\b/)[0]!, {});
  switch (draft.act) {
    case 'cover':
      return 2;
    case 'regroup':
      return 3;
    case 'flank':
      return 4;
    case 'hold':
      return 1;
    case 'push':
      return 5;
    case 'rescue':
    case undefined:
      return undefined;
    default:
      return undefined;
  }
}

export function respondToAdvice(idea: Discovery | undefined, others: Discovery[], choice: number) {
  const warning = costs[choice]!;
  if (!idea) return 'Worth a trial. ' + warning + ' I need to see how it plays out.';
  const scene = decodePlan(idea.plan);
  if (choice === scene.first) return 'We agree on the first move. ' + warning;
  const other = others.find(({ plan }) => {
    const option = decodePlan(plan);
    return choice === option.first && option.mask === scene.mask && option.value === scene.value;
  });
  if (!other?.trials) return 'I don’t have a fair comparison yet. ' + warning + ' I’d try it in practice first.';
  const takeaway =
    other.active && (!idea.active || other.score > idea.score) ? 'I’d consider the switch.' : 'I’m not sold on it yet.';
  return (
    'I’ve got ' +
    other.wins +
    ' positive results out of ' +
    other.trials +
    ' for that opening. ' +
    takeaway +
    ' ' +
    warning
  );
}

export function lastSituation(context: number) {
  const highlights = [4, 8, 1, 2, 32, 16].filter((flag) => context & flag).slice(0, 2);
  return highlights.length
    ? highlights.map((flag) => fact(context, flag)).join(' and ')
    : 'we’re together and clear of fire';
}

export const sameQuestion = (previous?: Thread) => (previous?.topic === 'discovery' ? previous.finding : undefined);
