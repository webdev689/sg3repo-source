// Both pilots and human players can argue the same questions. The answer comes from the
// speaker's current experience, not a stored script, a player quote or an order to the room.
import type { Pilot } from '../../shared/commanders.ts';
import type { Thread } from './commandDialogue.ts';

const choices = {
  tactics: ['hold', 'push', 'flank', 'support'],
  rescue: ['rescue', 'objective'],
  budget: ['save', 'spend'],
  lead: ['lead', 'follow'],
} as const;
export type Issue = keyof typeof choices;
type View = (typeof choices)[Issue][number];

// The same choice can be defended, challenged or adapted after a counterproposal.
const cases = {
  hold: {
    move: 'Hold the approach',
    idea: 'I’d hold here.',
    reason: 'If we spread out now, nobody can cover the way back.',
    risk: 'We could get pinned down if we wait.',
    shift: 'If you go ahead, leave someone on the way out.',
  },
  push: {
    move: 'Push ahead',
    idea: 'I’d push.',
    reason: 'Every minute we wait gives them time to close in.',
    risk: 'A fast push can leave the slowest behind.',
    shift: 'A short pause for the crew, then I’d move.',
  },
  flank: {
    move: 'Go round the side',
    idea: 'I’d take the flank.',
    reason: 'Give them two directions to watch instead of one.',
    risk: 'The long route puts us out of reach of a medic.',
    shift: 'Take the short way round. Stay in sight.',
  },
  support: {
    move: 'Stay near the crew',
    idea: 'I’d stay close.',
    reason: 'We can pull someone out faster if we stay close.',
    risk: 'One bad hit could catch us all.',
    shift: 'Leave some room between us, but stay in sight.',
  },
  rescue: {
    move: 'Help the wounded first',
    idea: 'I’d go back for them.',
    reason: 'One more pair of hands could get the rest of us home.',
    risk: 'We risk losing two people instead of one.',
    shift: 'Give me cover first. Then I’d go back.',
  },
  objective: {
    move: 'Finish the job first',
    idea: 'I’d finish the job.',
    reason: 'If the fight drags on, the whole crew pays for it.',
    risk: 'Someone might be counting on us to go back.',
    shift: 'One goes back, the rest keep the job moving.',
  },
  save: {
    move: 'Keep a reserve',
    idea: 'I’d keep a reserve.',
    reason: 'A bad run is a terrible time to come up short.',
    risk: 'Waiting too long means another run with worn gear.',
    shift: 'Buy what we need to get home. Save the rest.',
  },
  spend: {
    move: 'Buy better kit',
    idea: 'I’d spend it now.',
    reason: 'Better gear today can save a crew member tomorrow.',
    risk: 'A refit could wipe out what we have left.',
    shift: 'One upgrade at a time, then build a reserve.',
  },
  lead: {
    move: 'Take point',
    idea: 'I’d take point.',
    reason: 'It helps to have one voice calling the way forward.',
    risk: 'The first one through rarely sees the whole fight.',
    shift: 'You pick the route. I’ll look for trouble.',
  },
  follow: {
    move: 'Back up the lead',
    idea: 'I’d follow.',
    reason: 'Someone needs to watch the ground behind us.',
    risk: 'I might spot trouble too late to call it out.',
    shift: 'We can trade places when the route changes.',
  },
};

export function inclination(pilot: Pilot, issue: Issue): View {
  const field = pilot.mind?.field;
  const life = pilot.mind?.campaign;
  switch (issue) {
    case 'rescue':
      if (field && field.rescue !== field.focus) return field.rescue > field.focus ? 'rescue' : 'objective';
      return pilot.role === 'Medic' || (pilot.mind?.loyalty ?? 50) > 55 ? 'rescue' : 'objective';
    case 'budget':
      if (life?.economy) return /buying|upgrading/i.test(life.economy) ? 'spend' : 'save';
      return pilot.mind?.goal === 'Upgrade kit' ? 'spend' : 'save';
    case 'lead':
      return (life?.leadership ?? pilot.mind?.nerve ?? 50) >= 60 ? 'lead' : 'follow';
    case 'tactics':
      switch (field?.style) {
        case 'Guard':
          return 'hold';
        case 'Flank':
          return 'flank';
        case 'Support':
          return 'support';
        case 'Press':
          return 'push';
        case 'Steady':
        case undefined:
          if (pilot.role === 'Medic') return 'support';
          if ((pilot.mind?.nerve ?? 0) >= 65) return 'push';
          return pilot.role === 'Scout' ? 'flank' : 'hold';
      }
  }
}

function alternative(view: View): View {
  const others: Record<View, View> = {
    hold: 'push',
    push: 'hold',
    support: 'flank',
    flank: 'support',
    rescue: 'objective',
    objective: 'rescue',
    save: 'spend',
    spend: 'save',
    lead: 'follow',
    follow: 'lead',
  };
  return others[view];
}

const votes: Record<View, RegExp> = {
  hold: /^(?:hold|wait|stay|defend|guard|hold the line|hold here|stay put|hold the approach)$/,
  push: /^(?:push|attack|advance|move|press|push ahead|push forward|press on|rush them|move up)$/,
  flank: /^(?:flank|go around|take the flank|go round the side|around|flank them|take the side)$/,
  support: /^(?:support|stay close|stay near the crew|stick together|back them up|together)$/,
  rescue:
    /^(?:save them|help|rescue|go back|the wounded|help them|rescue them|help the wounded first|get them out|go back for them)$/,
  objective:
    /^(?:objective|the objective|finish|mission|finish the job(?: first)?|finish the mission|objective first)$/,
  save: /^(?:save|keep it|a reserve|save it|keep a reserve|save up|hold on to it)$/,
  spend: /^(?:spend|buy|gear|kit|spend it|upgrade|buy gear|buy better kit)$/,
  lead: /^(?:lead|take point|take the lead|lead the way|go first)$/,
  follow: /^(?:follow|hang back|take the rear|back up the lead|cover the rear|bring up the rear)$/,
};

const questions = {
  tactics:
    /\b(?:your (?:tactics|fighting style|approach|combat style|strategy in combat)|what (?:tactics|would you do|do you suggest)|how (?:do|would|should) (?:you|we) (?:fight|approach|handle this)|should we (?:push|flank|wait|hold|go around)|hold or push|push or hold|how do you play)\b/,
  rescue:
    /\b(?:rescue or (?:mission|objective)|go back for (?:them|me|the wounded)|who (?:do|would) you save|save (?:me|them) or|the wounded or|would you (?:help|rescue) me|your priority|leave (?:me|them) behind)\b/,
  budget:
    /\b(?:spend or save|save or spend|(?:buy|upgrade) or save|what (?:are you saving|do you spend|would you buy)|your (?:budget|expenses|finances|savings|costs)|how (?:do|would) you spend|what (?:does it|did it) cost|what are you buying|how much does it cost)\b/,
  lead: /\b(?:who (?:takes|should take) (?:the lead|point)|who (?:leads|should lead)|(?:should|do|can|would) you (?:lead|take point)|your leadership|lead or follow|would you follow me)\b/,
} satisfies Record<Issue, RegExp>;

const issues: Issue[] = ['tactics', 'rescue', 'budget', 'lead'];
export function issueOf(line: string) {
  return issues.find((issue) => questions[issue].test(line));
}

export function openQuestion(person: Pilot, issue: Issue) {
  const own = inclination(person, issue);
  const other = cases[alternative(own)].move;
  return cases[own].move + ' or ' + other[0]!.toLowerCase() + other.slice(1) + '?';
}

export function stance(person: Pilot, issue: Issue) {
  return cases[inclination(person, issue)];
}

export function debate(person: Pilot, line: string, previous: Thread | undefined, depth: number) {
  const current = issueOf(line);
  const prior = issues.find((issue) => issue === previous?.topic);
  const issue = current ?? prior;
  if (!issue) return;
  const view = inclination(person, issue);
  const position = cases[view];
  const say = (text: string, question: string) => ({ text, thread: { topic: issue, depth, question } });
  if (current) {
    if (issue === 'budget' && /\bcost/.test(line))
      return say('Depends on the kit. Check the faction counter for today’s price.', 'cost');
    const economy = person.mind?.campaign?.economy;
    if (issue === 'budget' && economy && /saving|buying|budget|spend (?:on|it)/.test(line))
      return say(economy + '. Would you save or spend?', 'choose');
    const open = person.trait === 'Quiet' ? 'You?' : 'What would you do?';
    return say(position.idea + ' ' + open, 'choose');
  }
  const step = previous?.question;
  const word = line
    .replace(/^(?:i(?:'d| would| think we should| prefer)|let's|we should|we could|i say) /, '')
    .replace(/[.! ]+$/, '');
  const reason = () => (issue === 'tactics' && person.mind?.field?.reason ? person.mind.field.reason : position.reason);
  if (/^(?:why|why not|how come|your reason|explain|how so)[.? !]*$/.test(line))
    return say(step === 'risk' ? position.reason : reason(), 'because');
  if (
    /^(?:and then|what else|tell me more|what if it goes wrong|any risks|what's the catch|what could go wrong|what about the risks)[.? !]*$/.test(
      line,
    )
  )
    return say(step === 'risk' ? position.shift : position.risk, step === 'risk' ? 'resolve' : 'risk');
  if (/^(?:what about you|and you|which would you pick|you pick|your call|not sure|i don't know)[.? !]*$/.test(line))
    return say(position.idea + ' What’s your call?', 'choose');
  const answer = choices[issue].find((choice) => votes[choice].test(word));
  const same = answer === view || /^(?:yes|agreed|i agree|good idea|same|me too|sounds good|you win)$/.test(word);
  const oppose = !!answer || /^(?:no|nope|i disagree|disagree|not me|too risky|i don't agree)$/.test(word);
  if (same) return say(step === 'risk' || step === 'counter' ? position.shift : position.reason, 'agreed');
  if (oppose) {
    const compromise = (person.mind?.warmth ?? 50) > 60 || step === 'counter' || step === 'risk';
    if (compromise) return say(position.shift, 'resolve');
    return say(answer ? cases[answer].risk : 'Fair. Where do you think that leaves us exposed?', 'counter');
  }
  return undefined;
}
