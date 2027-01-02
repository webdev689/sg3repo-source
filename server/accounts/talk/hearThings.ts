// The people, animals, things, food, places, events and pastimes a line speaks of without naming them: "my sister",
// "the old sofa", "a driving exam". A word counts only where it is used as that thing, and a word of many uses only
// where it is somebody's.
import { entity, LIVING, type Finding } from './hearFinding.ts';
import { ahead, ownerOf } from './hearNames.ts';
import { any, genderOf, isPlace, isWeak, kindOf, look, set } from './hearLexicon.ts';
import { BEING, OWNERS } from './hearTags.ts';
import type { Token } from './hearWords.ts';
import type { Kind } from './types.ts';

/** Things of two words whose second word alone is something else. */
const PAIRS: readonly (readonly [Kind, string])[] = [
  [
    'event',
    'cook off|driving test|driving exam|sleep over|baby shower|job interview|blood test|house warming|' +
      'night out|day off|school play|stag do',
  ],
  [
    'thing',
    'washing machine|coffee machine|sewing machine|group chat|toilet break|teddy bear|credit card|bus stop|' +
      'front door|bank account|alarm clock|phone call|vending machine|hot tub|hot water|power bank|fish tank|' +
      'sat nav|walking boot',
  ],
  [
    'food',
    'hot dog|hot dogs|ice cream|french fries|hot chocolate|fish and chips|mac and cheese|peanut butter|' +
      'sweet potato|green tea|sea bass|energy drink',
  ],
  [
    'place',
    'living room|dining room|waiting room|car park|parking lot|train station|bus station|living space|' +
      'spare room|new york|new zealand|los angeles|las vegas|san francisco|sri lanka|south africa|hong kong|' +
      'north carolina|south carolina|new orleans|san diego',
  ],
  ['animal', 'guinea pig|guinea pigs|guide dog|german shepherd|bearded dragon|stick insect|sea lion|polar bear'],
  ['activity', 'video games|board games|martial arts|rock climbing|night shift'],
];
const pairs = new Map(PAIRS.flatMap(([kind, list]) => list.split('|').map((words) => [words, kind] as const)));

/** Sayings that name nothing: their words are left out. */
const SAYINGS = any(
  /\b(?:on (?:the )?other hand|at hand|in hand|piece of cake|hands? down|heads? (?:up|down))\b/g,
  /\b(?:hit the (?:road|sack|hay)|on the road|out of the window|face (?:down|up)|under the weather)\b/,
  /\b(?:over the moon|on the fence|cats and dogs|end of the day|(?:hang|hold) on|by heart|in my head)\b/,
  /\b(?:out of hand|a hand|cold feet|off the table|on the table|of course|on the phone)\b/,
  /\b(?:in the same boat|a couch potato|down the drain|break a leg|pull(?:ing)? my leg|piss off)\b/,
  /\b(?:the elephant in the room|hold your horses|bug(?:s|ging)? (?:me|you|u)|rat (?:me|us|you) out)\b/,
  /\b(?:chicken out|dead duck|cry wolf|in the bag|up in the air|at the door|big fish|no rush)\b/,
  /\b(?:snowed under|behind the wheel|(?:the|a) clock|my back|got your back|keep an eye|on board)\b/,
  /\b(?:in the dark|in the cards?|make up|a light|light up|food for thought|for toffee)\b/,
  /\b(?:(?:my|our|your|his|her|their) backs?|(?:to|in|out of|off to) bed|leg(?:s|ged)? it)\b/,
  /\b(?:like a hair|by a hair|(?:at|behind) the wheel|big mouth|for ages)\b/,
);

/** Words for people anybody may be: only somebody when the line points at one. */
const ANYONE = set(
  'man guy dude person people boy girl woman lad bloke mate buddy bro fella chap chief kid folk player gamer human',
);
/** Called by it as by a name, with no "my" before it. */
const CALLED = set(
  'mum mom mother dad father mummy daddy mama papa pops gran grandma grandpa grandad granddad nan nana ' +
    'granny gramps auntie grandmother grandfather mommy',
);
/** Animals that are dinner too. */
const DUAL = set('chicken duck turkey fish lamb crab lobster goose salmon octopus snail rabbit shrimp');
const LESSONS = set('spanish french german italian japanese korean mandarin portuguese english russian arabic chinese');
const CREW = set('soldier medic recruit trooper gunner sharpshooter crew');
const SKIP = set(
  'same other such own only whole more most many few several some any all lot enough last next first second',
);

const determined = (token: Token | undefined) =>
  !!token &&
  (token.tag === 'article' ||
    token.tag === 'number' ||
    OWNERS.has(token.word) ||
    token.word.endsWith("'s") ||
    token.tag === 'name');

/** Whether an eating line has an animal in it as food. */
const eaten = (words: readonly Token[]) =>
  words.some(
    ({ lemma, word }) =>
      /^(?:eat|cook|dinner|lunch|roast|fry|bake|order|rice|soup|pizza|sauce|recipe|grill|supper|tasty|curry)$/.test(
        lemma,
      ) || word === 'fried',
  );

/** What kind of thing the noun at a place is here, or nothing. */
function kindAt(finding: Finding, spot: number, from: number): Kind | undefined {
  const { words } = finding;
  const token = words[spot]!;
  const before = words[from - 1];
  const described = from < spot;
  const plural = token.word !== token.lemma && token.word.endsWith('s');
  const owned = determined(before) || (before?.word === 'her' && spot === from);
  let kind = kindOf(token.word, token.lemma);
  if (!kind) return undefined;
  if (DUAL.has(token.lemma))
    kind = (eaten(words) && !OWNERS.has(before?.word ?? '')) || !(owned || plural) ? 'food' : 'animal';
  // "it came out like a brick" has no brick in it, and "a nice place" says nothing of where.
  if (before?.tag === 'article' && /^(?:like|as)$/.test(words[from - 2]?.word ?? '')) return undefined;
  if (token.lemma === 'place' && !OWNERS.has(before?.word ?? '')) return undefined;
  const into = before?.tag === 'article' && words[from - 2]?.tag === 'preposition';
  const lesson =
    kind === 'event' &&
    (kindOf(words[spot - 1]?.word ?? '') === 'activity' || LESSONS.has(words[spot - 1]?.word ?? ''));
  if (lesson) return kind;
  if ((isWeak(token.word) || isWeak(token.lemma)) && !(kind === 'place' && into && words[from - 2]!.word !== 'of')) {
    if (!OWNERS.has(before?.word ?? '') && !/^(?:a|an|the|this|that)$/.test(before?.word ?? '')) return undefined;
    if (kind !== 'animal' && kind !== 'person' && !OWNERS.has(before!.word) && !described) return undefined;
  }
  const opens = !before || before.tag === 'mark' || before.tag === 'joiner' || before.tag === 'shout';
  const next = words[spot + 1];
  const does = !!next && (next.tag === 'helper' || next.tag === 'verb');
  // "are you a person or a bot", "i am the manager": what somebody is, not somebody else.
  if (kind !== 'animal' && isSaidOfSomebody(words, from, kind === 'person')) return undefined;
  if (kind === 'person') {
    if (token.word.endsWith("'s") && ANYONE.has(token.lemma)) return undefined;
    if (CREW.has(token.lemma)) return owned || plural ? 'soldier' : undefined;
    if (ANYONE.has(token.lemma))
      return (before && /^(?:the|that|this|my|your|his|her|one)$/.test(before.word)) || (described && owned)
        ? kind
        : undefined;
    if (owned || CALLED.has(token.word) || (opens && does)) return kind;
    if (plural) return kind;
    return described && !opens ? kind : undefined;
  }
  if (kind === 'animal')
    return owned || plural || (opens && does) || described || before?.word === 'her' ? kind : undefined;
  if (kind === 'activity') {
    if (LESSONS.has(token.word)) {
      const taught = words
        .slice(Math.max(0, spot - 3), spot)
        .some(({ lemma }) => /^(?:learn|speak|study|teach|practice|understand)/.test(lemma));
      return taught || /^(?:exam|lesson|class|test|homework)$/.test(next?.lemma ?? '') ? kind : undefined;
    }
    if (!token.word.endsWith('ing')) return before && BEING.has(before.word) ? undefined : kind;
    const busy =
      /^(?:helper|noun|name|pronoun)$/.test(before?.tag ?? '') || /^(?:keep|kept|worth|same)$/.test(before?.word ?? '');
    const onward =
      /^(?:for|up|out|away|down|off|into|from|around|round|late|home|at|on|back)$/.test(next?.word ?? '') ||
      /^(?:noun|name|number|pronoun|article|adjective)$/.test(next?.tag ?? '');
    if (/^(?:go|goes|went|going)$/.test(before?.word ?? '')) return kind;
    return (busy && !OWNERS.has(before!.word)) || onward ? undefined : kind;
  }
  return kind;
}

/** "i am a", "she is the new": the words before a noun that say what somebody is. */
function isSaidOfSomebody(words: readonly Token[], from: number, person: boolean): boolean {
  let spot = from - 1;
  if (words[spot]?.tag === 'article' || words[spot]?.tag === 'not') spot--;
  while (/^(?:adverb|not)$/.test(words[spot]?.tag ?? '')) spot--;
  const who = person ? /^(?:i|you|we|he|she|they|this|that)$/ : /^(?:i|you|we|he|she)$/;
  if (words[spot]?.word === 'or')
    return words.slice(0, spot).some(({ word }, i) => BEING.has(word) && who.test(words[i + 1]?.word ?? ''));
  if (who.test(words[spot]?.word ?? '') && BEING.has(words[spot - 1]?.word ?? '')) return true;
  return (
    BEING.has(words[spot]?.word ?? '') &&
    (who.test(words[spot - 1]?.word ?? '') || (person && words[spot - 1]?.tag === 'name'))
  );
}

/** Where the words that describe a noun begin: "old" of "my old sofa", "driving" of "my driving exam". */
function opening({ words, taken }: Finding, spot: number, kind: Kind | undefined): number {
  let from = spot;
  while (from > 0 && spot - from < 3) {
    const token = words[from - 1]!;
    if (taken[from - 1] || SKIP.has(token.word) || token.word.endsWith("'s")) break;
    const noun =
      token.tag === 'noun' &&
      !(
        LIVING.has(kindOf(token.word, token.lemma)) &&
        (LIVING.has(kind) || !/^(?:dog|cat|baby|bird|fish)$/.test(token.word))
      );
    const doing =
      token.tag === 'verb' &&
      token.word.endsWith('ing') &&
      from - 1 > 0 &&
      (determined(words[from - 2]) || (words[from - 2]?.tag === 'preposition' && words[from - 2]!.word !== 'like'));
    if (token.tag !== 'adjective' && !noun && !doing) break;
    if (noun && token.word !== token.lemma && token.can !== 'n') break;
    if (noun && token.word.endsWith('ing') && !determined(words[from - 2])) break;
    from--;
  }
  // "is sick dog" has no dog that is described: a word after "is" says what somebody is.
  return from;
}

export function findThings(finding: Finding): void {
  const { words, taken } = finding;
  const line = words.map(({ word }) => word).join(' ');
  for (const { index, 0: saying } of line.matchAll(SAYINGS)) {
    const from = line.slice(0, index).split(' ').length - 1;
    for (let spot = from; spot < from + saying.split(' ').length; spot++) taken[spot] ??= true;
  }
  for (let spot = 0; spot < words.length; spot++) {
    const token = words[spot]!;
    if (taken[spot] || token.tag === 'mark') continue;
    const three = words
      .slice(spot, spot + 3)
      .map(({ word }) => word)
      .join(' ');
    const pair = pairs.get(three) ? three : `${token.word} ${words[spot + 1]?.word ?? ''}`;
    const paired = pairs.get(pair);
    if (paired) {
      const size = pair.split(' ').length;
      const from = opening(finding, spot, paired);
      const last = words[spot + size - 1]!;
      entity(finding, paired, from, spot + size, {
        head:
          pair.startsWith('driving') || paired === 'place' || paired === 'food'
            ? pair.startsWith('driving')
              ? last.lemma
              : pair
            : pair,
        ...(/^(?:new |los|las|san|sri|south|hong|north)/.test(pair) ? { named: true } : {}),
        ...ownerOf(words[from - 1]),
      });
      spot += size - 1;
      continue;
    }
    if (isPlace(token.word) && token.tag !== 'verb') {
      token.tag = 'name';
      entity(finding, 'place', spot, spot + 1, { head: token.word, named: true });
      continue;
    }
    if (token.tag !== 'noun' && !(token.tag === 'verb' && kindOf(token.word) === 'activity')) continue;
    const after = words[spot + 1];
    if (
      after?.tag === 'noun' &&
      !taken[spot + 1] &&
      (kindOf(after.word, after.lemma) || after.word === 'place') &&
      token.word === token.lemma
    )
      continue;
    // "dog food" and "a school thing" are about neither dogs nor schools.
    if (after?.tag === 'noun' && !taken[spot + 1] && look(after.word)?.can === 'n' && token.word === token.lemma)
      continue;
    if (kindOf(token.word) === 'activity' && kindOf(after?.word ?? '') === 'event') continue;
    // "a noodle place", "my flower shop".
    const modified =
      token.lemma === 'place' &&
      words[spot - 1]?.tag === 'noun' &&
      !words[spot - 1]!.can.includes('a') &&
      !taken[spot - 1];
    const from =
      after?.tag === 'noun' && !taken[spot + 1] ? spot : opening(finding, spot, kindOf(token.word, token.lemma));
    const kind = modified ? 'place' : kindAt(finding, spot, from);
    if (!kind) continue;
    const gender = kind === 'person' ? genderOf(token.word.replace(/'s$/, '')) : undefined;
    const plural = token.word !== token.lemma && /[sn]$/.test(token.word) && !token.word.endsWith("'s");
    entity(finding, kind, from, spot + 1, {
      head: token.lemma,
      ...(plural && LIVING.has(kind) ? { pronoun: 'they' } : gender && gender !== 'they' ? { pronoun: gender } : {}),
      ...ownerOf(ahead(words, from)),
    });
  }
}

/** Ties "she", "he" and "it" to who or what the line named before them, and each thing to whoever has it. */
export function tie({ words, entities }: Finding): void {
  const said: ReadonlyMap<string, 'she' | 'he' | 'it'> = new Map([
    ['she', 'she'],
    ['her', 'she'],
    ['hers', 'she'],
    ['he', 'he'],
    ['him', 'he'],
    ['his', 'he'],
    ['it', 'it'],
    ['its', 'it'],
  ]);
  const before = (spot: number, pronoun: string) => {
    const near = entities.filter(
      (one) =>
        one.to <= spot &&
        LIVING.has(one.kind) &&
        (one.pronoun === undefined || one.pronoun === pronoun) &&
        !(pronoun === 'it' && one.kind !== 'animal'),
    );
    return near.findLast(({ named }) => named) && near.findLast(({ pronoun: own }) => own === pronoun)
      ? near.findLast(({ pronoun: own }) => own === pronoun)
      : near.at(-1);
  };
  words.forEach(({ word }, spot) => {
    const pronoun = said.get(word);
    const one = pronoun && before(spot, pronoun);
    // "vet can see her": whoever does it is not whom it is done to.
    const done =
      word === 'him' || (word === 'her' && words[spot + 1]?.tag !== 'noun' && words[spot + 1]?.tag !== 'adjective');
    const same = one && !words.slice(one.to, spot).some(({ tag }) => tag === 'mark' || tag === 'joiner');
    if (one && !(done && same)) one.pronoun ??= pronoun;
  });
  for (const one of entities) {
    const owner = words[one.from - 1];
    if (one.of || !owner) continue;
    const named = entities.find((other) => other !== one && other.to === one.from && owner.word.endsWith("'s"));
    if (named) one.of = named.named ? named.text : named.head;
    const pronoun = /^(?:his|her)$/.test(owner.word) ? said.get(owner.word) : undefined;
    const whose = pronoun && before(one.from - 1, pronoun);
    if (whose) one.of = whose.named ? whose.text : whose.head;
  }
}
