// Resolve a change of topic against the pilot's own surviving evidence. The
// result is a question for the normal handlers, never a replay of a statement.
import type { Notebook, Thought } from '../commandOpen.ts';
import { facts12, focus12, point12, type Fact } from './memory12.ts';
import { trim, bare, hit, mentions, unique, list, cap } from './schema.ts';
const unsaid = (text: string): Thought => ({ kind: 'uncertain', text });
const subjectOf = (text: string) => bare(text.replace(/^["']|["']$/g, ''));
const returnTo =
  /^(?:(?:hey|okay|ok|anyway|so|right|wait|sorry|now|well)[, .]+)*(?:back to|(?:let's |lets |can we |could we |let us )?(?:go back to|talk about|revisit|return to|get back to)|about|as for|regarding|speaking of) (.{1,60}?)(?: again| from earlier| for (?:a|one) (?:minute|moment|sec|second))?(?:[,.!:?—]+ +(.+))?$/;
const other =
  /^(?:(?:and|but|what about|how about|remind me of|tell me about|what was|what's|what is) )+(?:the )?other (?:one|word|term|meaning|phrase|name)(?: (?:i (?:taught|gave|told|showed) you|from earlier))?$/;
const called =
  /^(?:what (?:did (?:i|we) (?:call|name|nickname) (?:it|that|this|that one)|(?:is|was) (?:it called|its name|the name))|what's (?:its name|it called))$/;
const reverse =
  /^(?:what|which) (?:term|word|name|label) (?:did (?:i|we) use|was i using|do (?:i|we) use|is used) for (?:that|this|it)(?: (?:kind|sort|type) of (.+?))?$/;
const principal = (row: Fact) =>
  !row.negative && !row.retired && row.source === undefined && row.relation !== 'message';
const current = (book: Notebook) => facts12(book).filter(principal);
function point(book: Notebook, row: Fact) {
  const index = facts12(book).findIndex(
    (x) => principal(x) && x.subject === row.subject && x.object === row.object && x.relation === row.relation,
  );
  if (index >= 0) point12(book, row.subject, index);
}
function pick(names: string[]): Thought {
  if (!names.length) return unsaid('I don’t know which one you mean. Can you give me a word to go on?');
  return unsaid('Do you mean ' + list(names.slice(0, 3), 'or') + '?');
}
function words(book: Notebook) {
  return unique([
    ...current(book)
      .filter((x) => x.relation === 'means' || x.relation === 'kind' || x.relation.startsWith('means at '))
      .map((x) => x.subject),
    ...book.facts.facts
      .filter((item) => !item[3] && !item[5].length && ['kind', 'means'].includes(item[1]))
      .map((item) => item[0]),
    ...book.words.map((row) => row[0]),
    ...(book.speech?.rows.filter((row) => !/(^| )(x|y)( |$)/.test(row[0])).map((item) => item[0]) ?? []),
  ]);
}
function follow(book: Notebook, name: string, question: string): Thought | string | undefined {
  const rows = current(book).filter((item) => item.subject === name);
  if (called.test(question)) {
    const labels = rows.filter((row) => row.relation === 'name');
    const names = unique(labels.map((x) => x.object));
    if (names.length > 1) return pick(names);
    const choice = labels[0];
    if (!choice) return unsaid('I don’t remember a name for the ' + name + '.');
    point(book, choice);
    return {
      kind: 'recall',
      subject: name,
      answer: choice.object,
      text: 'You called the ' + name + ' ' + cap(choice.object) + '.',
    };
  }
  const match = reverse.exec(question);
  if (match) {
    const defs = rows.filter(
      (item) => ['kind', 'means'].includes(item.relation) && (!match[1] || hit(item.object, match[1])),
    );
    if (!defs.length) return unsaid('I don’t know a term for that. Which description did you mean?');
    const choice = defs[0]!;
    point(book, choice);
    return {
      kind: 'recall',
      subject: name,
      answer: name,
      text: 'You used “' + name + '” for “' + choice.object + '”.',
    };
  }
  if (
    /^(?:what (?:does|did) (?:it|that|this|that word|the word) mean|what(?:'s| is| was) (?:its|the) meaning|remind me what it means)(?: again)?$/.test(
      question,
    )
  )
    return 'what does ' + name + ' mean?';
  if (/^(?:which|when|what|where|how|who|is|can|does)\b/.test(question) && /\b(?:it|that one)\b/.test(question))
    return question.replace(/\b(?:it|that one)\b/g, name) + '?';
  return;
}
export function return18(book: Notebook, line: string): Thought | string | undefined {
  const query = trim(line);
  if (other.test(query)) {
    const prev = book.speech?.turn === book.turns - 1 ? book.speech.rows[book.speech.last[0] ?? -1]?.[0] : undefined;
    const last = prev || focus12(book) || book.facts.focus;
    const names = words(book);
    if (!last || !names.includes(last)) return pick(names);
    const options = names.filter((n) => n !== last);
    if (options.length !== 1) return pick(options);
    return 'what does ' + options[0] + ' mean?';
  }
  if (called.test(query) || reverse.test(query)) {
    const focus = focus12(book);
    if (focus) return follow(book, focus, query);
  }
  const returning = returnTo.exec(query);
  if (
    !returning ||
    /^(?:reality|the real world|the story|our story|normal|the actual|real life|that|it|the scenario|the simulation|the plan)\b/.test(
      returning[1]!,
    )
  )
    return;
  const requested = subjectOf(returning[1]!);
  const facts = current(book);
  const names = unique([
    ...words(book),
    ...facts.map((item) => item.subject),
    ...book.facts.facts.map((item) => item[0]),
    ...(book.extra11?.world.events.map((row) => row[1]) ?? []),
  ]);
  const matches = names.includes(requested)
    ? [requested]
    : unique(
        facts
          .filter((item) => ['name', 'kind', 'means'].includes(item.relation) && hit(item.object, requested))
          .map((item) => item.subject),
      );
  if (matches.length > 1) return pick(matches);
  if (!matches.length) {
    if (returning[2] && /\b(?:it|that|this)\b/.test(returning[2]))
      return unsaid('I don’t have a note on that subject. Can you remind me?');
    return;
  }
  const name = matches[0]!;
  if (returning[2]) return follow(book, name, returning[2]);
  const match = facts.find((item) => item.subject === name);
  if (match) point(book, match);
  else if (words(book).includes(name)) return 'what does ' + name + ' mean?';
  else if (book.extra11?.world.events.some((row) => row[1] === name)) return 'where is ' + name + '?';
  else return 'tell me about ' + name + '?';
  return { kind: 'revisit', text: 'Right, the ' + name + '. What about it?', subject: name };
}

// Redirections and hearsay are questions about the existing record. Never
// learn a competing location from a clause that attributes it to a stranger.
const report =
  /\b(?:reckons?|thinks?|claims?|believes?|says?|said|told me|heard|supposedly|according to|rumou?rs?|sign reads|was told|insists?)\b/;
const placeRequest =
  /\b(?:which|what) (?:room|place|door|location|destination|building|way|direction|shelf|locker|warehouse)\b|\bwhere (?:would|should|could|do (?:i|we|our)|am i|can (?:i|we)|did (?:i|we)|is it (?:really|actually))\b|\b(?:send|point|direct) (?:me|them)\b/;
const movement =
  /\b(?:get|locate|find|search\w*|send\w*|sent|go|fetch|pick up|left|stored|put|looking for|look for|missing|reach|dispatch|head|drop|deliver\w*|shipment|carry|need\w*|find|take|belong\w*|destination|mail|collect|lay hands on)\b/;
export function contextual18(book: Notebook, line: string): Thought | string | undefined {
  const query = trim(line);
  if (!line.includes('?') && !/^(?:name|tell me|point me) /.test(query)) return;
  if (
    /^(?:what if|imagine|suppose|pretend|assuming|if (?!i need|we need))\b|\b(?:used to be|originally|before (?:the|it)|previously|initially|yesterday)\b/.test(
      query,
    )
  )
    return;
  // A witness question asks about their belief, not the actual location.
  if (/\b(?:where|what) (?:does|do|did|would|will) .+? (?:think|believe|expect|say|suppose|see|look)\b/.test(query))
    return;
  const reported = report.test(query) && /\b(?:where|which|what|who)\b/.test(query.split(/[.!?] +/).at(-1)!);
  const last = query.split(/[.!?] +/).at(-1)!;
  const askExpert =
    /\b(?:who|whom|whose|person|anyone|somebody)\b/.test(query) &&
    /\b(?:ask|expert|knows|consult|advice|help|talk to|speak to|recommend)\b/.test(query);
  if (askExpert || /\b(?:subject|field|topic|specialty|know about|specialize)\b/.test(query)) {
    const matches = current(book).flatMap((row) => {
      const topic = /^(?:(?:the|an?) )?(?:expert|specialist|authority) (?:on|in|at|for) (.+)$/.exec(row.object)?.[1];
      if (!topic || !['is', 'kind', 'role', 'job'].includes(row.relation)) return [];
      return (askExpert ? hit(query, topic) : hit(query, row.subject)) ? [{ row, topic }] : [];
    });
    if (matches.length > 1) return pick(unique(matches.map((x) => (askExpert ? x.row.subject : x.topic))));
    const choice = matches[0];
    if (choice) {
      const { row, topic } = choice;
      point(book, row);
      return {
        kind: 'recall',
        text: cap(row.subject) + ' is the expert on ' + topic + ' you mentioned.',
        subject: row.subject,
        answer: askExpert ? row.subject : topic,
      };
    }
  }
  const material = /\b(?:made (?:of|from)|what material|which metal|what metal)\b/.test(last);
  const shade = /\b(?:which|what) (?:shade|hue|colou?item)\b/.test(last);
  if ((material || shade) && query !== last) {
    const attr = material ? 'material' : 'color';
    const known = mentions(
      query,
      current(book)
        .filter((x) => x.relation === attr)
        .map((x) => x.subject),
    );
    if (known.length > 1) return pick(known);
    if (known.length) return material ? 'what is the ' + known[0] + ' made of?' : 'what color is the ' + known[0] + '?';
  }
  if (!placeRequest.test(query) && !(reported && /\b(?:where|what would you tell|which place|which room)\b/.test(last)))
    return;
  if (!reported && !movement.test(query)) return;
  const frame = book.extra11?.world;
  const names = unique([
    ...(frame?.events.filter((event) => !event[5]).map((event) => event[1]) ?? []),
    ...current(book)
      .filter((item) => ['location', 'destination'].includes(item.relation))
      .map((item) => item.subject),
  ]);
  const found = mentions(query, names);
  if (found.length > 1) return pick(found);
  if (
    found[0] &&
    (reported ||
      query !== last ||
      /\b(?:head|lay hands on|looking for|where can|locate|which room|what destination|which destination)\b/.test(
        query,
      ))
  )
    return 'where is the ' + found[0] + '?';
  if (reported && query !== last) return unsaid('I don’t have a confirmed location. Where did you last see it?');
  return;
}
