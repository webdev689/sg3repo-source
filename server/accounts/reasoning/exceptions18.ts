// Keep the exception on its own subject. Flattening it into the class object
// makes the same exception appear in every otherwise unrelated member.
import type { Notebook, Thought } from '../commandOpen.ts';
import { facts12, learn12, point12, type Claim, type Fact } from './memory12.ts';
import { noun12, lemma12, material } from './learn12Lexicon.ts';
import { valid, local } from './scope18.ts';
import { hit, unique, bare } from './schema.ts';
import { forbidden } from './privacy12.ts';

const proposition =
  /^(?:(?:every|each|all|an?|the) )?([a-z-]+(?: [a-z-]+){0,2}?) (carr(?:y|ies)|wears?|docks?|goes|go|eats?|likes?|prefers?|loves?|holds?|contains?|hauls?|drinks?|sleeps?|lands?|arrives?|lives?|stays?|travels?) (?:(?:in|at|to|on) )?(.+)$/;
const relationFor = (verb: string) =>
  /^(?:haul|carry)$/.test(verb) ? 'cargo' : /^(?:hold|contain)$/.test(verb) ? 'has' : verb;
function split(text: string): Claim | undefined {
  const match = proposition.exec(text);
  if (!match) return;
  const subject = noun12(match[1]!);
  const object = bare(match[3]!);
  const verb = lemma12(match[2]!);
  const relation = relationFor(verb);
  if (
    !valid(subject, 36) ||
    !valid(object, 54) ||
    /\b(?:but|and|or|unless|except|without|instead|nor|no)\b/.test(object)
  )
    return;
  return { subject, relation, object };
}
const uncertain = (): Thought => ({ kind: 'uncertain', text: 'Could you separate the usual case from the exception?' });
function remember(book: Notebook, claims: Claim[]): boolean {
  // A compound declaration must be learned atomically even when the ledger
  // is near capacity. A partial exception would produce a false conclusion.
  const copy = structuredClone(book);
  if (!learn12(copy, claims) || !copy.memory12) return false;
  const present = facts12(copy).filter((row) => !row.retired && !row.negative && row.source === undefined);
  if (
    !claims.every((claim) =>
      present.some(
        (row) => row.subject === claim.subject && row.relation === claim.relation && row.object === claim.object,
      ),
    )
  )
    return false;
  book.memory12 = copy.memory12;
  return true;
}
function record(book: Notebook, query: string, replace: boolean): Thought | undefined {
  if (forbidden.test(query)) return;
  // A name for a particular district takes precedence over a cross-district default.
  const wording =
    /^in (?:every|each|all) ([a-z-]+) except (?:the )?([a-z-]+), (?:we|they) call (.+?) ([a-z-]+)[.;] in (?:the )?\2,? (?:it is|it's|we call it|they call it) ([a-z-]+)$/.exec(
      query,
    );
  if (wording) {
    const [region, place, object, usual, other] = [wording[1]!, wording[2]!, wording[3]!, wording[4]!, wording[5]!];
    if (!valid(region, 20) || !valid(object, 48) || ![place, usual, other].every((word) => valid(word, 20)))
      return uncertain();
    if (
      !remember(book, [
        { subject: other, relation: local + place, object, correction: replace },
        { subject: usual, relation: 'means', object, correction: replace },
      ])
    )
      return uncertain();
    return {
      kind: 'idiom',
      subject: other,
      answer: object,
      text: 'It’s “' + other + '” in ' + place + ' and “' + usual + '” elsewhere.',
    };
  }
  const exception =
    /^(?:((?:every|each|all) .+?)[, ]+)?except (?:for )?((?:the )?[a-z-]+(?: [a-z-]+){0,2}?)[, ]+(?:(?:who|which|that) )?(.+)$/.exec(
      query,
    );
  if (exception) {
    const subject = noun12(exception[2]!);
    const personal = split(subject + ' ' + exception[3]!);
    if (!personal) return;
    const rule = exception[1] ? split(exception[1]) : undefined;
    if (exception[1] && (!rule || rule.relation !== personal.relation || rule.subject === subject)) return uncertain();
    const claims: Claim[] = [{ ...personal, correction: replace }];
    if (rule) claims.push({ ...rule, correction: replace }, { subject, relation: 'kind', object: rule.subject });
    if (!remember(book, claims)) return uncertain();
    return {
      kind: 'practice',
      subject,
      answer: personal.object,
      text: 'I’ll remember the exception for ' + subject + '. You said “' + personal.object + '”.',
    };
  }
  const members = /^(?:the )?([a-z-]+) and (?:the )?([a-z-]+) are (?:both )?([a-z-]+(?: [a-z-]+)?)$/.exec(query);
  if (members) {
    const group = noun12(members[3]!);
    if (!book.memory12?.rows.some((row) => row[0] === group && row[4] === 0 && row[5] === -1)) return;
    const names = [members[1]!, members[2]!];
    if (!valid(group, 36) || !names.every((name) => valid(name, 36) && name !== group)) return;
    if (
      !remember(
        book,
        names.map((subject) => ({ subject, relation: 'kind', object: group })),
      )
    )
      return uncertain();
    return { kind: 'category', answer: group, text: 'Got it. Both are ' + members[3] + '.' };
  }
  return;
}
function matches(facts: Fact[], subject: string, slot: string) {
  return facts.filter((row) => row.subject === subject && row.relation === slot);
}
function lookup(book: Notebook, query: string): Thought | undefined {
  const when = /(?:^| )(yesterday|today|tomorrow|right now|now)$/.exec(query)?.[1];
  if (when) query = query.slice(0, -when.length).trim();
  const day = book.day + (when === 'tomorrow' ? 1 : when === 'yesterday' ? -1 : 0);
  const want =
    /^(?:what(?: (?:colou?r|food|drink|cargo))?|where) (?:does|do|should|would|will|did) (?:the |an? )?([a-z-]+(?: [a-z-]+){0,2}?) (carry|haul|wear|dock|eat|like|prefer|love|hold|contain|drink|sleep|land|arrive|live|stay|travel|go)(?: (?:at|to|in|on))?$/.exec(
      query,
    );
  if (!want || /\bdid\b/.test(query)) return;
  const subject = noun12(want[1]!);
  const verb = want[2]!;
  const key = relationFor(verb);
  if (query.startsWith('where ') !== /^(?:dock|sleep|land|arrive|live|stay|travel|go)$/.test(verb)) return;
  if (/^what colou?r /.test(query) && key !== 'wear') return;
  const facts = facts12(book).filter((row) => !row.retired && row.source === undefined);
  const temporary = matches(facts, subject, 'today only ' + key).filter((row) => row.day === day);
  if (when === 'yesterday' && !temporary.length) return;
  const specific = temporary.length ? temporary : matches(facts, subject, key);

  const parents = matches(facts, subject, 'kind').filter((row) => !row.negative);
  const found = specific.length ? specific : parents.flatMap((parent) => matches(facts, parent.object, key));
  if (!found.length) return;
  const choices = unique(found.filter((row) => !row.negative).map((row) => row.object));
  if (choices.length !== 1 || found.some((row) => row.negative))
    return { kind: 'uncertain', text: 'I don’t have a single clear answer for that one.' };
  const answer = choices[0]!;
  const action =
    verb === 'carry'
      ? 'carries'
      : verb === 'go'
        ? 'goes to'
        : /^(?:dock|arrive|land|stay|sleep)$/.test(verb)
          ? verb + 's at'
          : verb === 'travel'
            ? 'travels to'
            : verb === 'live'
              ? 'lives in'
              : verb + 's';
  point12(
    book,
    subject,
    facts12(book).findIndex(
      (row) =>
        row.subject === found[0]!.subject &&
        row.relation === found[0]!.relation &&
        row.object === answer &&
        !row.retired,
    ),
  );
  return {
    kind: 'answer',
    subject,
    answer,
    text: subject[0]!.toUpperCase() + subject.slice(1) + ' ' + action + ' ' + answer + '.',
  };
}
// Reports are hypothetical descriptions of who receives news. The rule can
// only answer a question, never offer, deliver or forward a message.
const route =
  /^(?:when|if|whenever) (?:an? |the )?([a-z-]+) ([a-z-]+)(?: ([a-z-]+))?, (?:we |they )?report to (?:the |an? )?([a-z-]+(?: [a-z-]+)?)(?: instead)?$/;
function reporting(book: Notebook, query: string, lesson: boolean, replace: boolean): Thought | undefined {
  const taught = lesson ? route.exec(query) : undefined;
  if (taught) {
    const subject = taught[1]!,
      condition = taught[2]! + (taught[3] ? ' ' + taught[3] : ''),
      object = taught[4]!.replace(/ instead$/, '');
    if (!valid(subject, 24) || !valid(condition, 22) || !valid(object, 28) || !/(?:s|ed)$/.test(taught[2]!))
      return uncertain();
    if (!remember(book, [{ subject, relation: 'report on ' + condition, object, correction: replace }]))
      return uncertain();
    return { kind: 'practice', subject, answer: object, text: 'In that case the ' + object + ' gets the report.' };
  }
  const ask =
    /^(?:if |when )?(?:the |an? )?([a-z-]+) ([a-z-]+)(?: ([a-z-]+))?[.,] (?:who (?:gets|receives) the report|who (?:should|do) (?:i|we) report to)$/.exec(
      query,
    );
  if (!ask || !book.memory12 || /^(?:not|never|no)$/.test(ask[3] ?? '')) return;
  const rows = facts12(book).filter(
    (row) => row.subject === ask[1] && row.source === undefined && !row.retired && !row.negative,
  );
  const base = 'report on ' + ask[2]!;
  const exact = rows.filter((row) => row.relation === base + ' ' + ask[3]);
  const choices = unique((exact.length ? exact : rows.filter((row) => row.relation === base)).map((row) => row.object));
  if (!choices.length) return;
  if (choices.length !== 1) return uncertain();
  return { kind: 'practice', subject: ask[1]!, answer: choices[0]!, text: 'The ' + choices[0] + ' gets that report.' };
}
// A material qualified by "unless" is not unconditional evidence. A matching
// description must identify the exception before the alternative may win.
const composition = 'material unless ';
function substance(book: Notebook, query: string, lesson: boolean, replace: boolean): Thought | undefined {
  const rule = lesson
    ? /^(?:an? |the |every |all )?([a-z-]+(?: [a-z-]+){0,2}) (?:is|are) (?:made (?:of|from) )?([a-z-]+) unless (?:it has|they have|it bears) (?:an? |the )?([a-z-]+(?: [a-z-]+)?)$/.exec(
        query,
      )
    : undefined;
  if (rule) {
    const subject = noun12(rule[1]!),
      object = rule[2]!,
      condition = rule[3]!;
    if (!material.test(object) || !valid(subject, 32) || !valid(condition, 16)) return;
    if (!remember(book, [{ subject, relation: composition + condition, object, correction: replace }]))
      return uncertain();
    return {
      kind: 'practice',
      subject,
      answer: object,
      text: 'Usually ' + object + ', unless there’s a ' + condition + '.',
    };
  }
  const ask = /^what (?:is|are) (?:my |the |an? )?([a-z-]+(?: [a-z-]+){0,2}) made (?:of|from)$/.exec(query);
  if (!ask || !book.memory12?.rows.some((row) => row[1].startsWith(composition))) return;
  const target = noun12(ask[1]!);
  const rows = facts12(book).filter((row) => !row.retired && !row.negative && row.source === undefined);
  const rules = rows.filter(
    (row) => row.relation.startsWith(composition) && (row.subject === target || row.subject.endsWith(' ' + target)),
  );
  if (!rules.length) return;
  if (rules.length !== 1) return uncertain();
  const ruleFact = rules[0]!;
  const condition = ruleFact.relation.slice(composition.length);
  const features = matches(rows, ruleFact.subject, 'has');
  if (ruleFact.subject !== target && !features.length) return;
  const direct = matches(rows, ruleFact.subject, 'material');
  let choices = direct.map((row) => row.object);
  if (!choices.length && features.some((row) => row.object === condition)) {
    const words = condition.split(' ');
    const end = words.pop()!;
    const adjective = [...words, end + (end.endsWith('e') ? 'd' : 'ed')].join(' ');
    const alternate = adjective + ' ' + ruleFact.subject.split(' ').at(-1)!;
    choices = matches(rows, alternate, 'material').map((row) => row.object);
    if (!choices.length) return { kind: 'uncertain', text: 'The exception applies. What material goes with it?' };
  }
  if (unique(choices).length > 1) return uncertain();
  const answer = choices[0] ?? ruleFact.object;
  return {
    kind: 'answer',
    subject: ruleFact.subject,
    answer,
    text: choices.length
      ? 'You described that kind as ' + answer + '.'
      : 'Usually ' + answer + ', unless it has a ' + condition + '.',
  };
}
export function exceptions(book: Notebook, query: string, lesson: boolean, replace: boolean) {
  if (lesson && /^(?:today only|just for today|for today only)[, ]+/.test(query)) {
    const fact = split(query.replace(/^(?:today only|just for today|for today only)[, ]+/, ''));
    if (!fact) return;
    // Keep the date on a separate predicate. An expired override must never
    // retire the usual route or grant permission to change a real assignment.
    const relation = 'today only ' + fact.relation;
    if (!remember(book, [{ ...fact, relation, correction: replace }])) return uncertain();
    return {
      kind: 'practice',
      subject: fact.subject,
      answer: fact.object,
      text: 'For ' + fact.subject + ', I’ll use “' + fact.object + '” today only.',
    };
  }
  if (query.includes('report')) {
    const report = reporting(book, query, lesson, replace);
    if (report) return report;
  }
  if (query.includes('unless') || query.includes('made ')) {
    const answer = substance(book, query, lesson, replace);
    if (answer) return answer;
  }
  if (lesson && (hit(query, 'except') || hit(query, 'and'))) return record(book, query, replace);
  if (book.memory12 && /^(?:what|where) /.test(query)) return lookup(book, query);
  return;
}
