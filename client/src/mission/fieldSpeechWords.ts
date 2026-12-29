// Local performances only. Unknown personalities (including a Company record with no biography)
// use the common takes. The caller supplies the real speaker and never invents a squad member.
import type { personalities } from '../../../shared/crew/fieldSources.ts';
import type { VoiceMood } from '../platform/messages.ts';

type Personality = (typeof personalities)[number];
export type Incident = 'down' | 'blast' | 'bulwark' | 'carried' | 'up' | 'low' | 'breath';

interface Reading {
  readonly mood: VoiceMood;
  readonly lines: readonly [string, string, string];
  readonly personal: Record<Personality, string>;
}

const script: Record<Incident, Reading> = {
  down: {
    mood: 'panicked',
    lines: ['One of ours is down!', 'We’ve got a casualty!', 'Someone’s down. Cover them!'],
    personal: {
      Guardian: 'Stay with me. Keep talking.',
      Pragmatist: 'One down. Cover the pickup.',
      Perfectionist: 'Casualty! Watch the approach.',
      Daredevil: 'Damn it! Give them cover!',
      Loner: 'One down!',
      Loyalist: 'Keep them covered. They’re coming home.',
      Skeptic: 'Who’s got eyes on our wounded?',
      Joker: 'Hey, hey. Look at me.',
    },
  },
  blast: {
    mood: 'aggressive',
    lines: ['Too close! Shift fire!', 'I’m in the blast!', 'Push that fire out!'],
    personal: {
      Guardian: 'Watch the blast! We’re here!',
      Pragmatist: 'Move that fire off us.',
      Perfectionist: 'Short! Correct your range!',
      Daredevil: 'Damn near took my head off!',
      Loner: 'Back it off!',
      Loyalist: 'Friendly! Friendly!',
      Skeptic: 'Can you see us down here?',
      Joker: 'I’m on your side, remember?',
    },
  },
  bulwark: {
    mood: 'nervous',
    lines: ['Bulwark! Move!', 'That’s a Bulwark!', 'Bulwark! Give it room!'],
    personal: {
      Guardian: 'Get clear of that Bulwark!',
      Pragmatist: 'Bulwark. Spread out.',
      Perfectionist: 'Bulwark. Wait for an opening.',
      Daredevil: 'Bulwark! Bring it down!',
      Loner: 'Bulwark.',
      Loyalist: 'Bulwark! Stay in sight!',
      Skeptic: 'You see the size of that Bulwark?',
      Joker: 'Oh, good. A Bulwark.',
    },
  },
  carried: {
    mood: 'exhausted',
    lines: ['I’ve got you. Hold on.', 'You’re on my shoulder.', 'Moving the wounded.'],
    personal: {
      Guardian: 'Easy. I’ve got you.',
      Pragmatist: 'I’m carrying. Cover me.',
      Perfectionist: 'Keep your head down. Moving.',
      Daredevil: 'Hang on. Here we go.',
      Loner: 'Got you.',
      Loyalist: 'We’re going together.',
      Skeptic: 'Can you still hear me?',
      Joker: 'You owe me a drink.',
    },
  },
  up: {
    mood: 'injured',
    lines: ['I’m up. Thank you.', 'Give me a second. I’m up.', 'I can stand. Thanks.'],
    personal: {
      Guardian: 'I’m up. How are you?',
      Pragmatist: 'Back up. I can move.',
      Perfectionist: 'I can feel my fingers again.',
      Daredevil: 'Hell of a way to wake up.',
      Loner: 'Thanks. I’m good.',
      Loyalist: 'I knew you’d come back.',
      Skeptic: 'Didn’t think I’d feel that again.',
      Joker: 'Do I look as bad as I feel?',
    },
  },
  low: {
    mood: 'nervous',
    lines: ['I’m running low.', 'Almost dry here.', 'I’m nearly out!'],
    personal: {
      Guardian: 'I’m low. Watch my side.',
      Pragmatist: 'Low here. Need a refill.',
      Perfectionist: 'Running low. Picking my shots.',
      Daredevil: 'Almost out. Make it count!',
      Loner: 'Low.',
      Loyalist: 'I’m running low. Stay close.',
      Skeptic: 'How far to resupply?',
      Joker: 'Anyone got a spare?',
    },
  },
  breath: {
    mood: 'relieved',
    lines: ['God, my hands are shaking.', 'I can hear myself think again.', 'Just let me catch my breath.'],
    personal: {
      Guardian: 'Everybody still with me?',
      Pragmatist: 'Check your kit while we can.',
      Perfectionist: 'Hands steady. Breathe.',
      Daredevil: 'That was close. Too close.',
      Loner: 'Need a minute.',
      Loyalist: 'Good to hear you breathing.',
      Skeptic: 'Listen. Give it a second.',
      Joker: 'I’m taking the next watch off.',
    },
  },
};

/** The medical state can override the delivery, but never changes the caption. The same event
 *  escalates differently between recruits, even if both land on a common take. */
export function fieldWords(incident: Incident, personality: string, seed: number, turn: number, injured: boolean) {
  const { lines, personal, mood: base } = script[incident];
  const individual = Object.hasOwn(personal, personality) ? personal[personality as Personality] : undefined;
  const n = turn % (lines.length + Number(!!individual));
  const text = individual && n === 0 ? individual : lines[(seed + n) % lines.length]!;
  let mood = base;
  if (incident === 'down' || incident === 'bulwark') {
    if (personality === 'Daredevil') mood = 'aggressive';
    if (personality === 'Pragmatist' || personality === 'Perfectionist') mood = 'nervous';
    if (personality === 'Skeptic') mood = 'panicked';
  }
  if (incident === 'up' && personality === 'Joker') mood = 'relieved';
  if (incident === 'breath') {
    if (personality === 'Skeptic') mood = 'whispering';
    if (personality === 'Loner' || personality === 'Pragmatist') mood = 'exhausted';
  }
  if (injured) mood = 'injured';
  return { text, mood };
}
