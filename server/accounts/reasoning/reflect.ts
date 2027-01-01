// Keep a conversational interpretation open to correction. Only the theme,
// phase and clock persist. No quoted personal anecdotes enter the fact graph.
import { trim, type Reply } from './schema.ts';
const themes = [
  [
    /\b(?:fish out of water|outsider|out of (?:place|step)|don'?t (?:fit in|belong)|on the outside looking in|odd one out|third wheel|everyone else (?:fits|belongs))\b/,
    'out of place',
    'Is it the people around you, or does the place itself feel wrong?',
    'When I first walked into Sol Court, everyone seemed to know where they were heading. I picked a direction so I’d look like I knew too.',
    'Did you feel a little more at home today?',
  ],
  [
    /\b(?:running (?:in circles|on a treadmill)|spinning (?:my |our )?wheels|going (?:in circles|nowhere)|hamster wheel|uphill battle|pushing (?:a )?(?:rock|boulder)|getting nowhere|back to square one|stuck in (?:a )?loop|treading water)\b/,
    'stuck despite all that effort',
    'Is the work getting undone, or is it hard to tell if you’re getting anywhere?',
    'I once spent a watch fixing the same relay. By the end I wanted to see one light stay green.',
    'Did anything finally move forward?',
  ],
  [
    /\b(?:too many (?:tabs|things|plates)|juggling|spinning plates|drowning in|buried (?:under|in)|over my head|can'?t keep up|falling behind|pulled in|whole world on my shoulders|too much on my plate)\b/,
    'pulled in too many directions',
    'What’s taking the most out of you?',
    'I’ve had watches where the radio never shut up. Even after I took the headset off, I kept hearing it.',
    'Are things still piling up?',
  ],
  [
    /\b(?:lottery ticket|onto something|on the verge|this could be it|big (?:bet|gamble|idea)|leap of faith|something (?:big|huge)|long shot|what if it (?:actually )?works)\b/,
    'excited about a long shot',
    'What’s the first thing you’d do if it actually worked?',
    'I know the feeling. A light blinks out in the dark and you’re already imagining a ship before you’ve checked the scope.',
    'Did you get to put that idea to the test?',
  ],
  [
    /\b(?:running on (?:empty|fumes)|dead on my feet|fried|completely spent|wiped out|hit (?:a|the) wall|totally beat|burned out|nothing left in (?:me|the tank)|my brain is mush)\b/,
    'worn thin',
    'Has it been a long day or a long stretch of them?',
    'After a double watch I once stood at a closed hatch waiting for it to notice me. I had my hand on the switch.',
    'Did you get a chance to catch your breath?',
  ],
  [
    /\b(?:walking on eggshells|waiting for the other shoe|storm coming|pit in my stomach|on thin ice|on pins and needles|holding my breath|on edge)\b/,
    'on edge',
    'Is there something in particular you’re waiting for?',
    'The quiet before a drop gets to me. Everyone checks the same strap a third time.',
    'Is that tension still there?',
  ],
] as const;
export type Reflection = { theme: number; day: number; stage: number };
export const reflection = (): Reflection => ({ theme: -1, day: 0, stage: 0 });
export function validReflection(feelingItem: Reflection, day: number) {
  return (
    !!feelingItem &&
    Object.keys(feelingItem).length === 3 &&
    Number.isSafeInteger(feelingItem.day) &&
    feelingItem.day >= 0 &&
    feelingItem.day <= day &&
    Number.isInteger(feelingItem.stage) &&
    feelingItem.stage >= 0 &&
    feelingItem.stage <= 4 &&
    Number.isInteger(feelingItem.theme) &&
    feelingItem.theme >= -1 &&
    feelingItem.theme < themes.length
  );
}
export function checkIn(feelingItem: Reflection, day: number) {
  return feelingItem.stage > 0 && feelingItem.stage < 4 && day > feelingItem.day && day <= feelingItem.day + 3
    ? themes[feelingItem.theme]?.[4]
    : undefined;
}
export function reflect(feelingItem: Reflection, day: number, line: string): Reply | undefined {
  const query = trim(line);
  if (/\b(?:died|death|lost my|suicid\w*|self.harm|hurt myself|funeral|passed away|grieving|depressed)\b/.test(query))
    return;
  const index = themes.findIndex((t) => t[0].test(query));
  const speak = (stage: number, text: string) => {
    feelingItem.day = day;
    feelingItem.stage = stage;
    return { kind: 'reflect', text };
  };
  const active = feelingItem.theme >= 0 && day <= feelingItem.day + 2 && feelingItem.stage < 4;
  if (
    index >= 0 &&
    /\b(?:i|i'm|im|me|my|we|i've|ive|feels?|feeling|it's|its|that feeling|today)\b/.test(query) &&
    !/\b(?:would|suppose|pretend|never|not|isn't|isnt|no longer|if i were|poem|joke|story)\b/.test(query)
  ) {
    const theme = themes[index]!;
    if (active && feelingItem.theme === index) return speak(2, 'Yeah, I’m following. When did you first notice it?');
    feelingItem.theme = index;
    if (/\b(?:you know|you ever|ever felt|ever feel)\b/.test(query))
      return speak(2, theme[3] + ' What brought that up?');
    return speak(1, 'Sounds like you’re ' + theme[1] + '. ' + theme[2]);
  }
  if (!active) return;
  const t = themes[feelingItem.theme]!;
  if (
    /^(?:no|nah|nope|wrong|not really|not quite|that'?s not (?:it|what i meant)|you missed (?:it|the point)|you got it wrong)$/.test(
      query,
    )
  )
    return speak(4, 'I read that wrong. Which part did you mean?');
  if (
    /^(?:i (?:just )?(?:want|need)(?:ed)? to (?:vent|talk)|just (?:listen|let me vent)|no advice|just venting|can i vent)$/.test(
      query,
    )
  )
    return speak(3, 'Go ahead. I’m listening.');
  if (/^(?:why|how come|what (?:makes you say that|do you mean)|what did i say|how did you know)$/.test(query))
    return speak(2, 'I took it to mean you felt ' + t[1] + '. That’s my read. Did I get close?');
  if (
    /\b(?:what about you|you ever|how about you|have you|ever feel|can you relate|do you get (?:it|that)|how do you know)\b/.test(
      query,
    )
  )
    return speak(2, t[3]);
  if (
    /^(?:yes|yeah|yep|pretty much|exactly|you got it|spot on|that'?s it|kinda|sort of|both|all of it|i (?:dunno|don'?t know)|idk)(?: man| dude| lol)?$/.test(
      query,
    )
  )
    return speak(
      3,
      feelingItem.stage === 1
        ? 'I hear you. Want to talk through what happened or just get it off your chest?'
        : 'Take your time. I’m still here.',
    );
  return;
}
