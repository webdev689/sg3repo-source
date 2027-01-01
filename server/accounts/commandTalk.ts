// Conversation choices describe intentions. They cannot place orders, change seats or settle a mission.
import { FACTION_NAMES } from '../../shared/armory.ts';
import { describePlan, type Connection, type Pilot, type Plan } from '../../shared/commanders.ts';
import { roll } from './commandPopulation.ts';
import { serviceLine } from './commandBanter.ts';

export function chooseLine(person: Pilot, now: number, turn: number) {
  const seed = roll(person.seed + Math.floor(now / 120000));
  return (...options: string[]) => options[(seed + turn) % options.length]!;
}

type PickLine = ReturnType<typeof chooseLine>;

const conditions = {
  medic: {
    ask: ['Can you bring a medic?', 'Any chance you can bring a medic?'],
    why: ['I’d rather carry a patch than a body.', 'Losing even one of us makes the walk back harder.'],
    agree: ['You bring the medic.', 'I’ll count on you for the medic.'],
  },
  cover: {
    ask: ['Can you cover me on the reload?', 'Watch my back when I go dry?'],
    why: ['I can hold a lane until the magazine runs dry.', 'I don’t want to get caught reloading.'],
    agree: ['You cover my reload.', 'I’ll count on your cover.'],
  },
  group: {
    ask: ['Can we stick together this time?', 'We go in together. Sound good?'],
    why: ['Hard to reach you if we split up.', 'I don’t want anyone left behind.'],
    agree: ['We stick together.', 'Nobody goes alone.'],
  },
  route: {
    ask: ['Mark the way back before we push?', 'Can we pick a way out first?'],
    why: ['I’d hate to pick a route with someone on my shoulders.', 'I want a way out before things get loud.'],
    agree: ['We pick a way out first.', 'We mark the way back.'],
  },
  supplies: {
    ask: ['Can we bring extra supplies?', 'Can you spare room for supplies?'],
    why: ['I want enough ammo to get us back.', 'I hate running dry halfway back.'],
    agree: ['We bring extra supplies.', 'Save room for supplies.'],
  },
};

export function proposed(person: Pilot, difficulty: Plan['difficulty'], bond?: Connection): Plan {
  const { mind, role, trait } = person;
  const wary = bond && (bond.trust < 40 || bond.resentment >= 15);
  let condition: Plan['condition'] = (
    { Gunner: 'cover', Scout: 'route', Engineer: 'supplies', Medic: 'group' } as const
  )[role];
  if (wary || mind?.mood === 'Shaken' || (mind?.loyalty ?? 0) >= 80) condition = 'group';
  else if (role !== 'Medic' && (difficulty === 'Grim' || difficulty === 'Brutal' || trait === 'Careful'))
    condition = 'medic';
  return { difficulty, condition, state: 'asked' };
}

export function offer(person: Pilot, plan: Plan, pick: PickLine) {
  const { difficulty, condition } = plan;
  const opener = difficulty ? difficulty + '?' : person.trait === 'Quiet' ? 'One thing.' : 'I’ve got one request.';
  return opener + ' ' + pick(...conditions[condition].ask);
}

export function settle(plan: Plan, pick: PickLine) {
  const opener = plan.difficulty
    ? pick('Deal. ' + plan.difficulty + '.', plan.difficulty + ' it is.')
    : pick('Deal.', 'Good.', 'I’m in.');
  return opener + ' ' + pick(...conditions[plan.condition].agree);
}

export function reasonFor(plan: Plan, pick: PickLine) {
  return pick(...conditions[plan.condition].why);
}

export function recap(plan: Plan) {
  if (plan.state === 'declined') return 'We called it off. Want a different run?';
  return (
    (plan.state === 'agreed' ? 'We agreed. ' : 'I was thinking of this. ') +
    describePlan(plan) +
    (plan.state === 'agreed' ? '.' : '?')
  );
}

export function confidence(bond: Connection, pick: PickLine) {
  if (bond.resentment >= 30 || bond.trust < 40)
    return pick(
      'I’m still wary. Let’s get everyone home next time.',
      'Give me a little time. I’m keeping my distance.',
    );
  if (bond.resentment >= 15)
    return pick('I’m uneasy. Can we take the next one slowly?', 'I’d feel better if we stuck together.');
  if (bond.trust >= 80)
    return pick('I’d trust you to get my crew back.', 'If you’re taking point, I’m right behind you.');
  if (bond.trust >= 65) return pick('Yeah. I trust you out there.', 'I’d take another run with you.');
  if (bond.respect >= 65)
    return pick('I respect your work. Trust takes longer.', 'You know your trade. I’m still getting to know you.');
  if (!bond.episodes.length && !bond.latest)
    return pick('Let’s fly together before we call it.', 'I’d like to see how we work together first.');
  return pick('I’m still getting a read on you.', 'Ask me again after a few more runs.');
}

export function ambition(person: Pilot, more: boolean) {
  const aim = person.mind?.goal;
  switch (aim ?? '') {
    case 'Train the crew':
      return more ? 'I’d rather they learn on a quiet run.' : 'I want more time in the field for my crew.';
    case 'Upgrade kit':
      return more ? 'I’d like to keep my crew better equipped.' : 'Saving up for better kit. Every run helps.';
    case 'Hold the line':
      return more
        ? 'If we give ground, we’ll have to take it back.'
        : 'Hold the line for ' + FACTION_NAMES[person.pledge] + '.';
    case 'Find a wingmate':
      return more ? 'I like knowing who’s on my flank.' : 'I’m looking for someone to fly with regularly.';
    case 'Settle a score':
      return more ? 'I get competitive. Working on that.' : 'I’ve got a score to settle. Friendly competition.';
    case 'Regroup':
      return more ? 'No sense rushing back in tired.' : 'Get the crew back on their feet first.';
    case 'Take a harder run':
      return more ? 'I want to see what this crew can do.' : 'I’d like to try a harder run.';
    default:
      return more ? 'A steady crew makes that easier.' : 'Get my crew through the next drop.';
  }
}

export function outlook(person: Pilot, pick: PickLine) {
  if (person.task === 'Refitting') return 'We’re refitting. Can’t rush the crew.';
  switch (person.mind?.mood ?? '') {
    case 'Shaken':
      return pick('I’m trying to steady my hands.', 'I keep checking the straps. Can’t help it.');
    case 'Weary':
      return pick('I need a spell off watch.', 'A long sleep would do me good.');
    case 'Hopeful':
      return pick('I’ve got a good feeling about this crew.', 'I think things are looking up.');
    case 'Elated':
      return pick('Even the wait at the pads feels short.', 'I’d go right back out.');
    case 'Frustrated':
      return pick('I take setbacks hard.', 'Need a minute to clear my head.');
    case 'Restless':
      return pick('I’ve never been good at waiting.', 'Every time a ship leaves, I want to follow.');
    default:
      return ambition(person, true);
  }
}

export function detail(person: Pilot, topic: string, pick: PickLine) {
  switch (topic) {
    case 'alloy':
      return pick('You need to extract with it. Watch the clock.', 'Check the ground around the deposits.');
    case 'gear':
      return pick('Try the faction counters when you get to Sol Court.', 'For storage, find Crew aboard your ship.');
    case 'squad':
      return pick('The Relay is by Sol Memorial.', 'If you’re leading, send an invite from Social.');
    case 'union':
      if (!person.union) return 'I fly independently at the moment.';
      return 'My Union is ' + person.union + '. Check Social if you want to join.';
    case 'help':
      return pick(
        'Start with an Operation. Try Easy for the first run.',
        'Need equipment? Try a faction counter in Sol Court.',
      );
    case 'aid':
      return pick('If it’s too hot, carry them to cover first.', 'Check the shared revive count before you go back.');
    case 'extract':
      return pick('Keep an eye on the countdown.', 'Check on anyone still outside before you leave.');
    case 'ship':
      return 'Look for the ' + person.vessel + '. I fly with ' + person.wing + '.';
    case 'wing':
      return 'I’m a ' + person.role.toLowerCase() + ' with ' + person.wing + '.';
    case 'career':
      return person.sorties
        ? serviceLine(
            'I’ve won ' + person.wins + ' of ' + person.sorties + ' runs.',
            'You can check my service record in Social.',
          )
        : 'Still waiting on my first run.';
    case 'specialty':
    case 'kit':
      return {
        Gunner: 'I’d rather keep a lane clear than chase a kill.',
        Scout: 'I want to see trouble before it sees us.',
        Engineer: 'I like having the right thing on hand when it breaks.',
        Medic: 'I hate leaving someone behind when I could have helped.',
      }[person.role];
    case 'goal':
      return ambition(person, true);
    case 'mood':
      return outlook(person, pick);
    case 'posting':
    case 'place':
      return person.listing ? 'My post is up. ' + person.listing + '.' : ambition(person, false);
    case 'hail':
      return pick('Looking for a squad?', 'Anything you need before the drop?');
    case 'identity':
      return 'AI commander. Ask about my crew or our next run.';
    case 'go':
      return pick('Check the pads before we go.', 'One last check. Everyone set?');
    case 'taste':
      return pick('Little things help after a long shift.', 'Gives me time to think.');
    default:
      return undefined;
  }
}
