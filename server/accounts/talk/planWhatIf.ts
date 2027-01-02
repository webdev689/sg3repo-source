// What to do when something goes wrong that the two have agreed nothing for. What a commander says here is the game's
// own advice (`canon-play` in the vault's terms: revives, gates, the ring, cover), put short, for the plan they have.
import { pattern } from './planRe.ts';

interface Trouble {
  readonly is: RegExp;
  /** Ways to answer, and among them some that give no ground, for who will not hear of falling back. */
  readonly ways: readonly string[];
  readonly stand?: readonly string[];
}

/** In the order they are tried. */
export const TROUBLES: readonly Trouble[] = [
  {
    is: /\b(?:i|me) (?:go|goes|am|get|gets|fall) (?:down|hit|shot|knocked|dropped)\b|\bi (?:die|drop)\b/,
    ways: [
      'Then I come and get you. Three seconds, so pick somewhere with a wall.',
      'I clear what did it, then I pick you up.',
    ],
  },
  {
    is: /\byou (?:go|are|get|fall) (?:down|hit|shot|knocked|dropped)\b|\byou (?:die|drop)\b/,
    ways: [
      'Clear the room first, then three seconds beside my soldier. Not the other way round.',
      'Carry my soldier to the ring if the revives are gone.',
    ],
  },
  {
    is: /\b(?:down|dies?|knocked|drops?|gets? hit|killed)\b(?! (?:the|there|to|here))/,
    ways: [
      'Shoot what did it, then get them up. It takes three seconds and a revive.',
      'We pick them up before anything else. Nobody gets left for a door.',
    ],
  },
  {
    is: pattern`\b(?:your|my|one|a|the|outer|inner|left|right|front|top|bottom)? ?gates? (?:goes?|falls?|breaks?
      |drops?|is (?:down|gone)|are gone)\b`,
    ways: [
      'One of us resets the breaker, and the rest fall back to the core.',
      'Back to the core, and somebody resets the breaker. That part is free.',
    ],
    stand: ['Rebuild it. One kit and four quiet seconds, while the other shoots.'],
  },
  {
    is: /\b(?:behind|back door|flank(?:ed|s)?|from the (?:back|side|rear)|both sides|surround(?:ed|s)?)\b/,
    ways: [
      'Back to back. You keep your side, I turn round and take theirs.',
      'Then I turn and you do not. One side each.',
    ],
  },
  {
    is: pattern`\b(?:jump(?:ed|s)?|ambush(?:ed)?|swarm(?:ed|s)?|overrun|rushed|a (?:big )?(?:group|pack|bunch)
      |more of them|too many|lots)\b`,
    ways: [
      'Get a wall behind us and shoot the one that calls for help first.',
      'Close up, find cover, and let them come to us one at a time.',
    ],
  },
  {
    is: /\b(?:two|2|three|3|couple|both|another) (?:\w+ )?(?:show|come|turn|of them|bulwarks?|big)\b/,
    ways: [
      'One at a time. I keep the second one busy while you break the first.',
      'We pull one round a corner and finish it before the other catches up.',
    ],
    stand: [
      'I keep the second one busy, you break the first. Then we both turn.',
      'Put a wall between them and take the near one. No running needed.',
    ],
  },
  {
    is: /\b(?:charge|charges|rush(?:es)? us)\b/,
    ways: ['Step aside late, not early. Good cover stops a charge dead.', 'Split up. It can only pick one of us.'],
  },
  {
    is: /\b(?:huge|giant|massive|something big|big (?:one|guy|thing)|bulwark|ravager|tyrant)\b/,
    ways: [
      'Both shoulders, then the core. Everything heavy we have left goes there.',
      'We stop what we are doing and break its shoulders. I shoot the same one you do.',
    ],
  },
  {
    is: /\b(?:blocked|locked|closed|shut|no way|cut off|can not get (?:in|through)|does not open)\b/,
    ways: [
      'Then back to the way we know, and we do it the slow way.',
      'We turn round and use the first way. I would rather be late than stuck.',
    ],
  },
  {
    is: pattern`\b(?:run|runs|running|go|goes|be|are|is) (?:out of|low on|dry)|\bno (?:ammo|rounds|kits|patches
      |revives)\b|\bempty\b|\bon (?:cooldown|cd)\b`,
    ways: [
      'Field supplies, or we trade. I would rather be short together.',
      'Then we stop shooting small things and head for the way out.',
    ],
  },
  {
    is: /\b(?:runs? off|wanders?|gets? lost|goes? missing|leaves?|disappears?|does not listen)\b/,
    ways: [
      'I go after them, and you hold what we have.',
      'One shout, then I follow. Nobody new gets left alone out there.',
    ],
  },
  {
    is: /\b(?:panics?|freezes?|scared|loses? it|nervous|cries)\b/,
    ways: [
      'Short words and one job at a time. Stand where they can see you.',
      'I talk, you shoot. People settle when somebody sounds bored.',
    ],
  },
  {
    is: /\b(?:late|no time|time runs out|runs out|miss(?:es)? (?:it|the (?:ride|ring|transmat)))\b/,
    ways: [
      'Then we drop the rest and run for the ring. Outside it, you stay behind.',
      'The ring first. Anything we have not done stays not done.',
    ],
  },
  {
    is: pattern`\b(?:disconnect(?:s|ed)?|internet|crash(?:es|ed)?|drop(?:s|ped)? out|not show|not come
      |does not show|no show|not (?:on|online|here))\b`,
    ways: [
      'Then the rest of us go as we are, and take the lighter job.',
      'We hold for a minute. After that we go without.',
    ],
  },
  {
    is: /\b(?:fails?|goes? wrong|does not work|did not work|lose|goes? bad|badly|sideways|messes? up)\b/,
    ways: [
      'Then we stop, count heads, and leave while leaving is still cheap.',
      'We break off, come back from another side, and try it once more.',
    ],
  },
];
const ANYTHING: Trouble = {
  is: /./,
  ways: [
    'Then we stop and look before anybody does anything brave.',
    'We close up, tell each other what we see, and decide there.',
  ],
  stand: ['We hold where we are and let it come to us.', 'Wall at our backs, one side each, and we stay put.'],
};

/** Whether they have something to say to it that is about more than any trouble. */
export const isKnown = (what: string) => TROUBLES.some(({ is }) => is.test(what));

/** What to do about it. With `stand`, without falling back. */
export function whatIf(what: string, stand = false): readonly string[] {
  const trouble = TROUBLES.find(({ is }) => is.test(what)) ?? ANYTHING;
  if (!stand) return trouble.ways;
  return (
    trouble.stand ?? [
      ...trouble.ways.filter((way) => !/\b(?:back|leave|run|out|break off)\b/i.test(way)),
      ...ANYTHING.stand!,
    ]
  );
}
