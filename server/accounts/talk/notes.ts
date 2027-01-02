// What a commander keeps of a player from one talk to the next: labels from lists of plain words, and never a sentence
// of theirs. A pet and its name, what they like and cannot stand, what they learn, play or make, and what they have
// coming up, to be asked after once it has been. Whatever may touch somebody's health, faith, money or family is in
// none of the lists, so that nobody has to catch it on its way in.
import { roll } from '../commandTemper.ts';
import { isGameWord } from './hearGame.ts';
import { kindOf, set, singular } from './hearLexicon.ts';
import { asReply } from './library.ts';
import { MOVES } from './moves.ts';
import { pattern } from './planRe.ts';
import type { Heard, HeardTurn, Moment, Note, Offer, Part } from './types.ts';

type What = Note['what'];

const DAY = 24 * 3_600_000;
/** How many they keep, for how many days they still ask how something went, and how long they rest a thing. */
const MOST = 16;
const LATE = 30;
const RESTS = 3;

const PETS = set(
  'dog cat puppy kitten pup rabbit bunny hamster gerbil rat ferret hedgehog tortoise turtle snake python gecko ' +
    'lizard iguana chameleon frog axolotl fish goldfish parrot parakeet budgie cockatiel cockatoo macaw canary horse ' +
    'pony donkey goat chicken hen rooster duck goose sheep pig cow llama alpaca labrador lab poodle terrier beagle ' +
    'retriever shepherd collie husky corgi dachshund spaniel greyhound whippet pug bulldog rottweiler dalmatian chihuahua chinchilla degu',
);
/** What goes well or badly, and what is good or dull. */
const TRIALS = set(
  'exam test quiz midterm interview audition presentation recital viva match tournament race marathon competition ' +
    'contest derby hackathon finals move',
);
const OUTINGS = set(
  'concert gig festival party trip holiday vacation barbecue picnic parade fair prom premiere lesson',
);
/** What may stand before one of them and still say nothing of anybody. */
const SORTS = set(
  'driving job maths math history science english spanish french german geography biology chemistry physics piano ' +
    'guitar music dance chess football soccer basketball tennis hockey rugby swimming volleyball final big birthday',
);
const MADE = set(
  'shed table desk chair bench bookshelf shelf fence treehouse boat canoe kite model robot drone computer pc engine ' +
    'motorbike car song album book novel comic poem website app game mod map painting mural costume dress scarf jumper ' +
    'sweater blanket quilt hat garden pond patio',
);
const MUSIC = set('jazz rock metal punk techno rap reggae blues folk country classical opera pop soul funk disco ska');
const WEEK = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ');

/** What people also go to watch: only what they play or run themselves waits for them. */
const WATCHED = set('match tournament race derby finals competition contest marathon parade premiere');

const inList = (list: ReadonlySet<string>, word: string) => list.has(word) || list.has(singular(word));
const active = (word: string) => kindOf(word) === 'activity';
const liked = (word: string) => kindOf(word, singular(word)) === 'food' || active(word) || MUSIC.has(word);
const made = (word: string) => MADE.has(word);
const both = (about: string, fits: (word: string) => boolean) =>
  about.split(' ').length < 3 && about.split(' ').every(fits);

/** What may be kept, by what is said of it. Nothing else is ever written down or read back. */
const MAY: Readonly<Record<What, (about: string, value: string) => boolean>> = {
  name: (about, value) => inList(PETS, about) && /^\p{Lu}\p{Ll}{1,14}$/u.test(value),
  has: (about, value) => inList(PETS, about) && !value,
  likes: (about, value) => both(about, liked) && !value,
  hates: (about, value) => both(about, liked) && !value,
  learns: (about, value) => active(about) && !value,
  plays: (about, value) => active(about) && !value,
  makes: (about, value) => made(about) && !value,
  soon: (about, value) => {
    const [head, sort, more] = about.split(' ').reverse();
    const event = about === 'first day' || inList(TRIALS, head!) || inList(OUTINGS, head!);
    return event && !more && (!sort || SORTS.has(sort) || about === 'first day') && /^\d{5}$/.test(value);
  },
};
const sound = ({ what, about, is }: Note) => Object.hasOwn(MAY, what) && MAY[what](about, is);

/** Whether a saved page holds notes as this file writes them. */
export const validNotes = (value: unknown): value is Note[] =>
  Array.isArray(value) &&
  value.length <= MOST &&
  (value as Note[]).every(
    (note) =>
      note &&
      typeof note === 'object' &&
      typeof note.about === 'string' &&
      typeof note.is === 'string' &&
      Number.isSafeInteger(note.at) &&
      (note.raised === undefined || Number.isSafeInteger(note.raised)) &&
      Object.keys(note).every((key) => /^(?:about|what|is|at|raised)$/.test(key)) &&
      sound(note),
  );

/** Nothing said in play or in doubt is a fact about them, and nothing is kept of a line that may be too near. */
const IDLE =
  /\b(?:if|(?:i|we) wish|imagine|pretend\w*|would|could|might|maybe|joking|kidding|lied|dream\w*|told|said)\b/;
const NEAR = pattern`\b(?:hospital|surgery|scan|biopsy|therap\w+|rehab|court|custody|police|visa|citizenship
  |immigration|church|mosque|temple|synagogue|pregnan\w+|funeral|divorce|diagnos\w+|medic\w+|drugs?)\b`;
/** What is over, and what is somebody else's. */
const OVER = /\b(?:had|was|were|used to|did|took|went|lost|won|finished|over|yesterday|last|ago|childhood|first pet)\b/;
const THEIRS = /\b(?:his|her|their|he|she|they)\b/;
/** A pet that died, was given away or is very ill is not asked after again. */
const GONE = pattern`\b(?:died|dead|dies|dying|passed(?: away)?|buried|put (?:\w+ ){1,3}(?:down|to sleep)|ran away
  |missing|rehomed|gave (?:\w+ ){1,3}away|lost (?:my|our|him|her|them|it)|goodbye|ashes|grave|cancer|tumou?r|lump)\b`;

const OF_PET = String.raw`(?:new|old|little|big|other|poor|stupid|lovely|sweet|black|white|rescue|baby|two|three|\d+)`;
const A_PET = `((?:${[...PETS].join('|')})(?:e?s)?)`;
const MY_PET = new RegExp(String.raw`\b(?:my|our) (?:${OF_PET} )*${A_PET}\b`);
const HAVE_PET = new RegExp(
  String.raw`\b(?:i|we) (?:\w+ )?(?:have|got|adopted|bought|rescued|keep) ` +
    String.raw`(?:(?:a|an|another|one|some|four|five|six) )?(?:(?:${OF_PET}|golden|german) )*${A_PET}\b`,
);
/** They are away from it, or it is gone: no time to begin with it. */
const MISSES = /\b(?:miss|missed|missing) (?:my|our|him|her)\b/;
/** The player's own pet that a line names, by its kind. */
const petIn = ({ clean }: Heard) => {
  const line = clean.toLowerCase();
  return (MY_PET.exec(line) ?? HAVE_PET.exec(line))?.[1];
};

/** What may stand between "I" and the verb and leave it a fact of theirs: "I look like a potato" is none. */
const GAP = String.raw`((?:(?:do|not|never|hardly|really|just|also|still|absolutely|always|actually|quite|even|secretly
  |so|kind|of|sort|am|are|have|been|currently|now|finally|slowly|started|trying|to|mostly|sometimes|often) )*?)`;
const does = (verbs: string) => new RegExp(String.raw`\b(?:i|we) ${GAP.replace(/\n\s*/g, '')}(?:${verbs})\b`, 'g');
/** What they like, learn, play and make: how it is said, what that says of them, and of what. */
const DOES: readonly (readonly [RegExp, What, (word: string) => boolean])[] = [
  [does('love|like|adore|enjoy'), 'likes', liked],
  [does("hate|dislike|can ?not stand|can't stand"), 'hates', liked],
  [/\bmy ()favou?rite (?:\w+ ){1,2}?is\b/g, 'likes', liked],
  [does('learning|learn|practicing|practice|practise'), 'learns', active],
  [does('play'), 'plays', active],
  [
    does('building|making|writing|painting|restoring|sewing|knitting|carving|designing|recording|digging|coding'),
    'makes',
    made,
  ],
];
const NOT = /\b(?:not|never|hardly)\b/;
/** Where what somebody likes or makes ends, and something else is said. */
const ENDS = /\b(?:but|and|because|so|when|while|or|than|with)\b|[.,!?;:]/;
/** What may stand before the thing itself: "my favorite is a good strong coffee". */
const LEADS = set(
  'a an the some my all most any good old hot cold fresh spicy sweet strong black dark plain real proper very really ' +
    'homemade crispy fried eating drinking playing doing watching cooking baking making listening going to eat drink ' +
    'play do watch cook bake make listen go for how new little big small wooden own first',
);
/** What may follow something somebody does: "running in with the sword" is not the sport. */
const ALONE = /^(?:$|a lot|too|again|every|at night|on|in the (?:morning|evening|rain|park|woods|snow|sun))/;

/** The thing of a kind that the next words name, as it was said, with a word of its kind beside it. */
function named(rest: string, fits: (word: string) => boolean): string | undefined {
  const words = rest.split(ENDS, 1)[0]!.trim().split(/\s+/);
  const from = words.findIndex((word) => !LEADS.has(word) || (fits(word) && !/^(?:how|go)$/.test(word)));
  const [first, second, ...others] = from < 0 ? [] : words.slice(from);
  if (!first || !fits(first) || words.some(isGameWord)) return undefined;
  if (second && fits === liked && fits(second)) return `${first} ${second}`;
  return first.endsWith('ing') && !ALONE.test([second, ...others].join(' ').trim()) ? undefined : first;
}

/** Which day a line says something is, counted from the first of 1970. */
function dayIn(line: string, { entities }: Heard, now: number): number | undefined {
  const today = Math.floor(now / DAY);
  const weekday = new Date(now).getUTCDay();
  if (/\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(line)) return today;
  if (/\btomorrow\b/.test(line)) return today + 1;
  const day = WEEK.findIndex((name) => new RegExp(String.raw`\b(?<!last )${name}\b`).test(line));
  if (day >= 0) {
    const left = (day - weekday + 7) % 7 || 7;
    // To most people "next friday" is not the one of this week.
    return today + left + (line.includes(`next ${WEEK[day]}`) && left + ((weekday + 6) % 7) < 7 ? 7 : 0);
  }
  if (/\b(?:this|the) weekend\b/.test(line)) return today + ((7 - weekday) % 7 || 7);
  const span = entities.find(({ kind }) => kind === 'span');
  if (span?.value && /\bin\b/.test(line) && /^(?:day|week)$/.test(span.unit ?? ''))
    return today + Math.round(span.value * (span.unit === 'week' ? 7 : 1));
  return /\bnext week\b/.test(line) ? today + 10 : undefined;
}

const FIRST_DAY = /\bfirst day\b|\bstart(?:ing)? (?:\w+ ){0,3}?(?:job|school|college|university|uni|course)\b/;
/** What they have coming up: an exam, a match, a concert, a move, a first day. */
function eventIn(line: string, heard: Heard, now: number): { about: string; day: number } | undefined {
  if (OVER.test(line) || (THEIRS.test(line) && !/\b(?:i|my|our|we)\b/.test(line))) return undefined;
  if (heard.entities.some(({ kind, of }) => kind === 'person' && of === 'you')) return undefined;
  const day = dayIn(line, heard, now);
  if (day === undefined) return undefined;
  // "I gave the talk today": what is told of today is mostly over.
  if (day === Math.floor(now / DAY) && heard.clauses.some(({ when }) => when === 'past')) return undefined;
  if (FIRST_DAY.test(line)) return { about: 'first day', day };
  if (/\bmoving (?:house|out|flat|flats|apartment|in)\b/.test(line)) return { about: 'move', day };
  if (/\bflying (?:to|out|home)\b|\broad trip\b/.test(line)) return { about: 'trip', day };
  if (/\b(?:on|my|our) (?:holiday|vacation)\b/.test(line)) return { about: 'holiday', day };
  const words = line.match(/[a-z']+/g) ?? [];
  const spot = words.findIndex(
    (word, place) =>
      (inList(TRIALS, word) || inList(OUTINGS, word)) &&
      // "to test it" and "a holiday in my country" are nothing that waits for them.
      !/^(?:to|will|can|i|we|you)$/.test(words[place - 1] ?? '') &&
      !/^(?:holidays?|move)$/.test(word),
  );
  if (spot < 0) return undefined;
  const near = words.slice(Math.max(0, spot - 3), spot);
  // Somebody else's match is only watched, and the third trip to the shop today is no outing.
  if (
    inList(WATCHED, words[spot]!) &&
    near.includes('the') &&
    !/\b(?:playing|running|we play|i play|am in)\b/.test(line)
  )
    return undefined;
  if (inList(OUTINGS, words[spot]!) && day === Math.floor(now / DAY) && !/\btonight|later|evening\b/.test(line))
    return undefined;
  const sort = words[spot - 1]?.replace(/^driver'?s?$/, 'driving');
  return { about: sort && SORTS.has(sort) ? `${sort} ${words[spot]}` : words[spot]!, day };
}

/** The name they give when they have just been asked for it: "What's he called?" and then "biscuit". */
function nameGiven({ heard, past }: Pick<Moment, 'heard' | 'past'>): string | undefined {
  const last = past.at(-1);
  if (last?.by !== 'me' || !/\b(?:name|called)\b.*\?/.test(last.text)) return undefined;
  const words = heard.words.filter(({ tag }) => tag !== 'mark');
  const name = words.at(-1);
  if (!name || words.length > 3 || !/^(?:noun|name|adjective)$/.test(name.tag)) return undefined;
  return capital(name.raw.toLowerCase());
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What one line tells of the player that may be kept. */
export function notesOf({ heard, past, ask }: Pick<Moment, 'heard' | 'past' | 'ask'>): Note[] {
  const line = heard.clean.toLowerCase();
  if (IDLE.test(line) || NEAR.test(line) || heard.questions.length) return [];
  const { now } = ask.scene;
  const found: Note[] = [];
  const keep = (what: What, about: string, value = '') => found.push({ about, what, is: value, at: now });

  if (!GONE.test(line) && !OVER.test(line) && !MISSES.test(line)) {
    const before = past.findLast(({ by }) => by === 'you')?.heard;
    const known = before && !GONE.test(before.clean.toLowerCase()) ? petIn(before) : undefined;
    const called = heard.entities.find((one) => one.kind === 'animal' && one.named)?.text;
    const name = called ?? nameGiven({ heard, past });
    const pet = petIn(heard) ?? (name ? known : undefined);
    if (pet && name) keep('name', singular(pet), name);
    else if (pet) keep('has', pet);
  }
  for (const [said, what, fits] of DOES)
    for (const match of line.matchAll(said)) {
      const about = named(line.slice(match.index + match[0].length), fits);
      const turned = NOT.test(match[1]!);
      if (!about || (turned && what !== 'likes')) continue;
      keep(turned ? 'hates' : what, about);
    }
  const event = eventIn(line, heard, now);
  if (event) keep('soon', event.about, String(event.day));
  return found.filter(sound);
}

const PET: ReadonlySet<What> = new Set(['name', 'has']);
const TASTE: ReadonlySet<What> = new Set(['likes', 'hates']);
const sameThing = (one: Note, other: Note) =>
  singular(one.about) === singular(other.about) &&
  (one.what === other.what || [PET, TASTE].some((kind) => kind.has(one.what) && kind.has(other.what)));

/** Whether a line speaks of what a note is about. */
function speaksOf(note: Note, { words }: Heard): boolean {
  const said = new Set(words.flatMap(({ word, lemma }) => [word, lemma]));
  if (note.what === 'name' && said.has(note.is.toLowerCase())) return true;
  return note.about.split(' ').some((word) => !SORTS.has(word) && (said.has(word) || said.has(singular(word))));
}

/** The pets a line says are gone. One that only says "she died" may mean any of them. */
function goneIn(old: readonly Note[], heard: Heard): ReadonlySet<Note> {
  const line = heard.clean.toLowerCase();
  if (!GONE.test(line)) return new Set();
  const pets = old.filter(({ what }) => PET.has(what));
  const meant = pets.filter((note) => speaksOf(note, heard));
  const whose = heard.entities.some(({ kind }) => kind === 'person');
  return new Set(meant.length || whose || !/\b(?:him|her|it|she|he|them)\b/.test(line) ? meant : pets);
}

/** Everything they keep of a player after a line: what it told them, what is over, and what they have just raised. */
export function keepNotes(moment: Pick<Moment, 'heard' | 'past' | 'ask'>, raised?: Note): readonly Note[] {
  const { heard, ask } = moment;
  const { now } = ask.scene;
  const today = Math.floor(now / DAY);
  const gone = goneIn(ask.listener.notes, heard);
  let kept = ask.listener.notes.filter((note) => !gone.has(note));
  for (const note of notesOf(moment)) {
    const same = kept.find((one) => sameThing(one, note));
    // That they have a dog says nothing new of the dog whose name is known.
    const better = same?.what === 'name' && note.what === 'has' ? { ...same, at: now } : note;
    kept = [{ ...better, ...(same?.raised && { raised: same.raised }) }, ...kept.filter((one) => one !== same)];
  }
  return kept
    .filter((note) => {
      const late = note.what === 'soon' ? today - Number(note.is) : 0;
      // Once it has been, it is over as soon as either of them speaks of it.
      return late <= 0 || (late <= LATE && note !== raised && !speaksOf(note, heard));
    })
    .map((note) => (note === raised ? { ...note, raised: now } : note))
    .slice(0, MOST);
}

/** What they ask of their own accord. */
const ASKS = {
  went: ['How did the {about} go?', 'You had that {about}. How did it go?', 'So, the {about}. How did it go?'],
  was: ['How was the {about}?', 'You had that {about}. Was it any good?', 'So how was the {about}?'],
  today: ["It's the {about} today, right? Ready?", "Isn't the {about} today?"],
  tomorrow: ['The {about} is tomorrow, right? Ready for it?', 'Big day tomorrow, with the {about}. Ready?'],
  name: ["How's {is}?", "How's {is} doing?", 'Is {is} behaving?'],
  has: ["How's the {about}?", 'Is the {about} behaving?'],
  many: ['How are the {about}?', 'Are the {about} behaving?'],
  makes: ["How's the {about} coming along?", 'Did you get any further with the {about}?'],
  learns: ["How's the {about} coming along?", 'Are you still at the {about}?'],
  plays: ['Have you had time for {about} lately?', 'Still playing {about}?'],
} as const;
const isMany = (word: string) => singular(word) !== word;
const aOf = (word: string) => (isMany(word) ? word : `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`);
const dayName = (day: number) => capital(WEEK[new Date(day * DAY).getUTCDay()]!);
/** What they say when they are asked. */
const TELLS: Readonly<Record<What, (note: Note) => string>> = {
  name: ({ about, is }) => `your ${about} is called ${is}`,
  has: ({ about }) => `you have ${aOf(about)}`,
  likes: ({ about }) => `you like ${about}`,
  hates: ({ about }) => `you can't stand ${about}`,
  learns: ({ about }) => `you're learning ${about}`,
  plays: ({ about }) => `you play ${about}`,
  makes: ({ about }) => `you're making ${aOf(about)}`,
  soon: ({ about, is }) => `you have ${aOf(about)} on ${dayName(Number(is))}`,
};

/** How they would bring up one note today, if there is a reason to. */
function asksOf({ what, about, is, at, raised = 0 }: Note, now: number): readonly string[] {
  if (what === 'likes' || what === 'hates') return [];
  if (what === 'soon') {
    const left = Number(is) - Math.floor(now / DAY);
    // A player's own day may end half a day after ours.
    if (now > (Number(is) + 1.5) * DAY) return ASKS[inList(OUTINGS, about.split(' ').at(-1)!) ? 'was' : 'went'];
    return raised ? [] : left === 0 ? ASKS.today : left === 1 ? ASKS.tomorrow : [];
  }
  // Nobody asks after something they were told of a minute ago.
  if (now - Math.max(raised, at) < RESTS * DAY) return [];
  return ASKS[what === 'has' && isMany(about) ? 'many' : what];
}
const filled = (text: string, { about, is }: Note) => text.replaceAll('{about}', about).replaceAll('{is}', is);

const GREETS = pattern`^hello\.(?:hi|morning|afternoon|evening|whatsup|there|back|longtime|meagain|lookwho|foundyou
  |justhi|hangout|finally|settled|howareyou|missedyou|sorrygone|youup)$`;
/** What is said where there is no more to say. */
const LULL = /^short\.(?:ok|cool|true|hmm|dunno|lol|get_it|i_know)$/;
/** The longest greeting that goes before what they ask. */
const GREETING = 30;
const ABOUT_ME = pattern`\bwhat (?:do|did|can|else do) you (?:\w+ )?(?:know|remember|recall) (?:about|of) me\b
  |\bdo you (?:know|remember) (?:anything|something|a thing) about me\b
  |\bwhat have (?:i|you) (?:told you|learned|got) about me\b`;
const REMEMBERS = /\b(?:remember|know|forget|forgot|forgotten|what|what's|which|who|who's|when|when's)\b/;
const sentence = (text: string) => `${capital(text)}.`;

/** What they say of their notes when they are asked for them. */
function asked({ heard, ask }: Moment): Offer[] {
  const kept = ask.listener.notes;
  const line = heard.clean.toLowerCase();
  const offer = (say: string, sure: number): Offer => ({ say, sure, mark: { move: 'notes.asked' } });
  if (ABOUT_ME.test(line)) {
    const told = kept.slice(0, 3).map((note) => TELLS[note.what](note));
    const last = told.at(-1);
    if (!last) return [];
    const list = told.length > 1 ? `${told.slice(0, -1).join(', ')}, and ${last}` : last;
    return [offer(`${sentence(list)} You told me yourself.`, 0.95), offer(`I know that ${list}.`, 0.95)];
  }
  if (!heard.questions.length || !REMEMBERS.test(line) || !/\b(?:my|i|our)\b/.test(line)) return [];
  const pet = /\bpets?\b/.test(line);
  const note = kept.find((one) => speaksOf(one, heard) || (pet && PET.has(one.what)));
  if (!note) return [];
  if (note.what === 'name' && /\b(?:name|call|called|who)\b/.test(line))
    return [offer(`${note.is}.`, 0.94), offer(`${note.is}. I kept that.`, 0.94)];
  const tell = sentence(TELLS[note.what](note));
  return /\bremember\b/.test(line) ? [offer(`I do. ${tell}`, 0.9)] : [offer(tell, 0.88)];
}

const spokenOf = (note: Note, heard: Heard, past: readonly HeardTurn[]) =>
  speaksOf(note, heard) || past.some((turn) => speaksOf(note, turn.heard));

/** A talk that only begins, or that has come to a stop, is the time to ask after something they were told before. */
export const notes: Part = (moment) => {
  const { ask, heard, reads, past } = moment;
  if (!ask.listener.notes.length) return [];
  const answers = asked(moment);
  if (answers.length || heard.questions.some(({ wants }) => wants !== 'how' && wants !== 'what')) return answers;
  const move = reads[0]?.move ?? '';
  const greets = past.length < 3 && GREETS.test(move);
  const stops = !greets && !heard.questions.length && LULL.test(move) && !past.at(-1)?.text.includes('?');
  if (!greets && !stops) return [];
  const due = ask.listener.notes
    .map((note) => ({ note, says: asksOf(note, ask.scene.now) }))
    .filter(({ note, says }) => says.length && !spokenOf(note, heard, past));
  // What has a day comes before what has none.
  const next = due.find(({ note }) => note.what === 'soon') ?? due[0];
  if (!next) return [];
  const hellos = greets ? greetingsOf(move) : [];
  const sure = greets ? (next.note.what === 'soon' ? 0.97 : 0.84) : 0.8;
  return next.says.map((say, index) => {
    const hello = hellos.length ? `${hellos[roll(ask.seed + index) % hellos.length]!} ` : '';
    return { say: hello + filled(say, next.note), sure, mark: { move: 'notes.asks' }, news: true, note: next.note };
  });
};

/** The short things they may say back to a greeting, which leave room for a question. */
const greetingsOf = (move: string) =>
  (MOVES.get(move)?.replies ?? [])
    .map(asReply)
    .filter(({ say, if: needs }) => say.length <= GREETING && !/[?{]/.test(say) && !needs?.length)
    .map(({ say }) => say);
