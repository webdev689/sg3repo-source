import type { Pilot } from '../../shared/commanders.ts';
import { roll } from './commandPopulation.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';

// The normal filter folds digits to letters. Even an exact service count like 455
// can read as a blocked word. Keep the reply truthful without relaxing moderation.
export function serviceLine(words: string, alternative: string) {
  return refusalForLine(foldedLine(words)) ? alternative : words;
}

// Keep personal questions narrower than the gameplay prompts. Never copy the question into a reply.
export const banterPrompts = [
  ['wing', /\b(your wing|which wing|what wing|who do you fly with)\b/],
  ['ship', /\b(your (ship|vessel)|what ship|which ship|what do you fly)\b/],
  [
    'kit',
    /\b(your (kit|loadout)|what (kit|loadout)|what are you carrying|what do you carry|what are you running with)\b/,
  ],
  [
    'specialty',
    /\b(your (role|class|speciali?ty)|what (role|class)|what do you do(?=[?.!]|$)|what do you play|are you a (medic|gunner|scout|engineer))\b/,
  ],
  ['career', /\b(your (level|record|stats)|what (level|rank)|how many (runs|wins|sorties|missions)|your career)\b/],
  [
    'posting',
    /\b(where are you|where (are u|you at)|where[’']?re you|what are you up to|what are you doing|where are ya)\b/,
  ],
  ['taste', /\b(what do you (like|enjoy|prefer)|tell me about yourself|your favou?rite thing)\b/],
  [
    'mood',
    /\b(how are (you|things|u)|you (doing|okay|alright|ok)|how do you feel|your mood|how( have|[’']ve)? you (been|doing)|how[’']?s (life|it going|your day)|hru)\b/,
  ],
  ['joke', /\b(tell (me |us )?a joke|make me laugh)\b/],
] as const;

type Banter = (typeof banterPrompts)[number][0];

export function isBanter(kind: string | undefined): kind is Banter {
  return banterPrompts.some(([topic]) => topic === kind);
}

const specialty = {
  Medic: 'Medic. I count heads the whole way back.',
  Scout: 'Scout. I like to see what’s over the ridge first.',
  Gunner: 'Gunner. I like a clear lane and a full magazine.',
  Engineer: 'Engineer. Happiest when I’ve got something to fix.',
};

const mood = {
  Careful: 'Doing fine. Still feel like I’ve forgotten something.',
  Bold: 'Good. Put me down for the hard one.',
  Loyal: 'Better with familiar voices on the line. You?',
  Restless: 'Getting itchy feet. You heading out soon?',
  Quiet: 'All good here. You?',
};

const tastes = [
  'I like watching ships come in over Raum. I try to guess the names.',
  'That little bit of quiet just after a run. Even better with everyone back.',
  'Give me a long flight and somebody on the radio.',
  'I like the bustle in Sol Court. I take the long way through.',
  'I like flying with the same few people. You get to know their timing.',
  'I like a full chart. Could spend all day picking a route.',
  'I like that first look down at a planet. Before we pick a landing.',
  'The first step off the pad. I’m fine once my boots hit dirt.',
  'Give me a spot by the window. I’ll miss the whole briefing.',
  'I like the walk back. You can hear the ship before you see it.',
  'I like working with a new crew. Everyone has a different rhythm.',
  'Give me a quiet watch and a long list of repairs.',
  'I guess who’s coming back by the paint on the hull.',
  'I like the moment the last person gets aboard.',
  'I like to hear how other crews handled the same job.',
  'My favorite thing? A trip back with a full crew.',
];

const jokes = [
  'I asked for a shorter callsign. They gave me “Shorter”.',
  'Tried to give my ship a day off. It just hung around in orbit.',
  'Why do scouts always get the last word? Everyone else is out of range.',
];

export function banter(person: Pilot, now: number, kind: Banter): string {
  const { role, sorties, wins, level, task, planet, wing, vessel, seed } = person;
  const alternate = roll(seed + Math.floor(now / 60000)) % 2 === 0;
  switch (kind) {
    case 'wing':
      return alternate ? wing + '. I’m their ' + role.toLowerCase() + '.' : 'I fly with ' + wing + '.';
    case 'ship':
      return alternate ? 'I fly the ' + vessel + '.' : vessel + '. Good name, right?';
    case 'kit':
      return role + ' kit. ' + (person.kit >= 2 ? 'I’ve got an optic fitted.' : 'Still on the basic sight.');
    case 'specialty':
      return specialty[role];
    case 'career':
      if (!sorties) return 'Level ' + level + '. Haven’t logged my first run yet.';
      return serviceLine(
        'Level ' + level + '. Won ' + wins + ' out of ' + sorties + ' so far.',
        'My service record is on my card.',
      );
    case 'posting':
      return planet + '. ' + task + '.';
    case 'taste':
      return tastes[roll(seed) % tastes.length]!;
    case 'mood':
      if (task === 'Refitting') return 'Been better. Waiting on a refit.';
      switch (person.mind?.mood ?? '') {
        case 'Elated':
          return 'Feeling good. Who’s up for another run?';
        case 'Hopeful':
          return 'Better. I think we’ve got a shot out there.';
        case 'Frustrated':
          return 'Bit wound up. I keep going over what I’d do differently.';
        case 'Shaken':
          return 'Still a little shaky. Give me a minute.';
        case 'Weary':
          return 'Running on fumes. How about you?';
        case 'Restless':
          return 'Can’t sit still. Any word on the next drop?';
        default:
          return mood[person.trait];
      }
    case 'joke':
      return jokes[roll(seed + Math.floor(now / 900000)) % jokes.length]!;
  }
}
