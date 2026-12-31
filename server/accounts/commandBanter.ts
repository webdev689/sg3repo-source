import type { Pilot } from '../../shared/commanders.ts';
import { roll } from './commandPopulation.ts';

// Keep personal questions narrower than the gameplay prompts. Never copy the question into a reply.
export const banterPrompts = [
  ['wing', /\b(your wing|which wing|what wing|who do you fly with)\b/],
  ['ship', /\b(your (ship|vessel)|what ship|which ship|what do you fly)\b/],
  ['kit', /\b(your (kit|loadout)|what (kit|loadout)|what are you carrying)\b/],
  ['specialty', /\b(your (role|class|speciali?ty)|what (role|class)|what do you do(?=[?.!]|$))\b/],
  ['career', /\b(your (level|record|stats)|what level|how many (runs|wins|sorties)|your career)\b/],
  ['posting', /\b(where are you|where you at|what are you up to|what are you doing|where are ya)\b/],
  ['taste', /\b(what do you (like|enjoy|prefer)|tell me about yourself|your favou?rite thing)\b/],
  ['mood', /\b(how are (you|things)|how( have|[’']ve)? you (been|doing)|how[’']?s (life|it going|your day)|hru)\b/],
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
  'I like the bustle in Sol Court. Always end up taking the long way through.',
  'I like flying with the same few people. You get to know their timing.',
  'I like a full chart. Could spend all day picking a route.',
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
      return 'Level ' + level + '. Won ' + wins + ' out of ' + sorties + ' so far.';
    case 'posting':
      return planet + '. ' + task + '.';
    case 'taste':
      return tastes[roll(seed) % tastes.length]!;
    case 'mood':
      if (task === 'Refitting') return 'Been better. Waiting on a refit.';
      return mood[person.trait];
    case 'joke':
      return jokes[roll(seed + Math.floor(now / 900000)) % jokes.length]!;
  }
}
