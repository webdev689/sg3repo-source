// What commanders weigh in the choices that come up: how risky each side is, and the reasons for it, which are the
// game's own.
import { pattern } from './planRe.ts';

export interface Side {
  readonly is: RegExp;
  /** -1 the safe side, 1 the bold one. */
  readonly risk: number;
  /** What speaks for it with anybody. */
  readonly worth?: number;
  readonly why: readonly string[];
  /** What the player said that settles it, and the reason it then has. */
  readonly when?: readonly { readonly said: RegExp; readonly why: readonly string[] }[];
}
interface Topic {
  readonly about: RegExp;
  readonly sides: readonly Side[];
}

const LOW = pattern`\b(?:half a|one|last|two|2|1|no|out of|low on) (?:mag|mags|magazine|ammo|rounds|bullets
  |medpatch(?:es)?
    |patches|revives?)\b|\b(?:empty|nearly out|almost out|hurt|wounded|bleeding)\b`;
const LATE = pattern`\b(?:midnight|past (?:one|two|twelve|1|2|12)|late|up at|start at|work (?:tomorrow|at|early)
  |early|tired
    |falling asleep|twenty to|knackered|exhausted|school tomorrow)\b`;
const GREEN = pattern`\b(?:new (?:girl|guy|one|kid|recruit)|rookie|first (?:time|mission)|healing|hurt|injured
    |been out (?:once|twice)|brand new|never)\b`;

const LEVELS = ['easy', 'normal', 'hard', 'brutal', 'grim'] as const;
const LOWER = [
  'A shorter wait for the ride, and fewer of them in our way.',
  'I would rather win this one than admire the next one up.',
  'Waves get bigger and the ride gets later, the higher you go.',
];
const HIGHER = [
  'It pays more, and the guns you find are better.',
  'We learn more from one of those than from three easy ones.',
  'The finds are better up there, and so is the pay.',
];
const GREEN_WHY = [
  'With people missing or new, I want the shorter wait at the end.',
  'Somebody new learns more from a mission everybody walks away from.',
];
/** Each pair of difficulties: the lower is the safe side. */
const levels: Topic[] = LEVELS.flatMap((low, index) =>
  LEVELS.slice(index + 1).map((high) => ({
    about: new RegExp(`\\b${low}\\b.*\\b${high}\\b|\\b${high}\\b.*\\b${low}\\b`),
    sides: [
      {
        is: new RegExp(`\\b${low}\\b`),
        risk: -1,
        worth: 0.05,
        why:
          low === 'hard' && high === 'brutal'
            ? [
                'Brutal makes you wait ninety seconds for the ride. Hard is sixty.',
                'Outside Defense, Brutal gives us one revive less.',
              ]
            : LOWER,
        when: [{ said: GREEN, why: GREEN_WHY }],
      },
      {
        is: new RegExp(`\\b${high}\\b`),
        risk: 1,
        why:
          low === 'hard' && high === 'brutal'
            ? [
                'Two hundred Credits against a hundred and forty.',
                'The finds are better, and we know how to stand together.',
              ]
            : HIGHER,
      },
    ],
  })),
);

export const TOPICS: readonly Topic[] = [
  {
    about: /\b(?:one more|another (?:one|run|round|mission)|call it|bed|sleep|night)\b/,
    sides: [
      {
        is: /\b(?:call it|bed|sleep|night|stop|quit|rest)\b/,
        risk: -1,
        worth: 1.5,
        why: ['You are tired, and the war will still be here tomorrow.', 'Nothing out there is worth a bad morning.'],
        when: [
          {
            said: LATE,
            why: [
              'You have a morning to get up for. The war keeps.',
              'Nothing out there is worth what the alarm will feel like.',
            ],
          },
        ],
      },
      { is: /\b(?:one more|another|again|keep)\b/, risk: 0.5, why: ['One more, if it is a short one. Then stop.'] },
    ],
  },
  ...levels,
  {
    about: /\b(?:out|leave|back|home|bail|extract|deeper|down|going|further|on)\b/,
    sides: [
      {
        is: /\b(?:get out|out|leave|bail|home|extract|head back|go back|turn back)\b/,
        risk: -1,
        worth: 0.3,
        why: ['What is in our packs only counts once we are out.', 'We have what we came for. I like those days.'],
        when: [
          {
            said: LOW,
            why: [
              'That is too few rounds for a room we have not seen.',
              'Our packs only count once we are out, and we are short.',
            ],
          },
        ],
      },
      {
        is: /\b(?:deeper|down|on|further|stay|keep|explore|more|push)\b/,
        risk: 1,
        why: [
          'We are already here. A little further, then out.',
          'The cases nobody opens are the ones at the far end.',
        ],
      },
    ],
  },
  {
    about: /\b(?:pull back|fall back|push on|keep going|retreat)\b/,
    sides: [
      {
        is: /\b(?:back|retreat)\b/,
        risk: -1,
        why: ['Ground can be taken twice. People cannot.', 'Back to cover first, then three seconds to get them up.'],
      },
      {
        is: /\b(?:push|on|going|forward)\b/,
        risk: 1,
        why: [
          'Stop in the open and the next wave finds us there.',
          'Clear the room, then pick them up. In that order.',
        ],
      },
    ],
  },
  {
    about: /\bcore\b/,
    sides: [
      {
        is: /\b(?:core|fight|stay)\b/,
        risk: 0.4,
        worth: 0.4,
        why: [
          'If the core falls, everybody counts as left behind.',
          'The core is the mission. Everything else is fence.',
        ],
      },
      {
        is: /\bgates?\b/,
        risk: 0,
        why: [
          'A broken gate trips the breaker, and then the core hurts more.',
          'Hold the gate and the core looks after itself.',
        ],
      },
      { is: /\b(?:bail|leave|out|run)\b/, risk: -0.5, why: ['Whoever still stands can walk home. I would take that.'] },
    ],
  },
  {
    about: /\bbreaker\b/,
    sides: [
      {
        is: /\bbreaker\b/,
        risk: 0,
        worth: 0.5,
        why: [
          'The breaker costs no kit. Without it the core takes nearly a third more.',
          'Three seconds, free. Nothing else on that list is free.',
        ],
      },
      { is: /\bgates?\b/, risk: 0, why: ['A gate that holds never trips it.'] },
    ],
  },
  {
    about: /\bshield\b.*\bgrid\b|\bgrid\b.*\bshield\b/,
    sides: [
      {
        is: /\bshield\b/,
        risk: -1,
        worth: 0.2,
        why: [
          'There are few of us, and the core cannot duck.',
          'Gates fall. I want the core to have something left when they do.',
        ],
      },
      { is: /\bgrid\b/, risk: 1, why: ['Every gate gets stronger. Somebody has to stand at them, though.'] },
    ],
  },
  {
    about: /\b(?:transmitter|transmat|ride|pickup|call it in|set it off|extraction|beacon|pad)\b/,
    sides: [
      {
        is: /\bclear\b/,
        risk: -1,
        worth: 0.1,
        why: ['Calling it brings more of them. I want the ring empty first.', 'A clean ring is easier to stand in.'],
      },
      {
        is: /\b(?:set|call|now|once|straight|second|soon|right away)\b/,
        risk: 1,
        why: ['The wait only starts when we call. So call.', 'Every second we tidy up is a second added to the wait.'],
      },
    ],
  },
  {
    about: /\b(?:panther|meerkats?|mastiff|vehicle|tank|truck|it)\b.*\b(?:start|save|wall|leave it)\b/,
    sides: [
      {
        is: /\b(?:save|later|keep)\b/,
        risk: -1,
        why: [
          'Six hundred rounds and no refill. I want them for something big.',
          'What it fires cannot be refilled out there.',
        ],
      },
      {
        is: /\b(?:start|now|early|roll in|straight)\b/,
        risk: 1,
        why: ['Use it early and another can come in five minutes.', 'It does no good waiting in orbit.'],
      },
      {
        is: /\b(?:wall|cover)\b/,
        risk: 0,
        worth: 0.3,
        why: [
          'A hull is still a hull. Better behind it than behind nothing.',
          'It stops as much empty as it did full.',
        ],
      },
      { is: /\b(?:leave|ditch|walk)\b/, risk: 0.2, why: ['Without rounds it is a loud chair.'] },
    ],
  },
  {
    about: /\b(?:quiet|sneak|stealth|loud|noisy|blazing)\b/,
    sides: [
      {
        is: /\b(?:quiet|sneak|stealth|crouch)\b/,
        risk: -1,
        why: [
          'They hear a round from about fifty meters. Crouched, they see half as far.',
          'Nobody calls for help if nobody knows we came.',
        ],
      },
      {
        is: /\b(?:loud|noisy|blazing|guns?)\b/,
        risk: 1,
        why: ['Loud is over sooner.', 'They will find us anyway. I would rather pick when.'],
      },
    ],
  },
  {
    about: pattern`\b(?:hide|cover|shoot|fight)\b.*\b(?:him|her|them|survivor|old man|civilian)\b|\b(?:him|her|them
        |survivor)\b.*\b(?:hide|shoot|fight)\b`,
    sides: [
      {
        is: /\b(?:hide|cover|safe|protect)\b/,
        risk: -0.5,
        worth: 0.6,
        why: ['They cannot shoot back, and we can. Cover first.', 'If they go down, the walk was for nothing.'],
      },
      { is: /\b(?:shoot|fight|kill)\b/, risk: 1, why: ['The quicker it is dead, the less there is to hide from.'] },
    ],
  },
  {
    about: /\b(?:nests?|eggs)\b/,
    sides: [
      {
        is: /\b(?:nests?|eggs)\b/,
        risk: -0.3,
        why: ['Nests stay where they are. A few grenades and it is done.', 'Left alone, they only hatch more.'],
      },
      {
        is: /\b(?:convoy|column|log|recorder|trucks?)\b/,
        risk: 0.5,
        why: ['Somebody should know what happened to them.', 'A nest will wait. A lead goes cold.'],
      },
    ],
  },
  {
    about: /\b(?:expedition|operation|defense|conquest|ice house|mine|mercy)\b/,
    sides: [
      {
        is: /\b(?:defense|hold)\b/,
        risk: -0.6,
        why: [
          'Six minutes, and we know where they come from.',
          'You get a minute to set up. Nothing else gives you that.',
        ],
      },
      {
        is: /\boperation\b/,
        risk: 0.2,
        why: [
          'Three jobs, in any order we like, and nobody holding a clock.',
          'Open ground. I can see what is coming.',
        ],
      },
      {
        is: /\b(?:expedition|ice house|mine|mercy)\b/,
        risk: 0.6,
        why: [
          'Creatures move at half the speed indoors. I like that.',
          'Two doors to watch instead of a whole hillside.',
        ],
      },
      {
        is: /\bconquest\b/,
        risk: 0.9,
        why: [
          'There is an army beside us, and medics who pick people up.',
          'Five posts and a fight for each. I like those.',
        ],
      },
    ],
  },
  {
    about: /\b(?:damage|reload|range|mag|magazine|accuracy)\b/,
    sides: [
      {
        is: /\bdamage\b/,
        risk: 0.4,
        worth: 0.2,
        why: [
          'Fewer rounds to put one down means fewer reloads anyway.',
          'A target that drops sooner stops shooting sooner.',
        ],
        when: [
          {
            said: /\b(?:armou?r|bulwarks?|heavy|heavies|big (?:ones|things))\b/,
            why: ['For armor you want every round to count.', 'Armor does not care how fast you reload.'],
          },
        ],
      },
      { is: /\breload\b/, risk: -0.4, why: ['People go down in the middle of a reload more than anywhere else.'] },
      {
        is: /\brange\b/,
        risk: -0.2,
        why: ['Past its range a gun fades to about a third.', 'Everything I am afraid of is easier from further off.'],
      },
      { is: /\b(?:mag|magazine)\b/, risk: 0.2, why: ['More in the gun, fewer pauses at the wrong time.'] },
    ],
  },
  {
    about: /\b(?:bait|attention|aggro|distract|draw)\b/,
    sides: [
      {
        is: /\b(?:bait|attention|aggro|distract|draw)\b/,
        risk: 1,
        why: [
          'I would sooner have it look at me. Then I know where it is looking.',
          'Somebody has to move, and I hate standing still.',
        ],
      },
      {
        is: /\b(?:shoot|kill|damage|fire)\b/,
        risk: -1,
        why: [
          'I am steadier behind a sight than in front of one.',
          'You move better than I do. I will make the rounds count.',
        ],
      },
    ],
  },
  {
    about: /\b(?:conquest|lattice|stop|try something|leave (?:him|her|them) out)\b/,
    sides: [
      {
        is: /\b(?:together|all|lattice)\b/,
        risk: -0.3,
        worth: 0.8,
        why: ['Nobody likes the evening they were left out of.', 'Against the Lattice anybody can stand with anybody.'],
      },
      { is: /\b(?:leave|without)\b/, risk: 0.3, why: ['One evening is not forever.'] },
      { is: /\bstop\b/, risk: -0.5, why: ['Stop while it is still fun. Nobody comes back for a chore.'] },
      {
        is: /\b(?:try|something else|different)\b/,
        risk: 0.5,
        worth: 0.3,
        why: ['It may be the mission and not the game. One other kind, then see.'],
      },
    ],
  },
];

/** People to choose between, by what was said of them. */
export const SEASONED =
  /\b(?:ages|years|veteran|sergeant|corporal|always|experienced|best|steady|forever|arm|old hand|long time)\b/;
export const NEW = /\b(?:new|never|first|rookie|recruit|hired|green|once|twice|young)\b/;
export const SEASONED_WHY = [
  'Been through it before, and that shows when it goes wrong.',
  'I would want somebody who knows what the noise is.',
];
export const NEW_WHY = [
  'Nobody stops being new by staying home.',
  'They have to start somewhere, and you will be right there.',
];

/** What a commander leans to by trade, where nothing else speaks for either side. */
export const ROLE_LIKES: Readonly<Record<string, RegExp>> = {
  Medic: /\b(?:help|heal|rescue|survivor|medpatch|guard)\b/,
  Scout: /\b(?:look|scout|high|roof|around|search|first)\b/,
  Gunner: /\b(?:shoot|gun|fight|hold|guard|cover)\b/,
  Engineer: /\b(?:repair|machine|breaker|gate|fix|build)\b/,
};
