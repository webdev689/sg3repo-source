// A local exchange has at most three turns. Carry the subject across room polls, never another
// player's message. Both ends are pilots the room can still see. No personal records enter here.
import { readProcedure } from './commandLearning.ts';
import { describeDrill, sameDrill, type Pilot, type Drill } from '../../shared/commanders.ts';
import type { ChatChannel } from '../../shared/chat.ts';
import { roll } from './commandPopulation.ts';
import { inclination, openQuestion, stance, type Issue } from './commandDeliberation.ts';

type Lines = readonly [string, string, string];

// For a disagreement, the closing speaker can press a point, concede a risk or propose
// a compromise. Both positions are derived from the same rules used for human replies.
function debate(first: Pilot, second: Pilot, issue: Issue): Lines {
  const own = stance(first, issue);
  const other = stance(second, issue);
  const agree = inclination(first, issue) === inclination(second, issue);
  const friendly = first.mind?.friend === second.name || (first.mind?.warmth ?? 50) >= 60;
  const detail = issue === 'tactics' ? second.mind?.field?.reason : undefined;
  const reply = second.trait === 'Quiet' ? other.idea : (detail ?? other.reason);
  const ending = agree
    ? first.trait === 'Quiet'
      ? 'Same here.'
      : own.idea + ' Same as you.'
    : friendly
      ? own.shift
      : other.risk;
  return [openQuestion(first, issue), reply, ending];
}

function sentence(rule: Drill) {
  const phrase = describeDrill(rule);
  return phrase[0]!.toUpperCase() + phrase.slice(1) + '.';
}
function dialogue(first: Pilot, second: Pilot, channel: ChatChannel, topic?: string) {
  const quiet = second.trait === 'Quiet';
  const bold = (second.mind?.nerve ?? (second.trait === 'Bold' ? 75 : 45)) >= 60;
  const close = first.mind?.friend === second.name || second.mind?.friend === first.name;
  const rival = first.mind?.rival === second.name || second.mind?.rival === first.name;
  const tense = second.mind?.mood === 'Shaken' || second.mind?.mood === 'Weary';
  const warm = (first.mind?.warmth ?? 50) >= 55;
  const field = {
    Medic: ['Where do you want the wounded?', 'Behind cover. Ping them for me.', 'Right. I can carry one.'],
    Engineer: [
      'What would you put down first?',
      'Supplies. Give us room to get to them.',
      'Away from the doors, then.',
    ],
    Gunner: ['How much room do you need?', 'One clear lane. Watch for the reload.', 'Give me a shout when you’re dry.'],
    Scout: ['See anything worth a detour?', 'Only if we have a way back.', 'Fair. Keep the way out marked.'],
  } satisfies Record<Pilot['role'], Lines>;
  const giving = first.mind?.campaign?.protege === second.name || second.mind?.campaign?.mentor === first.name;
  const receiving = first.mind?.campaign?.mentor === second.name || second.mind?.campaign?.protege === first.name;
  const sameWing = first.wing === second.wing;
  const plan = first.mind?.campaign?.strategy;
  const reply = second.mind?.campaign?.strategy;
  const firstView = stance(first, 'tactics');
  const secondView = stance(second, 'tactics');
  const choices: Record<string, Lines> = {
    tactics: debate(first, second, 'tactics'),
    rescue: debate(first, second, 'rescue'),
    budget: debate(first, second, 'budget'),
    lead: debate(first, second, 'lead'),
    mentor: giving
      ? ['What’s the first thing you’d tell a new crew?', secondView.reason, firstView.shift]
      : ['Any advice for my recruits?', secondView.shift, firstView.idea + ' I’ll keep that in mind.'],
    debrief: [
      first.mind?.mood === 'Shaken' ? 'How do you get past a rough run?' : 'What do you look at after a drop?',
      tense ? 'Who made it back. The rest can wait.' : (second.mind?.field?.reason ?? secondView.idea),
      warm ? 'I’d like to hear more when you have time.' : 'I keep thinking about the way back.',
    ],
    strategy: [
      'What would you have the wing do next?',
      reply ? reply + '.' : secondView.idea,
      plan && plan === reply
        ? 'That’s my first choice too.'
        : plan
          ? 'I had another idea. ' + plan + '.'
          : firstView.shift,
    ],
    standing: [
      'Where do you fit in your wing?',
      second.mind?.campaign?.standing ? second.mind.campaign.standing + '. How about you?' : 'Finding my feet. You?',
      first.mind?.campaign?.standing ? first.mind.campaign.standing + ' here.' : 'I’m still working that out.',
    ],
    trade: field[second.role],
    trust: [
      'Same as usual if we get split up?',
      quiet ? 'Meet at extraction.' : 'Head for extraction. Whoever gets there first holds.',
      warm ? 'I’ll wait for you.' : 'See you there.',
    ],
    race: [
      'Still want to see who gets there first?',
      bold ? 'You’re on. No head start this time.' : 'Rather see how many make it home.',
      bold ? 'Fine. We go on the same mark.' : 'All right. I’ll bring up the rear.',
    ],
    truce: [
      'Can we put it aside for one run?',
      quiet ? 'One run.' : 'We can argue on the way home.',
      'Good enough for me.',
    ],
    route: [
      'Straight in or round the edge?',
      bold && !tense ? 'Straight in. Saves us a long walk.' : 'Round the edge. I want room to turn back.',
      bold && !tense ? 'Then we stay close.' : 'Fine by me. I’ll take the outside.',
    ],
    pace: [
      'Got another run in you?',
      tense ? 'Need a minute. Take the next one without me.' : 'Something short. You pick.',
      tense ? 'Take your time. I’ll be around.' : 'How about a defense?',
    ],
    count: [
      'When do you start counting heads?',
      quiet ? 'At the pads.' : 'At the pads. Then every time it gets quiet.',
      'I always lose count when the shooting starts.',
    ],
    spare: [
      'Last patch. Spend it or keep it?',
      second.role === 'Medic' ? 'Spend it if it gets someone walking.' : 'Keep it for the walk back.',
      second.role === 'Medic' ? 'Better than carrying them, yeah.' : 'I hate making that call.',
    ],
    nerves: [
      'Do your hands ever shake before a drop?',
      bold ? 'After, mostly.' : 'Sometimes. I check the straps again.',
      warm ? 'Good to know it happens to you too.' : 'Thought it was just me.',
    ],
    kit: [
      'Anything on your kit worth keeping?',
      second.kit >= 2 ? 'The optic. Took me long enough to get it.' : 'Still on the basic sight. It does the job.',
      first.kit >= 2 ? 'I’d miss my optic too much.' : 'I’m still picking mine out.',
    ],
    home: [
      'Where do you go first when you get back?',
      quiet ? 'Somewhere quiet.' : 'Sol Court. I like watching the ships come in.',
      warm ? 'Mind if I tag along sometime?' : 'I usually go straight to Crew.',
    ],
    ship: [
      'Which one’s your ship?',
      'The ' + second.vessel + '. What about yours?',
      'Mine’s the ' + first.vessel + '.',
    ],
    orbit: [
      'Got a good view up there?',
      'I could watch ' + second.planet + ' turn all night.',
      'That’s how I lose track of time.',
    ],
    relay: [
      'Any luck at the Relay?',
      second.listing ? 'I’ve got a post up. Looking for another hand.' : 'I’m still deciding where to go.',
      second.listing ? 'I’ll have a look.' : 'Same. Too many choices.',
    ],
    run: [
      'Feel like pushing the difficulty up?',
      bold && !tense ? 'Yeah. Let’s see what this crew can do.' : 'I’d keep it low until we know the crew.',
      bold && !tense ? 'Bring a patch, then.' : 'One easy run first. Fair enough.',
    ],
    wing: [
      'Which wing are you with?',
      second.wing + '. You?',
      first.wing === second.wing ? 'Same wing.' : first.wing + '. Good to meet you.',
    ],
  };
  const pool = ['trade', 'route', 'pace', 'count', 'spare', 'run', 'nerves', 'debrief', 'tactics', 'lead', 'rescue'];
  const saved = topic?.startsWith('drill/') ? readProcedure(topic.slice(6)) : undefined;
  const drill = saved ?? first.mind?.field?.drill;
  if (drill && (saved || !rival)) {
    const subject = saved && topic ? topic : 'drill/' + JSON.stringify(drill);
    const theirs = second.mind?.field?.drill;
    const agree = theirs && sameDrill(theirs, drill);
    choices[subject] = [
      'try this. ' + sentence(drill),
      agree
        ? 'That’s how I’d do it.'
        : theirs
          ? 'My drill’s different. ' + sentence(theirs)
          : 'What if we’re under fire?',
      agree
        ? 'Good. We’ll stick with that.'
        : drill.act === 'rescue' && drill.then === 'cover'
          ? 'We pin them down before anyone moves.'
          : drill.act === 'rescue' && drill.then === 'regroup'
            ? 'We close up before we go for them.'
            : {
                rescue: 'The rest of us keep firing while one goes in.',
                hold: 'Make them come through our sights.',
                cover: 'Keep them busy until the crew can move.',
                flank: 'Make them turn. That gives the others a chance.',
                regroup: 'No one gets cut off if we can help it.',
                push: 'If we wait here they can keep us pinned.',
              }[drill.act],
    ];
    pool.push(subject, subject, subject);
  }
  if (giving || receiving) pool.push('mentor', 'mentor', 'mentor', 'mentor');
  if (sameWing || first.mind?.campaign?.circle === second.name || second.mind?.campaign?.circle === first.name)
    pool.push('strategy', 'lead', 'tactics');
  if (first.role === 'Medic' || second.role === 'Medic') pool.push('rescue');
  if ((second.mind?.field?.caution ?? 0) > 65) pool.push('debrief', 'tactics');
  if (channel !== 'company') {
    pool.push('kit', 'home', 'ship', 'relay', 'budget', 'strategy', 'standing');
    if (first.wing !== second.wing) pool.push('wing');
    if (channel === 'orbit') pool.push('orbit');
  }
  if (first.mind?.goal === 'Upgrade kit' && channel !== 'company') pool.push('kit', 'budget');
  if (first.mind?.goal === 'Take a harder run') pool.push('run', 'run');
  if (first.mind?.mood === 'Shaken' || tense) pool.push('nerves', 'pace');
  if (close) pool.push('trust', 'trust');
  if (rival) pool.push('truce', 'race');
  return { choices, pool, close, rival };
}

export function exchange(
  speaker: Pilot,
  other: Pilot,
  now: number,
  phase: 0 | 1 | 2,
  channel: ChatChannel,
  topic?: string,
): { text: string; topic: string } {
  const [first, second] = phase === 1 ? [other, speaker] : [speaker, other];
  const { choices, pool, close, rival } = dialogue(first, second, channel, topic);
  const draw = roll(first.seed + second.seed * 11 + Math.floor(now / 60000));
  const usual = pool[draw % pool.length]!;
  const personal = rival ? (draw % 2 ? 'truce' : 'race') : close ? 'trust' : usual;
  const key = topic && Object.hasOwn(choices, topic) ? topic : draw % 3 ? personal : usual;
  const line = choices[key]![phase];
  const opening = /^I\b/.test(line) ? line : line[0]!.toLowerCase() + line.slice(1);
  return { text: phase === 0 ? second.name + ', ' + opening : line, topic: key };
}
