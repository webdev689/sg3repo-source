// What the crew say aboard of what happened to them, each in their own personality's words: Sol Court Recruits v2's.
import { personalities } from './fieldSources.ts';

const lines = {
  /** To whoever raised them or carried them out, and to whom they did. */
  rescued: [
    'You’re rubbing your shoulder. Was that me?',
    'How long did it take you to get me up those stairs?',
    'Show me how you got that buckle loose.',
    'I bet I could’ve made it the last few steps.',
    'I’ve got the rail. Thanks.',
    'I knew it was you before I opened my eyes.',
    'You carried me up all those stairs by yourself?',
    'How much of that walk did I spend upside down?',
  ],
  rescuer: [
    'How’s that shoulder since I got you up?',
    'How long were we down there?',
    'I need to move that buckle before I lift you again.',
    'Think I could’ve got us out faster?',
    'Glad I found you.',
    'I knew your voice straight away.',
    'You really thought you could walk?',
    'Next time I’ll lift with my knees.',
  ],
  /** After a mission where no one was hurt or down, of its place. */
  quiet: [
    'Everyone made it back from {place}. I can sleep tonight.',
    'One trip to {place} and we’re done. I’ll take it.',
    'I timed our run through {place}. We can shave off a minute.',
    'Next time we hit {place}, let me go first.',
    'I liked the quiet at {place}.',
    'Same crew next time we go to {place}?',
    'Did {place} seem a little too quiet to you?',
    'We made it through {place} and I still have my lunch.',
  ],
  /** At the memorial, and to who said so there. */
  memorial: [
    'I keep checking your bunk.',
    'What do I do with your things?',
    'I keep checking the last report.',
    'I thought we had time.',
    'I miss you.',
    'I still save you a seat.',
    'Did we miss a call?',
    'Who gets the last word now?',
  ],
  reply: [
    'I’ll check on the others.',
    'I can pack up the bunk.',
    'I remember every word of that last call.',
    'I’d go back for you.',
    'I miss you too.',
    'You always saved me a seat.',
    'I keep wondering what we missed.',
    'I still owe you that drink.',
  ],
  /** Of a bionic arm, and of a bionic leg. */
  arm: [
    'Can I try lifting someone before you clear me?',
    'How long do I have to keep it dry?',
    'That buckle still catches under my thumb.',
    'Can I hang my full weight off it?',
    'I’d like a minute to try it on my own.',
    'Let me tell the squad myself.',
    'What happens to the grip if it loses power?',
    'I owe the medic a new mug.',
  ],
  leg: [
    'You can lean on me again.',
    'Can I keep my old boots?',
    'It rubs when I turn left.',
    'Mind if I take the stairs two at a time?',
    'I’ll walk back on my own.',
    'Save me a spot for the walk back.',
    'Did anyone test it on a wet deck?',
    'Can I get a discount on one sock?',
  ],
} as const satisfies Record<string, readonly string[]>;

/** What one of `personality` (P1 to P8, `personalities`) says of `cue`. */
export const say = (personality: string, cue: keyof typeof lines): string =>
  lines[cue][(Number(personality.slice(1)) - 1) % personalities.length]!;
