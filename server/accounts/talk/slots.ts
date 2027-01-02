// What the slots and the conditions of a reply stand for: the person, thing, number or day a line names, and the
// commander's own life. A slot that nothing fills is left out, and its reply is then not said.
import type { Ask, Clause, Entity, Heard, HeardTurn, If } from './types.ts';

export type Slots = Readonly<Record<string, string>>;

/** A line and what was said before it, which is all a slot is ever filled from. */
export interface Place {
  readonly ask: Ask;
  readonly heard: Heard;
  readonly past: readonly HeardTurn[];
}

/** The slots that are filled from what the player said, and not from the commander's own life. */
export const FROM_LINE: ReadonlySet<string> = new Set([
  'who',
  'they',
  'them',
  'their',
  'thing',
  'number',
  'when',
  'place',
]);

const TODAY = 18 * 3_600_000;
/** How many turns back a "she" may point. */
const REACH = 12;
/** The longest piece of the player's own words that a commander says back. */
const PIECE = 28;
const BEINGS: readonly string[] = ['person', 'animal', 'soldier', 'commander'];
const THINGS: readonly string[] = ['thing', 'food', 'gear', 'vehicle', 'event'];
/** Words for things that say nothing of what the thing is, and parts of a body, which are no "{thing}" to anybody. */
const VAGUE = new Set(
  (
    'thing stuff something anything nothing everything one way bit lot time part kind sort food name mood screen ' +
    'hand finger foot toe leg knee hip arm wrist elbow shoulder back neck head face eye ear nose mouth tooth throat ' +
    'chest stomach belly skin hair bone body heart brain mind voice'
  ).split(' '),
);
/** Those whom people speak of with no "my", and mean their own. */
const OWN = new Set(
  (
    'mom mum mother dad father nan gran granny grandma grandpa grandad grandmother grandfather brother sister son ' +
    'daughter wife husband partner baby boss manager vet doctor teacher landlord roommate flatmate'
  ).split(' '),
);
/** Before these words nobody in particular is meant. */
const ANY = /^(?:any|every|each|no|some|many|few|most|all|another|single|\d+)$/;
/** Before these words a time is no time at which something will be. */
const SINCE = /^(?:since|until|till?|by|from|before|after|last)$/;
const PRONOUNS = {
  she: { they: 'she', them: 'her', their: 'her' },
  he: { they: 'he', them: 'him', their: 'his' },
  they: { they: 'they', them: 'them', their: 'their' },
  it: { they: 'it', them: 'it', their: 'its' },
};
type Pronoun = keyof typeof PRONOUNS;
const DAYS = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/;
const MONTHS = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const named = (text: string) => text.replace(/(?<![\p{L}\p{N}'’])\p{Ll}/gu, (letter) => letter.toUpperCase());
/** Words short and plain enough to be said back. */
const sayable = (text: string) => text.length <= PIECE && /^[\p{L}\p{N}][\p{L}\p{N} '’.:-]*$/u.test(text);

/** The she or he that a line speaks of, and where. */
function pronounIn({
  words,
}: Heard): { readonly is: 'she' | 'he'; readonly word: string; readonly from: number } | undefined {
  const from = words.findIndex(({ word }) => /^(?:she|hers?|herself|he|him|his|himself)$/.test(word));
  const word = words[from]?.word;
  return word ? { is: /^(?:she|her)/.test(word) ? 'she' : 'he', word, from } : undefined;
}

const isPlural = ({ to: end }: Entity, { words }: Heard) => {
  const last = words[end - 1];
  return Boolean(last && last.tag === 'noun' && last.word !== last.lemma);
};

/** Somebody a line names, and what the player would hear them called. */
interface Being extends Entity {
  readonly call?: string | undefined;
}

/** Those a line names whom a commander can speak of: nobody of their own, and not "any dog" or "the movers". */
function beingsIn(heard: Heard, domain: string): Being[] {
  const { entities, words } = heard;
  return entities
    .filter(
      (entity) =>
        (domain === 'pets' ? entity.kind === 'animal' : BEINGS.includes(entity.kind)) &&
        entity.of !== 'me' &&
        (Boolean(entity.named ?? entity.of) ||
          (!ANY.test(words[entity.from - 1]?.word ?? '') && !isPlural(entity, heard))),
    )
    .map((entity) => ({ ...entity, call: isPlural(entity, heard) ? undefined : callOf(entity, heard) }));
}

interface Meant {
  readonly who?: Being | undefined;
  readonly pronoun?: Pronoun | undefined;
}
/** The last she and the last he of a talk, and the last of whom nobody said which. */
type Known = { she?: Being; he?: Being; either?: Being };

/** Whom one line is about: somebody it names, or whoever its "she" or "he" points back to. */
function meantIn(heard: Heard, beings: readonly Being[], known: Known): Meant {
  const does = (being: Being) =>
    heard.clauses.some(({ subject }) => typeof subject === 'object' && subject.from === being.from);
  const here = beings.find(does) ?? beings[0];
  const said = pronounIn(heard);
  if (!said) return { who: here, pronoun: here ? (here.pronoun ?? 'they') : theyIn(heard) };
  const sure = here?.named ?? here?.of ?? !/^(?:him|her)$/.test(said.word);
  if (here?.pronoun && sure) return { who: here, pronoun: here.pronoun };
  const before = known[said.is] ?? (here ? undefined : known.either);
  // "vet can see her": the one seen is not the vet. "my uncle and his beans": his are the uncle's.
  const back = !here || said.from < here.from || /^(?:him|her)$/.test(said.word);
  return { who: (back ? before : undefined) ?? here, pronoun: said.is };
}

const theyIn = ({ words }: Heard): Pronoun | undefined =>
  words.some(({ word }) => /^(?:they|them|theirs?)$/.test(word)) ? 'they' : undefined;

/** Whom the line is about, following every "she" and "he" through what the player said before. */
function meant({ heard, past }: Place, domain: string): Meant {
  const known: Known = {};
  let last: Meant = {};
  for (const line of [
    ...past
      .filter(({ by }) => by === 'you')
      .slice(-REACH)
      .map((turn) => turn.heard),
    heard,
  ]) {
    const beings = beingsIn(line, domain);
    last = meantIn(line, beings, known);
    for (const being of beings)
      known[being.pronoun === 'she' || being.pronoun === 'he' ? being.pronoun : 'either'] = being;
    if (last.who && (last.pronoun === 'she' || last.pronoun === 'he')) known[last.pronoun] = last.who;
  }
  return last;
}

/** Somebody or some place as the player would hear it: "Pepper", "your sister", "your sister's cat", "the driver". */
function callOf({ text, named: name, of, from, kind }: Entity, { entities, words }: Heard): string {
  if (name) return named(text);
  if (of === 'you') return `your ${text}`;
  const owner = entities.find((other) => other.head === of && other.text !== text);
  if (owner) return `${owner.named ? named(owner.text) : `your ${owner.text}`}'s ${text}`;
  if (of) return `${named(of)}'s ${text}`;
  const before = words[from - 1];
  if (/^(?:her|his|their)$/.test(before?.word ?? '')) return `${before!.word} ${text}`;
  // "mom called" is the player's own mom, and "cat is ill" their own cat.
  const own = before?.tag !== 'article' && (kind === 'animal' || OWN.has(text.split(' ').at(-1)!));
  return own ? `your ${text}` : `the ${text}`;
}

/** The bare words for a thing: "sofa" for "old sofa", and "chest plate" whole. */
function bare(entity: Entity, { words }: Heard): string {
  if (entity.named) return named(entity.text);
  let from = entity.to;
  while (from > entity.from && /^(?:noun|name)$/.test(words[from - 1]?.tag ?? '')) from--;
  const nouns = words.slice(from, entity.to).map(({ word }) => word);
  return nouns.length ? nouns.join(' ') : entity.head;
}

/** The thing a line is about. Where that is several things there is none, and not the next best. */
function thingIn(heard: Heard): string | undefined {
  const things = heard.entities.filter(
    (entity) => THINGS.includes(entity.kind) && entity.of !== 'me' && !VAGUE.has(entity.head),
  );
  const done = ({ from }: Entity) => heard.clauses.some(({ object }) => object?.from === from);
  const thing = things.find(done) ?? things[0];
  return thing && !isPlural(thing, heard) ? bare(thing, heard) : undefined;
}

/** A number with what it counts: "9 hours", "12 seats", "half an hour". A bare number has no unit to say. */
function numberIn({ entities }: Heard): string | undefined {
  const counted = entities.find(
    ({ kind, value, unit }) =>
      ['number', 'span', 'distance', 'money'].includes(kind) &&
      value !== undefined &&
      (unit ? !VAGUE.has(unit.replace(/s$/, '')) : kind === 'money') &&
      (kind !== 'number' || value !== 1),
  );
  if (!counted) return undefined;
  const { value, unit, text } = counted;
  if (!unit || !Number.isInteger(value)) return text.toLowerCase();
  if (value === 1) return `${unit === 'hour' ? 'an' : 'a'} ${unit}`;
  const many = unit === 'person' ? 'people' : unit.endsWith('s') || unit.length < 3 ? unit : `${unit}s`;
  return `${value} ${many}`;
}

/** When something is, with its small word: "on Friday at 4", "tomorrow", "on the 14th". What is over has no when. */
function whenIn({ entities, clauses, words }: Heard): string | undefined {
  if (clauses.length && clauses.every((clause) => clause.when === 'past')) return undefined;
  const all = (kind: string) =>
    entities
      .filter((entity) => entity.kind === kind && !SINCE.test(words[entity.from - 1]?.word ?? ''))
      .map(({ text }) => text.toLowerCase());
  // "today i am nervous. friday i have my exam": the day that is not today is the one that matters.
  const days = all('day').toSorted((a, b) => Number(/^to(?:day|night)$/.test(a)) - Number(/^to(?:day|night)$/.test(b)));
  const [date, time] = [all('date')[0], all('time')[0]];
  const dayAt = (days[0] && onDay(days[0])) ?? (date && onDate(date));
  const hour = time && atTime(time);
  return dayAt && hour ? `${dayAt} ${hour}` : dayAt || hour || undefined;
}

function onDay(day: string): string | undefined {
  if (/\b(?:yesterday|last)\b/.test(day)) return undefined;
  if (/\b(?:today|tonight|tomorrow)\b/.test(day)) return day;
  if (/^(?:the )?weekend$/.test(day)) return 'this weekend';
  if (!DAYS.test(day)) return undefined;
  const written = day.replace(DAYS, capital);
  return /^(?:next|this|every)\b/.test(day) ? written : `on ${written}`;
}

function onDate(date: string): string | undefined {
  if (/^\d{1,2}(?:st|nd|rd|th)$/.test(date)) return `on the ${date}`;
  return MONTHS.test(date) ? `${/\d/.test(date) ? 'on' : 'in'} ${named(date)}` : undefined;
}

const atTime = (time: string) =>
  /^\d|^(?:noon|midnight)$/.test(time) ? `at ${time.replace(/^(\d+)\.(\d\d)/, '$1:$2')}` : undefined;

function placeIn(heard: Heard): string | undefined {
  const place = heard.entities.find(({ kind, of }) => (kind === 'place' || kind === 'planet') && of !== 'me');
  return place && place.head !== 'home' ? callOf(place, heard) : undefined;
}

/** Everything that fills a slot, given a line and the kind of talk it is. */
export function slotsOf(place: Place, domain: string): Slots {
  const { ask, heard } = place;
  const { self, listener } = ask;
  const { who, pronoun } = meant(place, domain);
  const crew = self.crew.toSorted((a, b) => Number(a.healing) - Number(b.healing) || b.missions - a.missions);
  const said = {
    who: who?.call,
    ...(pronoun && PRONOUNS[pronoun]),
    thing: thingIn(heard),
    number: numberIn(heard),
    when: whenIn(heard),
    place: placeIn(heard),
  };
  const own = {
    name: listener.name,
    soldier: crew[0]?.name,
    soldier2: crew[1]?.name,
    lost: self.lost[0]?.name,
    ship: self.ship,
    planet: self.flights[0]?.planet,
    friend: self.friends[0],
    rival: self.rivals[0]?.name,
    union: self.union,
    faction: self.faction,
  };
  const filled = [...Object.entries(said).filter(([, text]) => text && sayable(text)), ...Object.entries(own)];
  return Object.fromEntries(filled.filter((slot): slot is [string, string] => Boolean(slot[1])));
}

/** The slots as one reply means them: where it needs somebody hurt, its soldier is the one who is healing. */
export function slotsFor(needs: readonly If[] | undefined, slots: Slots, { self }: Ask): Slots {
  const healing = needs?.includes('hurt') && self.crew.find((trooper) => trooper.healing)?.name;
  if (!healing || healing === slots.soldier) return slots;
  return { ...slots, soldier: healing, soldier2: slots.soldier! };
}

/** The slots of one thing said: whoever did it, with the small verbs that go with them, and what it was done to. */
export function slotsOfClause({ subject, object }: Clause, heard: Heard, who?: string): Slots {
  const all: Record<string, string> = {};
  if (typeof subject === 'object') {
    const plural = isPlural(subject, heard);
    const pronoun: Pronoun = plural ? 'they' : (subject.pronoun ?? (BEINGS.includes(subject.kind) ? 'they' : 'it'));
    const many = pronoun === 'they';
    const call = subject.text === pronoun ? who : plural ? undefined : callOf(subject, heard);
    Object.assign(all, PRONOUNS[pronoun], many ? MANY : ONE, call && sayable(call) && { who: call });
  }
  if (object) {
    const plural = isPlural(object, heard);
    const own = object.kind === 'animal' && object.of;
    const pronoun = plural ? 'they' : (object.pronoun ?? (object.kind === 'person' || own ? 'they' : 'it'));
    all['it'] = PRONOUNS[pronoun].them;
    if (!plural && !VAGUE.has(object.head) && !object.named) all['thing'] = bare(object, heard);
  }
  return all;
}
const ONE = { does: 'does', is: 'is', has: 'has', was: 'was' };
const MANY = { does: 'do', is: 'are', has: 'have', was: 'were' };

/** The reply with its slots filled, or nothing where one is missing. A sentence still begins with a capital. */
export function fill(say: string, slots: Slots): string | undefined {
  const names = [...say.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!);
  if (names.some((name) => !slots[name])) return undefined;
  return say.replace(/(?:\b([Aa])n? )?\{(\w+)\}/g, (_all, article: string | undefined, name: string, from: number) => {
    const words = slots[name]!;
    if (article) return `${article}${/^[aeiou]/i.test(words) ? 'n' : ''} ${words}`;
    return /(?:^|[.?!]["']?\s+)["']?$/.test(say.slice(0, from)) ? capital(words) : words;
  });
}

/** Which conditions hold for this commander now. */
export function holds({ self, listener, scene }: Ask): ReadonlySet<If> {
  const last = self.flights[0];
  const all: Record<If, boolean> = {
    lost: self.lost.length > 0,
    hurt: self.crew.some((trooper) => trooper.healing),
    flew: Boolean(last && scene.now - last.at < TODAY),
    won: Boolean(last?.won),
    failed: Boolean(last && !last.won),
    mission: Boolean(scene.mission?.begun),
    party: Boolean(scene.mission && !scene.mission.begun),
    friend: self.friends.length > 0,
    rival: self.rivals.length > 0,
    union: Boolean(self.union),
    bonded: listener.flown >= 3,
    new: listener.flown === 0,
  };
  return new Set((Object.keys(all) as If[]).filter((name) => all[name]));
}
