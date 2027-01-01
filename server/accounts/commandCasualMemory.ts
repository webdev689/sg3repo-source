import { PILOT_LIMIT } from '../../shared/commanders.ts';
// Private to this pair of interlocutors. These records never enter a shared
// lesson or a service record. A subject is a label, not a transcript or an order.
import { cleanLine } from '../../shared/chat.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { obstacleAt, concerns } from './commandCasualImagine.ts';
import { isLabel } from './commandCasualRead.ts';
import { cast, domain, plural, thing, upper, type Voice } from './commandCasualWorld.ts';

export type Note = 'like' | 'avoid' | 'favorite' | 'pet' | 'hobby' | 'wish' | 'own' | 'mood';
type Detail = [kind: Note, key: string, value: string, day: number];
const modes = [
  'start',
  'talk',
  'question',
  'opinion',
  'choice',
  'imagine',
  'feel',
  'story',
  'joke',
  'poem',
  'revisit',
  'clarify',
  'answer',
  'listen',
  'pause',
  'hello',
  'laugh',
  'why',
  'disagree',
  'learn',
  'memory',
  'farewell',
  'privacy',
  'correct',
  'recall',
  'initiative',
] as const;
export type Mode = (typeof modes)[number];
export type Casual = {
  owner: number;
  day: number;
  count: number;
  last: Mode;
  point: string;
  aside: string;
  topics: string[];
  facts: Detail[];
  joke: number;
  part: number;
  ask: number;
  reason: number;
  angle: number;
  loop: number;
};
export type Turn = { text: string; kind: string; subject?: string };
export type Speak = (kind: Mode, text: string, topic?: string, reason?: number, alternative?: string) => Turn;
export const casual = (): Casual => ({
  owner: -1,
  day: 0,
  count: 0,
  last: 'start',
  point: '',
  aside: '',
  topics: [],
  facts: [],
  joke: -1,
  part: -1,
  ask: -1,
  reason: 0,
  angle: 0,
  loop: 0,
});
const int = (x: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= min && x <= max;
export function good(value: unknown) {
  return isLabel(value) && !refusalForLine(foldedLine(value));
}
const notes = ['like', 'avoid', 'favorite', 'pet', 'hobby', 'wish', 'own', 'mood'];
export function validCasual(value: unknown): value is Casual {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const a = value as Casual;
  const keys = Object.keys(casual());
  if (Object.keys(a).length !== keys.length || !keys.every((k) => Object.hasOwn(a, k))) return false;
  return (
    int(a.owner, -1, PILOT_LIMIT - 1) &&
    int(a.day) &&
    int(a.count, 0, 1000000) &&
    modes.includes(a.last) &&
    (a.point === '' || good(a.point)) &&
    (a.aside === '' || good(a.aside)) &&
    int(a.joke, -1, 9) &&
    int(a.part, -1, 4) &&
    int(a.ask, -1, a.day) &&
    int(a.angle, 0, concerns) &&
    int(a.reason, 0, 10) &&
    int(a.loop, 0, 150) &&
    Array.isArray(a.topics) &&
    a.topics.length <= 6 &&
    a.topics.every(good) &&
    Array.isArray(a.facts) &&
    a.facts.length <= 9 &&
    a.facts.every(
      (item) =>
        Array.isArray(item) &&
        item.length === 4 &&
        notes.includes(item[0]) &&
        good(item[1]) &&
        good(item[2]) &&
        int(item[3], 0, a.day),
    )
  );
}
export function allowed(text: string) {
  const raw = text.replace(/\s+/g, ' ').trim();
  const value = cleanLine(raw);
  return value && value.length <= 180 && !refusalForLine(foldedLine(value)) ? value : undefined;
}
// A passing mood must stop being a conversation starter when the original
// note is replaced, evicted or expires. Other unrelated topics stay in order.
function releaseMood(state: Casual, value: string) {
  state.topics = state.topics.filter((topic) => topic !== value);
  if (state.point === value) state.point = '';
  if (state.aside === value) state.aside = '';
}
export function age(state: Casual, id: number, day: number) {
  if (
    !int(id, 0, PILOT_LIMIT - 1) ||
    !int(day) ||
    !validCasual(state) ||
    day < state.day ||
    (state.owner !== -1 && state.owner !== id)
  )
    return false;
  if (day - state.day > 2) {
    state.point = '';
    state.aside = '';
    state.part = state.joke = -1;
    state.reason = state.loop = state.angle = 0;
    state.last = 'start';
  }
  if (day - state.day > 30) state.topics = [];
  state.facts = state.facts.filter(([kind, , value, stamp]) => {
    const fresh = day - stamp <= (kind === 'mood' ? 3 : 180);
    if (!fresh && kind === 'mood') releaseMood(state, value);
    return fresh;
  });
  state.day = day;
  state.owner = id;
  return true;
}
export function recall(state: Casual, topic: string) {
  if (!good(topic)) return;
  state.topics = [topic, ...state.topics.filter((x) => x !== topic)].slice(0, 6);
  state.point = topic;
}
export function save(state: Casual, kind: Note, key: string, value: string) {
  if (!good(key) || !good(value)) return false;
  const priorMood = state.facts.find(([note]) => note === 'mood');
  state.facts = state.facts.filter(
    ([t, k, val]) => !(kind === t && key === k) && !(isTaste(kind) && isTaste(t) && val === value),
  );
  state.facts.unshift([kind, key, value, state.day]);
  state.facts.length = Math.min(state.facts.length, 9);
  if (priorMood && !state.facts.includes(priorMood)) releaseMood(state, priorMood[2]);
  return true;
}
export const isTaste = (kind: Note) => kind === 'like' || kind === 'avoid' || kind === 'favorite';
export function report([kind, key, value]: Detail) {
  switch (kind) {
    case 'pet':
      return 'You named your ' + key + ' ' + upper(value) + '.';
    case 'favorite':
      return 'Your favorite ' + key + ' is ' + value + '.';
    case 'avoid':
      return 'You’re not a fan of ' + value + '.';
    case 'like':
      return 'You like ' + value + '.';
    case 'hobby':
      return 'You’re into ' + value + '.';
    case 'wish':
      return 'You wanted ' + value + '.';
    case 'mood':
      return 'You said you felt ' + value + '.';
    case 'own':
      return 'You have ' + thing(value) + '.';
  }
}
export function wants(state: Casual) {
  const { point, aside, reason } = state,
    kind = domain(point);
  if (reason === 3 && aside) {
    const trade = domain(aside);
    if (kind.kind === trade.kind) {
      if (kind.kind === 'thing')
        return 'I’d regret missing the chance to try “' + point + '” more. Is there a catch with “' + aside + '”?';
      if (kind.kind === 'food' || kind.kind === 'drink')
        return (
          'I can picture wanting ' + point + ' again tomorrow. ' + upper(aside) + ' is more of a once in a while thing.'
        );
      if (kind.kind === 'animal')
        return 'I keep picturing ' + thing(point) + ' following me home. I think I’d get attached.';
      return 'I can imagine ' + point + ' here on the ship more easily than ' + aside + '.';
    }
  }
  if (reason === 5 && state.angle)
    return 'It’s the part about ' + obstacleAt(state.angle) + '. That’s where my mind went first.';
  if (reason === 1 && kind.kind === 'color')
    return 'I can picture ' + point + ' against a dark sky. I’d put it on the hull.';
  switch (reason) {
    case 1:
      return 'For me it’s ' + kind.image + '. That’s what I like about ' + point + '.';
    case 2:
      return 'It’s ' + kind.cost + '. That’s the part of ' + point + ' I could do without.';
    case 3:
      return 'I was thinking of ' + kind.image + '. With ' + aside + ', I’d worry about ' + domain(aside).cost + '.';
    case 4:
      return 'I was thinking how much easier something is to notice when it changes.';
    case 5:
      return 'I was picturing ' + thing(point) + '. Then I started thinking about ' + kind.cost + '.';
    case 6:
      return 'I wanted to hear your side before I put words in your mouth.';
    case 7:
      return 'Part of me wants to see what happens next. The rest of me has to clean up.';
    default:
      return point
        ? 'Something about ' + point + ' keeps bringing me back to ' + kind.image + '.'
        : 'Which part do you mean?';
  }
}
export function alias(kind: string, voice: Voice) {
  const pick = (...options: string[]) => voice.steady('my' + kind, ...options);
  if (/\b(?:colou?r|shade)\b/.test(kind)) return pick('blue', 'amber', 'red', 'green', 'violet', 'gray');
  if (/\b(?:food|dish|meal|snack|pizza|topping)\b/.test(kind))
    return pick('fried rice', 'grilled cheese', 'cinnamon toast', 'noodles', 'apples', 'potatoes', 'pancakes');
  if (/\b(?:animal|pet|bird|creature)\b/.test(kind))
    return pick('dogs', 'crows', 'cats', 'ducks', 'otters', 'owls', 'frogs', 'turtles');
  if (/\b(?:drink|coffee)\b/.test(kind))
    return pick('black coffee', 'lemonade', 'hot tea', 'cold milk', 'water', 'cocoa');
  if (/\b(?:music|song|band|sound)\b/.test(kind)) return pick('jazz', 'piano', 'drums', 'quiet music', 'guitar');
  if (/\b(?:season|weather)\b/.test(kind))
    return pick('cold rain', 'sunshine', 'the first snow', 'fog', 'thunderstorms');
  if (/\b(?:place|spot)\b/.test(kind))
    return pick('the hangar', 'the window seat', 'the docks', 'Sol Court', 'the bridge');
  if (/\b(?:hobby|pastime|thing to do)\b/.test(kind))
    return pick('drawing', 'watching ships', 'counting stars', 'cooking', 'making music', 'collecting stones');
  if (/\b(?:smell|scent)\b/.test(kind)) return pick('warm bread', 'cut grass', 'rain', 'coffee');
  return '';
}
export const questionAbout =
  /^(?:what(?:'s| is| are| was| were| do i| did i| did we| were we| else)|where(?:'s| is)|which|who(?:'s| is)|how|do you (?:know|remember|recall)|remember|remind me|name|tell me|did i tell you|what did i (?:say|tell you)|what do you remember)\b/;
const hurt =
  /\b(sad|alone|upset|lonely|depressed|hurt|devastated|lost|miss|awful|terrible|rough|bad|horrible|crying|heartbroken|miserable|down(?! (?:to|for|at|on|in|by|with|here|there)\b)|unhappy|hard|painful|sick|low|crushed|disappointed|worried|scared|anxious|nervous|afraid|stressed|frustrated|angry|mad|furious|pissed|exhausted|burnt out|tired|bored|drained|bummed|overwhelmed)\b/;
const grief =
  /\b(?:passed away|died|dead|funeral|grieving|mourning|lost my (?:mom|dad|wife|husband|friend|dog|cat|kid|son|daughter|brother|sister))\b/;
// In this game a soldier dies twice a minute. Only a loss outside it is mourned.
const fallen =
  /\b(?:i|i've|we|we've|you|they|(?:my|our|the) (?:squad|team|teammates?|crew|medic|tank|phone|battery|car|engine|laptop|computer|pc|console|internet|game|character|ship|drone|turret|gun))(?: \w+){0,2} (?:died|dead)\b/;
const named: Record<string, string> = {
  miss: 'sad',
  lost: 'sad',
  crying: 'sad',
  painful: 'sad',
  hard: 'worn out',
  birthday: 'happy',
  cool: 'good',
  passed: 'proud',
  won: 'proud',
  promoted: 'proud',
  finished: 'proud',
  graduated: 'proud',
  'made it': 'proud',
  'got the job': 'proud',
};
const delight =
  /\b(excited|proud|relieved|happy|thrilled|great|amazing|delighted|wonderful|glad|fantastic|cool|incredible|awesome|good|promoted|won|passed|made it|got the job|finished|graduated|birthday)\b/;
const self = /\b(i|i'm|me|my|mine|we|our|i've|today|day|night|work|life|feeling|been)\b/;
export function mood(line: string) {
  if (
    /^(?:are|were|when|which|could|did|why|would|tell me|can|who|what|how|do|if|imagine|good (?:night|morning|evening|afternoon))\b/.test(
      line,
    )
  )
    return '';
  if (/\b(?:can't|cannot|couldn't) (?:sleep|fall asleep)\b/.test(line)) return 'restless';
  if (/\b(?:i feel|i'm|i am) (?:a bit |much |a little )?(?:better|ok|okay|fine|alright|all right)\b/.test(line))
    return 'better';
  if (
    /\b(?:bad|rough|awful|long|hard|tough|terrible|worst) (?:day|shift|week|night)\b|\b(?:day|shift|week|work) (?:sucked|sucks|was awful|was rough)\b/.test(
      line,
    )
  )
    return 'worn out';
  if (grief.test(line) && !fallen.test(line)) return 'grieving';
  const feeling = (hurt.exec(line) ?? delight.exec(line))?.[0];
  if (!feeling || (!self.test(line) && line !== feeling && line.length > 14)) return '';
  if (/^(?:i (?:like|love|hate|want|wish)|my favorite|would|do |why |what |if )/.test(line)) return '';
  const positive = !hurt.test(feeling);
  if (/\b(?:not|never|no longer|isn't|wasn't|don't) (?:very |really |so |that )?/.test(line))
    return positive ? 'down' : 'better';
  if (positive && /\b(?:my|the|a|i)\b.*\b(?:won|promoted|made it|passed|graduated|finished|got the job)\b/.test(line))
    return 'proud';
  return named[feeling] ?? feeling;
}
export function comfort(feeling: string, voice: Voice) {
  const { pick } = voice;
  if (feeling === 'worn out')
    return pick(
      'long',
      'That sounds rough. Want to vent or talk about something else?',
      'Pull up a chair. What happened?',
      'Long one, huh? Want to tell me about it?',
    );
  if (feeling === 'restless')
    return pick(
      'sleep',
      'I can keep you company. Is something on your mind?',
      'Want a quiet story or do you just need someone to listen?',
    );
  if (feeling === 'grieving')
    return pick(
      'grief',
      'That’s a hard loss. If you want to tell me about them, I’ll listen.',
      'I’m here. What do you miss most about them?',
      'I wish I could sit beside you for this. You can take your time.',
    );
  if (feeling === 'bored')
    return pick(
      'bored',
      'Need a distraction? Pick two things that don’t belong together.',
      'Want to play a game? Give me a place and I’ll start a story.',
      'All right. If your door opened onto any place you wanted, where would you go?',
    );
  if (/tired|drained|burnt out|exhausted/.test(feeling))
    return pick(
      'tired',
      'Long day? I can do the talking for a bit.',
      'Sounds like a lot. Want company while you wind down?',
      'I’ll keep it short. What wore you out?',
    );
  if (/angry|mad|pissed|furious|frustrated/.test(feeling))
    return pick(
      'mad',
      'Go on. What set it off?',
      'Want to vent? I can listen without trying to fix it.',
      'I’m listening. What pushed you over the edge?',
    );
  if (/worried|scared|afraid|nervous|anxious/.test(feeling))
    return pick('fear', 'What part are you most worried about?', 'I’m here. Want to talk through what might happen?');
  if (hurt.test(feeling))
    return pick(
      'hurt',
      'That sounds hard. Want to tell me what happened?',
      'I’m listening. Do you want to talk about it or think about something else?',
      'I’m here. You can tell me as much or as little as you want.',
    );
  if (feeling === 'proud')
    return pick(
      'news',
      'Look at you. Did you get to celebrate?',
      'That’s good news. Who did you tell first?',
      'You did it. What was the hardest part?',
    );
  if (feeling === 'better') return 'That’s a relief. What changed?';
  return pick(
    'happy',
    'Glad to hear it. What was the best part?',
    'That sounds worth celebrating. Tell me more.',
    'I like hearing you like this. What happened?',
  );
}
export function askAbout(topic: string, voice: Voice) {
  const { pick } = voice;
  const item = thing(topic);
  switch (domain(topic).kind) {
    case 'food':
      return pick(
        'meal',
        'How do you like your ' + topic + '?',
        'What goes best with ' + topic + '?',
        'Any chance you’d share?',
        'Homemade or from a shop?',
      );
    case 'drink':
      return pick(
        'cup',
        'How do you take it?',
        'Is it the taste or the routine?',
        'Would you still want it after a long night?',
      );
    case 'animal':
      return pick(
        'beast',
        'What would you name ' + (plural(topic) ? 'one' : 'it') + '?',
        'What’s the strangest thing you’ve seen ' + item + ' do?',
        'Would you trust ' + item + ' with the keys to the ship?',
      );
    case 'mind':
      return pick(
        'idea',
        'Did something happen to bring that up?',
        'How would you explain it to someone who’d never felt it?',
        'What does ' + topic + ' mean to you?',
      );
    case 'sound':
      return pick(
        'noise',
        'What’s the first thing you hear when you think about it?',
        'What would you want to hear next?',
        'Is that something you grew up with?',
      );
    case 'weather':
      return pick(
        'sky',
        'Would you rather be out in it or watching through glass?',
        'What do you remember about the smell?',
      );
    case 'art':
      return pick(
        'art',
        'Who got you into it?',
        'What’s the part you keep going back to?',
        'Where would you tell me to start?',
      );
    case 'space':
      return pick('space', 'Would you want to see it up close?', 'What would we see if we looked back from there?');
    case 'time':
      return pick('time', 'What would you do with another hour?', 'Would you take a second chance if you could?');
    case 'outdoors':
    case 'place':
      return pick('place', 'Who would you take with you?', 'Is that somewhere you’d go to be alone?');
    case 'people':
      return pick('folk', 'Do you get to see them much?', 'What are they like?');
    case 'device':
      return pick('device', 'Would you trust me to fix it?', 'What would you change about it?');
    case 'color':
      return pick('color', 'What shade?', 'Would you put it on your ship?', 'What does it remind you of?');
    case 'thing':
      return pick(
        'new',
        'What got you thinking about ' + topic + '?',
        'What’s the story behind ' + topic + '?',
        'What should I know about ' + topic + '?',
        'How does ' + topic + ' fit into your day?',
      );
  }
}
export function stance(voice: Voice, point: string, positive: boolean) {
  const { pick } = voice,
    idea = domain(point);
  if (idea.kind === 'thing')
    return pick(
      'uncertain',
      'I haven’t made up my mind about ' + point + '.',
      'I’m curious about ' + point + '.',
      'I don’t know much about ' + point + ' yet.',
    );
  const start = positive
    ? pick('pro', 'I’m partial to ' + point + '.', upper(point) + '? Count me in.', 'I like ' + point + '.')
    : pick('con', upper(point) + '? I’d pass.', 'I’m torn about ' + point + '.', 'I could live without ' + point + '.');
  return start;
}

// The caller owns the quiet window, permission check, and transaction. A copied
// state can be discarded if another speaker gets the floor in the same window.
export function casualAsk(state: Casual, id: number, day: number): string | undefined {
  if (
    !age(state, id, day) ||
    state.ask === day ||
    state.last === 'pause' ||
    state.last === 'farewell' ||
    state.last === 'initiative' ||
    !state.count
  )
    return;
  const voice = cast(id, state.count + day);
  const note = state.facts.find(([key, , , when]) => key === 'mood' && day > when && day - when <= 2);
  let line = '',
    subject = '';
  if (note) {
    subject = note[2];
    line =
      subject === 'grieving'
        ? 'Checking in. Do you feel like talking today?'
        : 'You said you were feeling ' + subject + '. How are things today?';
  } else {
    const detail = state.facts.find(([key, , , when]) => key !== 'mood' && day > when);
    subject = detail?.[2] ?? state.topics.find((x) => x !== state.point) ?? state.point;
    if (!subject || !good(subject)) return;
    const first = detail ? report(detail) : 'I keep thinking about ' + subject + '.';
    line =
      first +
      ' ' +
      (detail?.[0] === 'pet'
        ? 'How’s ' + upper(subject) + ' doing?'
        : detail?.[0] === 'avoid'
          ? 'Have you changed your mind?'
          : askAbout(subject, voice));
  }
  const text = allowed(line);
  if (!text) return;
  state.ask = day;
  state.last = 'initiative';
  state.reason = 6;
  state.aside = '';
  state.part = state.joke = -1;
  recall(state, subject);
  return text;
}
