// What a commander says of themselves: name and trade, vessel and faction, what they do now and what they are after,
// what scares them, what they are proud of, and the kind of commander they have become.
import { mourned, bestSoldier } from './selfCrew.ts';
import {
  ago,
  article,
  capital,
  count,
  counted,
  fact,
  inWords,
  lasted,
  placeOf,
  takes,
  type Topic,
} from './selfFacts.ts';
import { bestOf, worstOf } from './selfFlights.ts';
import type { Life } from './selfOf.ts';

const who: Topic = (life) => {
  const role = life.role.toLowerCase();
  return [
    fact(
      'lead',
      `${life.name}. ${capital(role)}, ${life.faction}, and the ${life.ship} is mine.`,
      `${life.name}, off the ${life.ship}. I'm ${article(role)}, mostly.`,
      `${capital(article(role))} with a ship and too few people. ${life.name}, if you need to call.`,
    ),
    fact('more', KINDS[kindOf(life)][0]),
    fact('why', 'Somebody had to, and I was quicker to answer than to think.'),
  ];
};

const shipName: Topic = ({ ship }) => [
  fact('lead', `The ${ship}.`, `${ship}. It grows on you.`, `The ${ship}. You get used to saying it.`),
  fact('why', 'I never found out who chose it. I stopped asking.'),
  fact('more', 'Nothing special about her. She starts when I ask.'),
];

/** What each faction is like to live in, as the game has them: the good of it and the bad. */
const SIDES: Readonly<Record<string, readonly [good: string, bad: string]>> = {
  Crimson: ['When something needs holding, everybody holds it', 'They like an order better than a reason'],
  Jovian: ['Nobody tells you how to do your job', 'Everything has a price, and they mean everything'],
  Saturnian: ['Nobody eats alone, and nobody is left to sort it out alone', 'We can talk a plan to death'],
  Dorset: ['We look before we step', 'We could trust people a little sooner'],
};
const side: Topic = ({ faction, loyalty }) => {
  const [good, bad] = SIDES[faction] ?? [];
  if (!good || !bad) return [];
  const small = bad.charAt(0).toLowerCase() + bad.slice(1);
  return [
    loyalty >= 60
      ? fact(
          'lead',
          `I do. ${good}.`,
          `They're mine, and I'd say so to anyone. ${good}.`,
          `Most days, gladly. ${good}.`,
        )
      : loyalty >= 40
        ? fact('lead', `More than I don't. ${good}. ${bad}, though.`, `They're all right. ${good}. ${bad}.`)
        : fact(
            'lead',
            `I like my crew. ${faction}, I put up with.`,
            `Some of them. ${bad}.`,
            `Ask me on a better day. ${bad}.`,
          ),
    loyalty >= 40
      ? fact('why', "A pledge is for good. I'd make the same one again.", 'I know who answers when I call.')
      : fact('why', `${bad}.`, 'They do the talking. My people do the flying.'),
    fact('more', loyalty >= 60 ? `They have a fault, mind. ${bad}.` : `Nobody is perfect, and ${small}.`),
    fact('how', "A pledge is for good. I've had time to get used to them."),
  ];
};
const whichSide: Topic = ({ faction, union }) => [
  fact(
    'lead',
    `${faction}.`,
    union && `${faction}. ${union}, if you want the Union too.`,
    `${faction}. A pledge is for good, so it had better suit me.`,
  ),
  SIDES[faction] && fact('why', `${SIDES[faction][0]}. That's enough for me.`),
  SIDES[faction] && fact('more', `${SIDES[faction][1]}. I still wouldn't swap.`),
];

/** Each errand as its commander would put it. */
const ERRANDS: Readonly<Record<string, (planet: string) => string>> = {
  'On patrol': (planet) => `On patrol over ${planet}. Quiet, so far.`,
  'On station': (planet) => `Holding station over ${planet}. Mostly that means waiting.`,
  'Refitting': () => 'Refitting. Nobody goes anywhere until the crew is ready.',
  'Standing by': () => 'Standing by. You caught me between things.',
  'Checking equipment': () => 'Checking equipment. Somebody always forgets a magazine.',
  'At the chart': () => 'At the chart, looking for a way in I like.',
  'At the pads': () => 'At the pads, ready when you are.',
  'Visiting the market': () => 'Walking the market in Sol Court. Looking, mostly.',
  'Recruiting': () => "In Sol Court, seeing who's hiring on. I'm short a pair of hands.",
  'Checking Sol Relay': () => 'At the Sol Relay, reading the board.',
  'On leave': () => 'On leave in Sol Court. Watching other people work.',
  'Meeting the squad': () => 'In Sol Court, meeting the squad.',
  'Paying respects': () => 'At the memorial. I had a name to read.',
  'Returning to ship': () => 'On my way back to the ship.',
};
const doing: Topic = (life, { ask }) => {
  const { mission } = ask.scene;
  const { doing: task = '', planet } = life;
  if (mission?.begun)
    return [
      fact(
        'lead',
        `Right here on ${mission.planet} with you. Ask me again when it's quiet.`,
        'Same as you. Trying to get us all home.',
      ),
    ];
  const errand = mission
    ? `Waiting on ${mission.planet} with you. ${capital(article(mission.kind))}, last I looked.`
    : (ERRANDS[task]?.(planet ?? 'Raum') ??
      (/^(?:Operation|Defense|Expedition|Conquest)$/.test(task) && planet
        ? `${capital(article(task))} over on ${planet}, or just back from it.`
        : ''));
  return errand ? [fact('lead', errand, `${errand.split('. ')[0]!.replace(/\.$/, '')}. And talking to you.`)] : [];
};

const plans: Topic = (life, { ask }) => {
  const { mission } = ask.scene;
  const { haunt, favorite, resting, plan, goal } = life;
  if (mission)
    return [
      fact(
        'lead',
        `${capital(article(mission.kind))} on ${mission.planet}, with you, unless you've changed your mind.`,
        `${mission.planet}, with you. After that, nothing.`,
      ),
    ];
  return [
    resting &&
      fact(
        'lead',
        "Nothing. I'm off the roster for a few days and bad at it.",
        'Resting, on paper. I keep looking at the board.',
      ),
    !resting &&
      (haunt || favorite) &&
      fact(
        'lead',
        haunt && `${haunt}, probably. I keep ending up there.`,
        haunt && favorite && `${capital(article(favorite))}, if the board has one. ${haunt} if I get to choose.`,
        favorite && `I'd like ${article(favorite)}. We'll see what the board says.`,
        haunt && plan && `Another run at ${haunt}. ${plan}`,
      ),
    fact('why', plan, goal && `I'm after ${goal}.`),
  ];
};

const after: Topic = (life) => {
  const { goal, aim, chase } = life;
  const title = chase && `${chase.title}. ${inWords(chase.task)}`;
  const far = chase && (chase.done ? `I have ${count(chase.done)} so far.` : "I haven't started.");
  const days = aim && aim.days > 0 && `${capital(counted(aim.days, 'good day'))} towards it so far.`;
  return [
    (goal || title) &&
      fact(
        'lead',
        goal && `${capital(goal)}. ${days || "Slow going, but that's the one."}`,
        goal && `Right now, ${goal}.`,
        chase && `A title called ${chase.title}. ${inWords(chase.task)} ${far}`,
        goal && chase && `${capital(goal)}. And a title called ${chase.title}, which will take me years.`,
      ),
    fact('why', aim?.why, 'I like having something that takes longer than a night.'),
    title ? fact('more', `The title is ${title} ${far}`, `${title} ${far}`) : undefined,
    fact('more', life.saving),
  ];
};

const titleHow: Topic = ({ title, chase }) => {
  if (title)
    return [
      fact(
        'lead',
        `${title}? One task at a time. It took longer than I tell people.`,
        `${title}. I finished every task for it.`,
      ),
      fact('why', 'I saw it on somebody once and wanted it. No better reason.'),
    ];
  if (!chase) return [];
  const far = chase.done ? `${capital(count(chase.done))} down.` : 'Not one yet.';
  return [
    fact(
      'lead',
      `I don't wear one yet. I'm after ${chase.title}. ${far}`,
      `No title so far. ${chase.title} is the one I want. ${inWords(chase.task)}`,
      `Nothing to show yet. Ask me again when I've earned ${chase.title}.`,
    ),
    fact('why', 'It sounded like something I would want said about me.'),
    fact('more', `${inWords(chase.task)} ${far}`),
  ];
};

const afraid: Topic = (life) => {
  const gone = mourned(life);
  const worst = worstOf(life);
  const site = gone?.where ?? (worst && (worst.left || worst.hurt) ? placeOf(worst) : undefined);
  if (!gone && !site) return [];
  const bold = life.nerve >= 65;
  return [
    gone
      ? fact(
          'lead',
          `Another one like ${gone.name}. The rest I can work with.`,
          `Saying a name to the crew again, like I did with ${gone.name}.`,
          bold && `Not much out there. Losing somebody the way we lost ${gone.name}.`,
          gone.where && `Going home with an empty place. We did that from ${gone.where}.`,
        )
      : fact(
          'lead',
          `Leaving somebody out there. ${site} was close enough.`,
          bold
            ? `The ring closing with one of mine outside it. Not much else.`
            : `The way out going wrong. I still think about ${site}.`,
        ),
    fact(
      'why',
      'I can send people in. I cannot go and fetch them myself.',
      'Nobody shoots at me. It ought to be easier than it is.',
    ),
    fact('how', 'I count heads, and I look at the way out first. Then there is no room for the rest.'),
  ];
};

const proud: Topic = (life) => {
  const [one, flight] = [bestSoldier(life), bestOf(life)];
  return [
    (one?.missions || flight) &&
      fact(
        'lead',
        one &&
          one.missions > 2 &&
          `${one.name}. ${capital(counted(one.missions, 'mission'))}, and I had a small part in it.`,
        one &&
          (one.rescues ?? 0) > 1 &&
          `${one.name} has ${count(one.rescues!)} rescues. I tell people that before my own record.`,
        flight && `${placeOf(flight)}. Everybody walked home from it.`,
      ),
    fact('why', "Winning is the map's business. Who comes back is mine."),
  ];
};

const regret: Topic = (life, { ask }) => {
  const gone = mourned(life);
  const worst = worstOf(life);
  if (!gone && !worst) return [];
  return [
    fact(
      'lead',
      gone && `${gone.name}${gone.where ? `, at ${gone.where}` : ''}. I picked that flight.`,
      gone && `I'd take one drop back, the one that cost us ${gone.name}.`,
      !gone && worst && `${placeOf(worst)}, ${ago(worst.at, ask.scene.now)}. I'd fly it differently now.`,
    ),
    fact('why', "I don't know that it would have changed anything. I'd still like the chance."),
    fact('how', 'Slower in, and a way out we had all agreed on.'),
  ];
};

/** The kinds of commander, as `Pilot.trait` has them. */
const KINDS = {
  Careful: [
    'I like to know the way back before we go in.',
    "Careful. I'd rather be late than short a soldier.",
    'The slow kind. I look twice and then I go.',
  ],
  Bold: [
    "I'd rather take the first step than wait for one.",
    'The kind who goes first and explains after.',
    'Bold, they tell me. I call it getting it over with.',
  ],
  Loyal: [
    'I stick with my people, also on the bad days.',
    'The kind who stays on the channel until everybody answers.',
    'I learn the names. The rest comes after.',
  ],
  Restless: [
    "I hate waiting. Put me where something's moving.",
    'The impatient kind. I do my best thinking halfway there.',
    "Restless. I'm already looking at the next one.",
  ],
  Quiet: [
    "I listen first. I'm slow to speak up.",
    'The quiet kind. If I say stop, people stop.',
    'I say little and mean most of it.',
  ],
} as const;
function kindOf({ trait, nerve, warmth, loyalty }: Life): keyof typeof KINDS {
  if (trait) return trait;
  const scores = { Careful: 100 - nerve, Bold: nerve, Loyal: loyalty, Quiet: 100 - warmth };
  return (Object.keys(scores) as (keyof typeof scores)[]).reduce((best, one) =>
    scores[one] > scores[best] ? one : best,
  );
}
const kind: Topic = (life) => {
  const gone = mourned(life);
  const [worst] = life.flights.filter(({ won }) => !won);
  return [
    fact('lead', ...KINDS[kindOf(life)]),
    fact(
      'why',
      gone?.where && life.nerve < 50 && `I was quicker before ${gone.where}.`,
      worst && life.nerve < 50 && `${placeOf(worst)} taught me some of it.`,
      'It works for the crew I have. That decides it.',
    ),
  ];
};

const SKILLS: Readonly<Record<string, readonly string[]>> = {
  Medic: [
    'Keeping count. I know who is hurt before they say so.',
    "Medic's work. Getting somebody up while it's loud.",
    'Noticing who has gone quiet.',
  ],
  Scout: [
    'Finding the way in, and the other way out.',
    "Seeing it before it sees us. That's most of scouting.",
    'Routes. Give me a bad map and ten minutes.',
  ],
  Gunner: [
    'Keeping a lane clear. Nothing clever.',
    'Holding fire until it counts.',
    'Covering the one who has to carry something.',
  ],
  Engineer: [
    'Knowing what will break next.',
    'Gates, breakers, anything with a switch.',
    'Making three kits do the work of five.',
  ],
};
const goodAt: Topic = ({ role }) => {
  const skills = SKILLS[role];
  return skills
    ? [
        fact('lead', ...skills),
        fact('why', `${capital(article(role.toLowerCase()))} worries about it all day. After a while it's a skill.`),
      ]
    : [];
};

/** Each foundry's guns in the same order: rifle, automatic, sniper, shotgun, as `shared/armory.ts` has them. */
const GUNS: Readonly<Record<string, readonly string[]>> = {
  Crimson: ['Claret', 'Sanguine', 'Rouge', 'Insurgent'],
  Jovian: ['Horizon', 'Firmament', 'Oracle', 'Warden'],
  Saturnian: ['Furrow', 'Thresher', 'Solstice', 'Sickle'],
  Dorset: ['Sentry', 'Barrage', 'Longwatch', 'Breacher'],
};
const MERITS = [
  'It does everything well enough, and it never surprises me.',
  'If something has to stop coming, that stops it.',
  'One round, from far away, and then silence.',
  'Nobody argues with it through a doorway.',
];
const gun: Topic = ({ faction, role }) => {
  const row = { Medic: 0, Gunner: 1, Scout: 2, Engineer: 3 }[role];
  const name = row !== undefined && GUNS[faction]?.[row];
  return name
    ? [
        fact(
          'lead',
          `The ${name}. ${MERITS[row]}`,
          `${capital(article(name))}, for my people. ${MERITS[row]}`,
          `The ${name}, every time.`,
        ),
        fact('why', MERITS[row]),
      ]
    : [];
};

const money: Topic = ({ credits, saving }) => {
  if (credits === undefined) return [];
  const near = count(credits < 100 ? Math.round(credits / 10) * 10 : Math.round(credits / 100) * 100).replace(
    'about ',
    '',
  );
  return [
    credits < 50
      ? fact('lead', 'Next to nothing. I spend it on people before I see it.', "Broke, more or less. It'll come back.")
      : fact(
          'lead',
          `Around ${near} Credits. It goes as fast as it comes.`,
          `About ${near} before the next refit. A lot less after.`,
          credits < 300 && `Around ${near}. One recruit and some ammunition, if I'm careful.`,
        ),
    fact('why', 'Recruits, guns and a ship. None of them are cheap, and I want all three.'),
    fact('more', saving),
  ];
};
const saving: Topic = ({ saving: wish, chase }) =>
  wish
    ? [
        fact('lead', wish, `${wish} It does nothing at all. I want it anyway.`),
        fact('why', chase ? `To look the part when I get ${chase.title}.` : 'Everybody is allowed one silly thing.'),
      ]
    : [];

/** How they say they are, and what of their own is behind it. */
const MOODS: Readonly<Record<string, readonly string[]>> = {
  Shaken: ["A bit shaken. I'll be all right.", 'Not at my best. Give me a minute.'],
  Weary: ['Worn down, to be honest.', "Slow tonight. It's been a long run of them."],
  Frustrated: ['Annoyed with myself, mostly.', 'I keep going over something I should have done.'],
  Steady: ["I'm all right. Just quiet.", 'Nothing wrong. This is how I sound.'],
  Restless: ['Only restless. I want to be moving.', "I'm fine. I hate waiting, that's all."],
  Hopeful: ["I'm good. Better than last week.", "I'm all right. Things are going our way for once."],
  Elated: ["Nothing wrong at all. It's been a good day.", "I'm in a good mood, if anything."],
};
const mood: Topic = (life, { ask }) => {
  const views = MOODS[life.mood];
  const flight = life.flights[0];
  if (!views) return [];
  const since =
    flight && ask.scene.now - flight.at < 72 * 3_600_000 && ['Shaken', 'Frustrated', 'Elated'].includes(life.mood);
  const fits = since && flight.won === (life.mood === 'Elated');
  const cause = fits && `${placeOf(flight)}, ${ago(flight.at, ask.scene.now)}.`;
  return [
    fact('lead', ...views, cause && !flight.won && `${views[0]} It's ${placeOf(flight)}, still.`),
    fact(
      'why',
      cause && flight.lost ? `${cause} We lost ${flight.lost}.` : cause,
      'No one thing. It adds up, and then it goes.',
    ),
    flight && fact('more', takes(life, flight.won)),
  ];
};

const pick: Topic = ({ plan, haunt, favorite }) =>
  plan || haunt
    ? [
        fact(
          'lead',
          plan && `${plan} That decides most of it.`,
          haunt && `I look at ${haunt} first, out of habit. Then wherever the bar is worst.`,
          favorite && `If there's ${article(favorite)} open, I take it. Otherwise whoever is losing.`,
        ),
        fact('why', plan, 'I know what my crew can do. I try to stay near that.'),
      ]
    : [];

const daysOff: Topic = ({ resting, since }, { ask }) =>
  resting
    ? [
        fact(
          'lead',
          "I'm on leave right now. I walk around Sol Court and get in the way.",
          "Now, in fact. A few days, and I'm terrible at it.",
        ),
        fact('why', 'A bad stretch. You step back a few days, or it gets worse.'),
      ]
    : since !== undefined && ask.scene.now - since < 7 * 86_400_000
      ? [fact('lead', `Not yet. I've only been at it ${lasted(ask.scene.now - since)}.`)]
      : [];

export const WHO: Readonly<Record<string, Topic>> = {
  'self.who_are_you': who,
  'self.ship_name': shipName,
  'self.faction_like': side,
  'self.faction_which': whichSide,
  'self.doing_now': doing,
  'self.plans': plans,
  'self.goal': after,
  'self.title_how': titleHow,
  'self.afraid': afraid,
  'self.proud': proud,
  'self.regret': regret,
  'self.kind_of_commander': kind,
  'self.good_at': goodAt,
  'self.favorite_gun': gun,
  'self.money': money,
  'self.saving_for': saving,
  'self.off_tonight': mood,
  'self.pick_missions': pick,
  'self.days_off': daysOff,
};
