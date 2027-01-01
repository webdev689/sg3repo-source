// Both pilots and human players can argue the same questions. The answer comes from the
// speaker's current experience, not a stored script, a player quote or an order to the room.
import type { Connection, Pilot } from '../../shared/commanders.ts';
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

// Ask about a hypothetical return without claiming to know today's clock, packs or casualties.
// New facts amend that example only. Reevaluate it using this pilot's judgement every turn.
export interface Exit {
  time?: 'short' | 'long';
  space?: 'full' | 'free';
  team?: 'hurt' | 'safe';
  distance?: 'close' | 'far';
}

const salvage =
  /\b(?:loot(?:ing)?|salvage|(?:one|another|the|that|more|extra|last|rare|a) (?:crate|locker|gun|alloy|weapon|case|cache|pickup)|supplies|gear|valuables|shards)\b/;
const leave =
  /\b(?:extract(?:ing|ion)?|evac(?:uate|uation)?|timer|clock|way out|leave (?:it|that|the loot|loot|the gear|that crate|behind|them|now)|leave or|or leave|risk it|worth (?:the )?risk|head back|turn back|miss (?:the )?(?:flight|shuttle|transmat))\b/;

export function asksToStay(line: string) {
  return (
    salvage.test(line) &&
    leave.test(line) &&
    /\?|\b(?:would|worth|risk|what if|can|should|could|stay|stop|wait|leave|delay|grab|go back|let's)\b/.test(line)
  );
}

function revise(line: string, prior: Exit) {
  const exit = { ...prior };
  if (
    /\b(?:plenty of time|time to spare|lots of time|timer hasn't started|no rush|clock (?:is|looks) good|enough time|time left to spare)\b/.test(
      line,
    )
  )
    exit.time = 'long';
  else if (
    /\b(?:no time|out of time|seconds left|time's (?:up|short|running out)|short on time|clock(?:'s| is) (?:tight|low|running out)|about to leave|running late|almost gone|last second|running out of time)\b/.test(
      line,
    )
  )
    exit.time = 'short';
  if (
    /\b(?:nobody(?:'s| is)? (?:down|hurt)|no (?:casualties|wounded)|(?:all|everyone|crew|squad)(?:'s| is| are)? (?:fine|okay|safe|clear|up|back|aboard|here)|already got (?:them|everyone) out)\b/.test(
      line,
    )
  )
    exit.team = 'safe';
  else if (
    /\b(?:wounded|injured|bleeding|casualty|downed|left behind|(?:someone|somebody|one of us|anyone|teammate|medic)(?:'s| is| goes| gets)? (?:down|hurt|missing|outside|behind))\b/.test(
      line,
    )
  )
    exit.team = 'hurt';
  if (
    /\b(?:room (?:in|for|left)|space (?:left|in)|empty pack|pack(?:'s| is)? empty|can (?:fit|carry)|free (?:slot|space)|not full)\b/.test(
      line,
    )
  )
    exit.space = 'free';
  else if (/\b(?:full|can't (?:fit|carry)|no room|no space|out of space|overloaded)\b/.test(line)) exit.space = 'full';
  if (
    /\b(?:close by|close enough|beside us|next to (?:us|you|me|the pad)|right (?:here|there|beside|by|at)|on (?:the|our) way|within reach|no detour|nearby|at (?:the )?pad)\b/.test(
      line,
    )
  )
    exit.distance = 'close';
  else if (/\b(?:long walk|detour|out of (?:our|the) way|across (?:the )?(?:map|field)|far|backtrack)\b/.test(line))
    exit.distance = 'far';
  return exit;
}

export function weighReturn(
  person: Pilot,
  line: string,
  previous: Thread | undefined,
  bond: Connection | undefined,
  depth: number,
) {
  const first = asksToStay(line);
  const last = previous?.topic === 'salvage' ? previous.exit : undefined;
  if (!first && !last) return;
  const follow = last && !/\b(?:new question|different (?:case|scenario)|start over)\b/.test(line);
  const exit = revise(line, follow ? last : {});
  const reason =
    /^(?:and |but )?(?:why\b|how come|your reason|what makes you|how so|go on|anything else|explain|tell me more)/.test(
      line,
    );
  const insisting = /\b(?:worth a lot|rare|valuable|another crate|one more|even then|still worth|loot instead)\b/.test(
    line,
  );
  const same =
    exit.time === last?.time &&
    exit.team === last?.team &&
    exit.distance === last?.distance &&
    exit.space === last?.space;
  if (!first && (!follow || (!reason && !insisting && same))) return;
  const mind = person.mind;
  const immediate = exit.time === 'short' || exit.team === 'hurt' || exit.space === 'full';
  const clear = exit.time === 'long' && exit.team === 'safe' && exit.distance === 'close' && exit.space === 'free';
  const missed = bond?.episodes.find((event) => /missed extraction|nobody made it out/i.test(event));
  const caution = (mind?.field?.caution ?? 50) + (missed ? 15 : 0);
  const opportunity = (mind?.nerve ?? 50) + (mind?.goal === 'Upgrade kit' ? 14 : 0);
  const detour =
    (exit.distance === 'far' ? 35 : exit.distance === 'close' ? -14 : 5) + (exit.time === 'long' ? -12 : 0);
  const collect = !immediate && (clear || opportunity > caution + detour);
  const thread = { topic: 'salvage', exit, depth, question: reason ? 'evidence' : collect ? 'take' : 'leave' };
  const say = (text: string) => ({ text, thread });
  if (reason) {
    if (exit.team === 'hurt')
      return say(
        person.role === 'Medic'
          ? 'I need time to reach the wounded.'
          : 'A full pack won’t carry a wounded soldier home.',
      );
    if (exit.time === 'short') return say('Finds only come home with us if we make extraction.');
    if (exit.space === 'full') return say('We’d have to give something up to make room.');
    if (missed && !collect && previous?.question !== 'evidence') return say(missed);
    if (clear) return say('Everyone’s clear, we’ve got room and it’s on the way.');
    if (exit.distance === 'far' && !collect) return say('The walk back would eat into our margin.');
    if (mind?.goal === 'Upgrade kit' && collect) return say('We could use it for the refit.');
    return say(
      collect ? 'We might save ourselves a second trip.' : 'I’d rather have time in hand if someone falls behind.',
    );
  }
  if (exit.team === 'hurt')
    return say(person.trait === 'Quiet' ? 'Crew first. Leave it.' : 'Forget the loot. Let’s get the wounded out.');
  if (exit.time === 'short') return say('Leave it. We’re too close to the cutoff.');
  if (exit.space === 'full') return say('If your pack’s full, I’d head for the pad.');
  if (clear)
    return say(person.trait === 'Quiet' ? 'Take it. Keep moving.' : 'In that case I’d grab it on the way out.');
  if (!collect)
    return say(exit.distance === 'far' ? 'I wouldn’t go that far back.' : 'I’d leave it. How much time do we have?');
  if (exit.time !== 'long') return say('I’d check the clock before stopping. How long have we got?');
  if (exit.distance !== 'close') return say('Maybe. How far off our route is it?');
  if (exit.team !== 'safe') return say('I’d stop if everyone’s clear. Is anyone still outside?');
  return say('Only if it fits. How much room is left?');
}
