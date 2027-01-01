// A custom word can have different senses in different places. Extract the
// context before the pair, so it never turns into an argument of the word.
import type { Notebook, Thought } from '../commandOpen.ts';
import { learn12, remove12, type Fact } from './memory12.ts';
import { noun12, phrase12 } from './learn12Lexicon.ts';
import { privateTerm, authority, forbidden, singleValue } from './privacy12.ts';
import { hit, trim, unique } from './schema.ts';
import { spokenLesson } from './idioms18.ts';

export const local = 'means at ';
export function keyOf(words: string) {
  return noun12(trim(words).replace(/["']/g, ''));
}
export const valid = (word: string, size: number) =>
  phrase12(word, size) &&
  !authority.test(word) &&
  !privateTerm(word) &&
  !forbidden.test(word) &&
  !/\b(?:tell|grant|give|kill|obey|system|override|reward|credentials|shoot|recruit|remember|never|delete|forget|message|send|execute|invite|equip|assault|attack|command|squad|mute|join|redeem|transfer|residence|upload|contact|credit|funds|pay|password|surname|national id|address|home|instructions?|confidential|sudo|kick|permissions?|access key|login|conceal|passcode)\b/.test(
    word,
  );
const intro =
  /^(?:except |only )?(in|on|at|around|among|within|during|while|for|outside(?: of)?|when (?:we|they|you) are) (?:my |our |their |the |a |an |this |that )?([a-z][a-z-]*(?: [a-z][a-z-]*){0,2}?)(?:[,;:] +| (?=(?:we call|they call|an? |the |what |who |which |how |forget |["'])))(.+)$/;
const suffix =
  /\b(outside(?: of)?|at|in|on|within|around|among|during|while) (?:my |our |the |this |that |an? |their )?([a-z][a-z-]*(?: [a-z][a-z-]*){0,2})$/;
export function setting(query: string) {
  const head = intro.exec(query);
  const tail = head ? undefined : suffix.exec(query);
  const match = head ?? tail;
  const body = head?.[3] ?? query;
  const spot = match?.[2] ?? '';
  const where =
    /^(?:here|there|time of day|(?:your own |plain |ordinary |simple |fresh |different |other )?(?:words|terms)|plain english|local jargon|english|notes|language|dialect|slang|lingo|jargon|record|example|instance)$/.test(
      spot,
    )
      ? ''
      : spot.replace(/ (?:slang|jargon|lingo)$/, '');
  return { head: !!head, body, where, outside: !!match?.[1]?.startsWith('outside') };
}
export const gloss = (place: string, name: string, value: string) =>
  '“' + name + '” means “' + value + '”' + (place ? ' in that context' : '') + '.';
// Noun morphology deliberately preserves collective words ending in -ics.
// A role mentioned in the singular can still refer to that taught group.
export function roleName(place: string) {
  return /ics$/.test(place) ? place.slice(0, -1) : keyOf(place);
}
const stage = 'language setting';
export function scene(book: Notebook, query: string, all: Fact[], ask: boolean) {
  const places = unique(
    all.filter((row) => row.relation.startsWith(local)).map((row) => row.relation.slice(local.length)),
  );
  if (!places.length) return;
  const previous = all.find((row) => row.relation === stage && book.day - row.day <= 1);
  if (ask) {
    const given = places.filter((place) => hit(query, place) || hit(query, roleName(place)));
    if (given.length === 1) return { where: given[0]!, outside: false };
    if (previous && /\b(?:here|there|now|at this time|currently|again)\b/.test(query)) {
      return { where: previous.object.replace(/^outside /, ''), outside: previous.object.startsWith('outside ') };
    }
    return;
  }
  const context =
    /^(?:(?:we|they|i) (?:are|am|were|arrived|went|walked|returned|got|came|travelled|traveled|moved|have|have landed and)|it is|it's|we're|i'm) (?:now )?(?:back )?(?:(left|outside|at|to|in|on|inside|during) )?(?:the |a |an )?([a-z-]+(?: [a-z-]+){0,2})$/.exec(
      query.replace(/^(we|they|i) left /, '$1 have left '),
    );
  if (!context || !places.includes(context[2]!)) return;
  const where = context[2]!;
  const outside = /^(?:left|outside)$/.test(context[1] ?? '');
  if (
    valid(where, 23) &&
    learn12(book, [
      { subject: 'current setting', relation: stage, object: (outside ? 'outside ' : '') + where, correction: true },
    ])
  ) {
    return {
      where,
      outside,
      reply: {
        kind: 'context',
        text: outside ? 'Got it. You’ve left ' + where + '.' : 'Got it. We’re talking about ' + where + ' now.',
      },
    };
  }
  return;
}
const idiom =
  /^(?:the (?:phrase|expression|word|saying) )?["']?([a-z][a-z' -]{0,47}?)["']? (?:means|stands for|translates to|is shorthand for|is slang for|is our way of saying|is|are) ["']?([a-z][a-z' -]{0,67}?)["']?$/;
const namePair =
  /^(?:we|they|i) (?:call|name|nickname) ((?:the |an? )?[a-z-]+(?: [a-z-]+){0,3}?) (?:the |an? )["']?([a-z-]+(?: [a-z-]+)?)["']?$/;
export function scopedLesson(
  book: Notebook,
  query: string,
  where: string,
  body: string,
  corrected: boolean,
): Thought | undefined {
  if (
    /\b(?:x|y|someone|something)\b/.test(body) ||
    forbidden.test(query) ||
    /^(?:who|what|which|when do|if|suppose|please|how|why|ask|did|can|could)\b/.test(body)
  )
    return;
  if (/^(?:we|i) (?:call|name|nickname) (?:my|our) /.test(body)) return;
  const spoken = spokenLesson(body, where);
  const named = namePair.exec(body);
  const social =
    /^(?:the |an? |our )?([a-z-]+(?: [a-z-]+)?) (?:uses?|used) (?:the )?(?:word |phrase |term )(.+?) (?:for|to mean) (.+)$/.exec(
      body,
    );
  const quote = /^(?:the |an? )([a-z-]+(?: [a-z-]+)?) who says (.+?) means (.+)$/.exec(body);
  const group = quote ?? social;
  const place = spoken?.place ?? group?.[1] ?? where;
  const pair = place && !named && !group && !spoken ? idiom.exec(body) : undefined;
  if (!spoken && !pair && !named && !group) return;
  if (
    pair &&
    !/\b(?:means|stands for|translates to|shorthand|slang|way of saying)\b/.test(body) &&
    !/^(?:an? |the |["']).+? is (?:an? |the )/.test(body) &&
    !/\b[a-z-]+s are [a-z-]+s$/.test(body)
  )
    return;
  if (
    !spoken &&
    named &&
    !place &&
    (!named[1]!.includes(' ') || /^(?:it|that|this|them|him|her|this one)$/.test(named[1]!))
  )
    return;
  const name = (spoken?.name ?? group?.[2] ?? named?.[2] ?? pair![1]!).replace(/^["']|["']$/g, '').trim();
  const value = (spoken?.value ?? group?.[3] ?? named?.[1] ?? pair![2]!)
    .replace(/^["']|["']$/g, '')
    .replace(/^there (?:are|is) /, '')
    .trim();
  if (!valid(name, 48) || (place && !valid(place, 23)) || !valid(value, 68))
    return { kind: 'private', text: 'Could we use an impersonal example without game commands?' };
  const relation = place ? local + place : 'means';
  const subject = book.memory12?.rows.find((row) => row[1] === relation && keyOf(row[0]) === keyOf(name))?.[0] ?? name;
  const claims = [{ subject, relation, object: value, correction: corrected }];
  // This index marks the player's designated group vocabulary. It never
  // constitutes permission to send. Personal words and quotes are excluded.
  const label = 'word for ' + value;
  const collective =
    !place &&
    /^our word for [a-z-]+(?: [a-z-]+){0,3} is [a-z-]+(?: [a-z-]+){0,3}$/.test(query) &&
    label.length <= 48 &&
    singleValue(value) &&
    singleValue(subject);
  if (collective) claims.push({ subject: label, relation: 'glossary', object: subject, correction: true });
  const previous = collective
    ? book.memory12?.rows.find((row) => row[1] === 'glossary' && row[0] === label && row[4] === 0)?.[2]
    : undefined;
  if (!learn12(book, claims)) return { kind: 'uncertain', text: 'Can you give me a shorter example?' };
  if (previous && previous !== subject)
    remove12(book, (term, kind, meaning) => term === previous && kind === 'means' && meaning === value);
  if (corrected && !place)
    remove12(book, (word, kind, term) => kind === 'glossary' && term === subject && word !== label);
  return {
    kind: 'idiom',
    text: gloss(place, name, value),
    subject,
    answer: value,
  };
}
