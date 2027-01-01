// Retiring a literal definition needs to clear each index of that lesson.
// Keep unrelated properties and any definitions qualified by a place.
import type { Notebook } from '../commandOpen.ts';
import { conceptForget } from '../commandConceptMemory.ts';
import { bare, hit } from './schema.ts';
import { remove12 } from './memory12.ts';
import { play } from './playFrame.ts';

const literal = (value: string) => bare(value.trim().replace(/^["']|["']$/g, ''));

function eraseSpeech(book: Notebook, match: (left: string, right: string) => boolean) {
  const language = book.speech;
  if (!language) return;
  const rows = language.rows.filter(([left, right]) => !match(left, right));
  if (!rows.length) delete book.speech;
  else if (rows.length !== language.rows.length) book.speech = { rows, last: [], turn: book.turns };
}

export function eraseMeaning(book: Notebook, term: string) {
  const key = literal(term);
  const values = new Set<string>();
  const match = (name: string, value: string) => {
    if (literal(name) !== key) return false;
    values.add(literal(value));
    return true;
  };
  book.words = book.words.filter(([name, value]) => !match(name, value));
  eraseSpeech(book, match);
  remove12(book, (name, relation, value) => relation === 'means' && match(name, value));
  remove12(
    book,
    (name, relation, value) =>
      (relation === 'glossary' || relation === 'message') && name.startsWith('word for ') && key === literal(value),
  );
  book.facts.facts = book.facts.facts.filter(
    ([name, relation, value]) =>
      literal(name) !== key ||
      !(relation === 'means' ? match(name, value) : relation === 'kind' && values.has(literal(value))),
  );
  if (book.facts.focus && literal(book.facts.focus) === key) conceptForget(book.facts);
  if (book.facts.asked) book.facts.asked = book.facts.asked.filter((item) => item !== 'means ' + key);
  if (values.size) {
    const gone = (word: string) => word && (literal(word) === key || values.has(literal(word)));
    book.social.topics = book.social.topics.filter((topic) => !gone(topic));
    if (gone(book.social.point)) book.social.point = '';
    if (gone(book.social.aside)) book.social.aside = '';
    eraseReview(book, new Set([key, ...values]));
  }
  return values.size > 0;
}

function eraseReview(book: Notebook, names: Set<string>) {
  const review = book.review;
  if (!review) return;
  const affected = (row: (typeof review.bets)[number]) => [row[0], row[2], row[5]].some((label) => names.has(label));
  if (review.last && affected(review.last)) {
    delete review.last;
    delete review.focus;
    delete review.challenged;
  }
  if (review.changed?.some(affected)) delete review.changed;
  review.bets = review.bets.filter((row) => !affected(row));
  if (!review.bets.length && !review.last && !review.changed && !review.score[1]) delete book.review;
}

export function eraseAdditional(book: Notebook, names: Set<string>) {
  const matches = (word: string) => names.has(literal(word));
  const about = (word: string) => matches(word) || [...names].some((name) => hit(word, name));
  const reviewRows = () => JSON.stringify([book.review, book.speech, book.discovery, book.culture, book.extra11?.play]);
  const before = reviewRows();
  eraseReview(book, names);
  eraseSpeech(book, (left, right) => matches(left) || matches(right));
  const frame = book.extra11?.play;
  if (
    frame &&
    [frame.prop, frame.name, frame.actor, frame.friend, frame.place, frame.power, ...frame.ban].some(matches)
  )
    book.extra11!.play = play();
  if (book.discovery && (matches(book.discovery[0]) || book.discovery[1].some(about))) delete book.discovery;
  if (book.culture) {
    const group = book.culture;
    delete group.heard;
    group.pages = group.pages.filter((entry) => {
      if (entry.key.some(about)) return false;
      if (entry.through) entry.through = entry.through.filter((_route, i) => !matches(entry.votes[i]![1]));
      entry.votes = entry.votes.filter((vote) => !matches(vote[1]));
      return !!entry.votes.length;
    });
    if (!group.pages.length) delete book.culture;
  }
  return before !== reviewRows();
}

// A nickname is indexed in both directions. Do not remove another quality
// of the same item, or an independent preference, along with its name.
export function eraseNickname(book: Notebook, term: string) {
  const names = new Set<string>();
  for (const [subject, relation, value] of book.memory12?.rows ?? []) {
    if ((subject === term && relation === 'name') || (subject === term + ' name' && relation === 'message'))
      names.add(value);
  }
  const social = book.social;
  social.facts = social.facts.filter(([kind, key, value]) => {
    if (kind !== 'pet' || key !== term) return true;
    names.add(value);
    return false;
  });
  if (!names.size) return false;
  const remove = (item: string, relation: string, value: string) =>
    (item === term && relation === 'name') ||
    (item === term + ' name' && relation === 'message' && names.has(value)) ||
    (names.has(item) && (relation === 'kind' || relation === 'means') && literal(value) === term);
  remove12(book, remove);
  book.facts.facts = book.facts.facts.filter(([item, rel, value]) => !remove(item, rel, value));
  const orphan = (word: string) => [...names].some((name) => hit(word, name));
  social.topics = social.topics.filter((word) => !orphan(word));
  if (orphan(social.point)) social.point = '';
  if (orphan(social.aside)) social.aside = '';
  eraseReview(book, names);
  return true;
}

// Remove a property, not the whole object. Names of attributes can also be
// questions ("where I put it"), so normalize them before consulting a store.
export function propertyRequest(text: string) {
  const descriptor =
    /^((?:colou?r|material|shape|location|size|price|owner|origin|weight)) (?:of|for) (.+)$/.exec(text) ??
    /^what (colou?r|material|shape|size|price|weight) (.+?) (?:is|was|has|had)(?: made of)?$/.exec(text);
  const possessive = /^(.+?)'s (colou?r|material|shape|location|size|price|owner|origin|weight)$/.exec(text);
  const where =
    /^where (?:(?:i|we) (?:keep|kept|left|stored?|put|hid|hide|stashed?|placed?|found) (.+)|(.+?) (?:is|was|went))$/.exec(
      text,
    );
  const substance = /^what (.+?) (?:is|was) made (?:of|from)$/.exec(text);
  const key = descriptor?.[2] ?? possessive?.[1] ?? where?.[1] ?? where?.[2] ?? substance?.[1];
  const slot = descriptor?.[1] ?? possessive?.[2] ?? (where ? 'location' : 'material');
  if (key) return { item: bare(key.replace(/^(?:our|my) /, '')), slot: slot.replace('colour', 'color') };
  return;
}

export function eraseProperty(book: Notebook, item: string, slot: string) {
  const values = new Set<string>();
  const matching = (subject: string, relation: string, value: string) => {
    if (subject !== item || !(relation === slot || relation.startsWith(slot + ' when '))) return false;
    if (value) values.add(value);
    return true;
  };
  remove12(book, matching);
  if (book.details)
    book.details.rows = book.details.rows.filter(([subject, relation, value]) => !matching(subject, relation, value));
  const world = book.extra11?.world;
  if (slot === 'location' && world)
    world.events = world.events.filter(([action, subject, target]) => {
      if (subject !== item || action === 'title' || action === 'goal') return true;
      values.add(target);
      return false;
    });
  if (!values.size) return false;
  book.facts.facts = book.facts.facts.filter(
    ([subject, relation, value]) => subject !== item || relation !== 'is' || !values.has(value),
  );
  const related = (value: string) => [...values].some((word) => word && hit(value, word));
  book.social.topics = book.social.topics.filter((note) => !related(note));
  if (related(book.social.point)) book.social.point = '';
  if (related(book.social.aside)) book.social.aside = '';
  eraseReview(book, values);
  return true;
}
