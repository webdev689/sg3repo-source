// Short responses draw only from the public situation or the player's own private service record.
// No name, sentence, coordinate or order entered by a player is ever repeated by another speaker.
import { takingCalls, type Pilot } from '../../shared/commanders.ts';
import type { ChatChannel } from '../../shared/chat.ts';
import { banter, banterPrompts, isBanter, serviceLine } from './commandBanter.ts';
import { asksIfReal } from './commandHonesty.ts';
import { roll } from './commandPopulation.ts';

const advice = {
  Medic: [
    'I keep a patch in reserve for the walk back.',
    'Ping a downed squadmate. Hard to see in the dust.',
    'Stay close if you need a revive.',
  ],
  Gunner: [
    'Give me a lane and keep clear of it.',
    'I reload before a push. Learned that the hard way.',
    'Pick one side. Crossfire gets messy.',
  ],
  Scout: ['Mark a safe landing. I’d rather walk.', 'Check the map before committing.', 'Watch the way back too.'],
  Engineer: [
    'Leave a route open for the vehicle.',
    'Keep the approaches clear of wrecks if you can.',
    'I like a supply drop just short of the point.',
  ],
};

const greeting = {
  Quiet: ['o7', 'hey', 'Evening.', 'Here.'],
  Bold: ['o7. who’s dropping?', 'hey, ready to go again?', 'There you are.', 'hey. what are we running?'],
  Careful: ['Hey. Still sorting my kit.', 'o7. Give me a sec.', 'Hey. Everyone set?', 'hi, just checking in'],
  Loyal: ['Good to see you.', 'hey, got room?', 'o7 folks', 'Hey. How’d the last one go?'],
  Restless: ['hey. anyone heading out?', 'o7, what’s next?', 'hey hey', 'hey, I’m around'],
};

/** How they ask for another run, and how they ask to stay in touch. */
export function approaches({ trait, role }: Pilot): readonly [again: string, keepInTouch: string] {
  const asks = {
    Quiet: ['Room for one?', 'Glad we made contact. Add me?'],
    Loyal: ['Got room for another run? I can bring my ' + role.toLowerCase() + '.', 'Keep in touch?'],
    Careful: ['Checking my kit. Got a spare pad?', 'I’d fly with you again. Stay in touch?'],
    Bold: ['Ready to go again? I’ll take point.', 'Next one’s on me. Add me?'],
    Restless: ['Still around? I’m looking for a drop.', 'Find me when you’re heading out again.'],
  } as const;
  return asks[trait];
}

function choose(person: Pilot, now: number, phrases: readonly string[]) {
  return phrases[roll(person.seed + Math.floor(now / 11000)) % phrases.length]!;
}

export function speak(person: Pilot, verb: 'hail' | 'plan' | 'recall', now: number, memory: string, attached = false) {
  if (!takingCalls(person, attached)) return '';
  if (verb === 'hail') {
    if (person.mind?.mood === 'Shaken') return choose(person, now, ['Hey. Give me a minute.', 'Still here. You good?']);
    if (person.mind?.mood === 'Elated') return choose(person, now, ['Hey, good to see you.', 'o7. One more?']);
    return choose(person, now, greeting[person.trait]);
  }
  if (verb === 'plan') {
    if (person.listing) return 'Looking for another hand. ' + person.listing + ' at ' + person.planet + '.';
    if (person.task === 'Refitting') return 'Waiting on the crew. We’re refitting.';
    if (person.task === 'Recruiting')
      return 'Checking the new recruits. Could use another ' + person.role.toLowerCase() + '.';
    return person.task + '. ' + choose(person, now, advice[person.role]);
  }
  if (memory) return memory;
  return person.sorties
    ? serviceLine(
        'I’ve logged ' + person.sorties + ' runs. Don’t think we’ve flown together.',
        'Don’t think we’ve flown together.',
      )
    : 'First time out.';
}

const prompts = [
  ['remember', /\b(remember|recall|last time|know me|last (mission|run|drop|sortie)|flown together|met before)\b/],
  ['alloy', /\balloy\b/],
  ['gear', /\b(shop|vendor|buy|storage|stash|inventory|sell|market|gear)\b/],
  ['squad', /\b(lfg|invite|inv|squad|party|group|join|room|solo|company|spots?|team up)\b/],
  ['union', /\b(union|guild|clan)\b/],
  ['aid', /\b(revive|downed|bleeding|heal|patch)\b/],
  ['thanks', /\b(ty|thx|thanks|thank you|cheers|appreciate it)\b/],
  ['wait', /\b(wait|hold on|brb|afk|one sec|one second|not ready|not yet|give me a minute)\b/],
  ['extract', /\b(extract|evac|extraction|leave|out of here)\b/],
  ['end', /\b(gg|ggs|wp|good game|nice job|well played|good run|nice run)\b/],
  ['go', /\b(ready|rdy|let[’']?s go|go go|drop|launch|landing|deploy)\b/],
  ['help', /\b(new|rookie|tips|help|start|lost|how do i)\b/],
  ...banterPrompts,
  ['aid', /\bmedic\b/],
  ['place', /\b(where|planet|front|what are we running|where to|next)\b/],
  ['bye', /\b(bye|cya|gtg|gotta go|goodnight|see (you|ya) later)\b|^(later|night)[ .!]*$/],
  ['hail', /\b(hi|hey|hello|sup|yo|o7|howdy|anyone here|anybody here|anyone on)\b/],
] as const;

export const intent = (words: string) =>
  asksIfReal(words) ? 'identity' : prompts.find(([, matches]) => matches.test(words.toLowerCase()))?.[0];

export function answerTo(person: Pilot, now: number, kind: ReturnType<typeof intent>, channel: ChatChannel) {
  if (!takingCalls(person, channel === 'company')) return '';
  const pick = (options: readonly string[]) => choose(person, now, options);
  if (isBanter(kind)) return banter(person, now, kind);
  switch (kind) {
    case 'remember':
      return 'Check my service card in Social. We can go over the last run there.';
    case 'identity':
      return pick([
        'AI commander here. Human players get first pick of open spots.',
        'I’m an AI commander. I can take an open pad.',
        'AI commander here. People get seats first.',
      ]);
    case 'alloy':
      return pick([
        'Mine the deposits out in the field. Bring the Alloy back on extraction.',
        'Look for deposits on the ground. Extract with the Alloy.',
        'I look for Alloy deposits on the way in. Bring it back.',
      ]);
    case 'gear':
      return pick([
        'Check Crew aboard your ship for storage.',
        'Try the faction counters down in Sol Court.',
        'I sort my kit at Crew before heading for the pads.',
      ]);
    case 'squad':
      if (channel === 'company') return 'The leader can invite from Social. Check the pads before we go.';
      return person.listing
        ? 'I’ve got ' + person.listing + ' up on the Relay.'
        : pick([
            'Try Group Finder at Sol Relay.',
            'Open Social and pick my card if you need another.',
            'Look for the Relay by the memorial or aboard ship.',
          ]);
    case 'union':
      if (!person.union) return 'I’m independent. I’m open to hearing from a Union.';
      return 'I’m with ' + person.union + '. Look me up in Social if you want in.';
    case 'aid':
      return pick([
        'Watch the revive count.',
        'Clear the spot first. No point losing two.',
        'Carry them if you can’t get them up.',
      ]);
    case 'thanks':
      return pick(['np', 'anytime', 'o7', 'you got it', 'all good']);
    case 'wait':
      return pick(['ok', 'copy', 'take your time', 'np']);
    case 'extract':
      return pick(['Check the count before leaving.', 'Watch for stragglers on the way out.', 'Mind the timer.']);
    case 'end':
      return pick(['gg', 'ggs', 'o7', 'good work', 'gg. one more?']);
    case 'go':
      return channel === 'company'
        ? pick(['copy', 'set here', 'ready when you are', 'rdy'])
        : speak(person, 'plan', now, '');
    case 'help':
      return pick([
        'Try a short Operation first. Take someone who can pick you up.',
        'Start at the galaxy console. Lock the mission, then head to the pads.',
        ...advice[person.role],
      ]);
    case 'place':
      return speak(person, 'plan', now, '', channel === 'company');
    case 'bye':
      return pick(['later', 'fly safe', 'catch you next time', 'o7', 'see you']);
    case 'hail':
      return speak(person, 'hail', now, '', channel === 'company');
    case undefined:
      return pick(['Come again?', 'Didn’t catch that.', 'Try a ping?', 'What’s up?']);
  }
}

export function aside(person: Pilot, channel: ChatChannel, now: number) {
  if (!takingCalls(person, channel === 'company')) return '';
  const pick = (options: readonly string[]) => choose(person, now, options);
  if (channel === 'company') return pick(advice[person.role]);
  if (person.listing) return speak(person, 'plan', now, '');
  if (channel === 'orbit')
    return pick([
      'Anyone got a spot on the next drop?',
      'Checking the front before I lock anything in.',
      'Anyone around ' + person.planet + ' looking for a ' + person.role.toLowerCase() + '?',
    ]);
  switch (person.task) {
    case 'Recruiting':
      return pick(['Anyone found a decent recruit today?', 'Might give the new crew a run on Normal.']);
    case 'Visiting the market':
      return pick(['Always one upgrade short on Alloy.', 'Checking the stalls. Anyone need a fourth after?']);
    case 'Meeting the squad':
      return 'I’m by the memorial. Where’d everyone go?';
    case 'Checking Sol Relay':
      return pick(['Who’s posting a run?', 'Looking for one more at the Relay.']);
    default:
      return pick([
        'Anyone up for a short run?',
        'Back to the ship in a minute.',
        'Need a hand with a first drop?',
        person.union ? 'Anyone from ' + person.union + ' around?' : 'Anyone heading back to Sol Court?',
      ]);
  }
}
