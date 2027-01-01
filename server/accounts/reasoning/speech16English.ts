// Write from active assertions. None of the generated sentences are fed back
// to the learner. Questions use a separate, read-only view of the same facts.
import type { Notebook, Thought } from '../commandOpen.ts';
import { article } from '../commandConceptGrammar.ts';
import { facts12, focus12, type Fact } from './memory12.ts';
import { noun12 } from './learn12Lexicon.ts';
import { cap, list, unique } from './schema.ts';
import { identifies, many, third, translate, type Pattern, type Reading } from './speech16Patterns.ts';

type Clause = { actor: string; verb: string; object: string; row: Fact };
const role = new Map(
  Object.entries({
    owner: 'own',
    inventor: 'invent',
    maker: 'make',
    seller: 'sell',
    operator: 'operate',
    author: 'write',
    host: 'host',
  }),
);
const activity = new Map(
  Object.entries({
    cargo: 'carry',
    need: 'need',
    eat: 'eat',
    cause: 'cause',
    prevent: 'prevent',
    has: 'have',
    means: 'mean',
    price: 'cost',
    weight: 'weigh',
  }),
);
const property = /^(?:is|shape|size|color|location|material|kind|profession|from)$/;
function clause(row: Fact): Clause | undefined {
  const { subject: actor, relation, object } = row;
  const flipped = role.get(relation);
  if (flipped) return { actor: object, verb: flipped, object: actor, row };
  if (property.test(relation)) {
    const prefix =
      relation === 'material'
        ? 'made of '
        : relation === 'from'
          ? 'from '
          : relation === 'location' &&
              !/^(?:on|in|at|under|beside|behind|inside|outside|by|near|above|below|over) /.test(object)
            ? 'in '
            : '';
    return {
      actor,
      verb: 'be',
      object: /^(?:kind|profession)$/.test(relation) ? article(object) : prefix + object,
      row,
    };
  }
  if (
    !/^[a-z]+$/.test(relation) ||
    /^(?:message|name|reason|condition|ingredient|spice|time|score|destination|duration|origin|type|title|nickname|age|quantity)$/.test(
      relation,
    )
  )
    return;
  return { actor, verb: activity.get(relation) ?? relation, object, row };
}
function evidence(book: Notebook) {
  const rows = facts12(book).filter((row) => row.source === undefined && !row.retired && row.relation !== 'message');
  for (const [subject, relation, object, negative, day, path] of book.facts.facts) {
    if (
      path.length ||
      rows.some(
        (row) =>
          row.subject === subject && (row.relation === relation || (relation === 'is' && property.test(row.relation))),
      )
    )
      continue;
    rows.push({ subject, relation, object, negative, day });
  }
  return rows.map(clause).filter((item) => item !== undefined);
}
const finite = (verb: string, plural: boolean) =>
  verb === 'be' ? (plural ? 'are' : 'is') : verb === 'can' || plural ? verb : third(verb);
const copular = (verb: string) => verb === 'be' || verb === 'can';
function predicate({ actor, verb, object, row }: Clause) {
  const plural = many(actor);
  const verbForm = !row.negative
    ? finite(verb, plural)
    : verb === 'can'
      ? 'cannot'
      : verb === 'be'
        ? finite(verb, plural) + ' not'
        : (plural ? 'do' : 'does') + ' not ' + verb;
  return verbForm + ' ' + object;
}
function sentence(item: Clause) {
  return item.actor + ' ' + predicate(item);
}
const norm = (value: string) => value.replace(/\b(?:a|an|the) /g, '').trim();
const same = (a: string, b: string) => norm(a) === norm(b);
const queryStart = /^(?:who|what|where|why|how|which|when|can|could|does|do|did|is|are|has|have|was|were)\b/;
const uncertain = (): Thought => ({ kind: 'uncertain', text: 'I can translate that, but I don’t know if it’s true.' });
const ambiguous = (): Thought => ({ kind: 'clarify', text: 'I can read that two ways. Which meaning did you intend?' });

// Convert English auxiliary inversion into statement order for unification.
// The interrogative is a gap, so a swapped role remains a swapped role.
function statement(query: string) {
  const question = /^(?:(who|what) )?(?:does|do|did) (.+)$/.exec(query);
  return question ? question[2]! + (question[1] ? ' ' + question[1] : '') : query;
}
function grounding(book: Notebook, value: string): Thought | undefined {
  const gap = /\b(?:who|what)\b/.test(value);
  const matches = evidence(book).flatMap((item) => {
    if (item.row.negative && gap) return [];
    const actor = /^(?:who|what) /.test(value) ? item.actor : '';
    const object = / (?:who|what)$/.test(value) ? item.object : '';
    const filled = value.replace(/^(?:who|what) /, () => actor + ' ').replace(/ (?:who|what)$/, () => ' ' + object);
    const compare = [
      sentence({ ...item, row: { ...item.row, negative: false } }),
      item.actor + ' ' + item.verb + ' ' + item.object,
    ];
    if (!compare.some((text) => same(text, filled))) return [];
    return [{ item, answer: actor || object || (item.row.negative ? 'no' : 'yes') }];
  });
  if (!matches.length) return;
  if (unique(matches.map((match) => match.answer)).length > 1) return ambiguous();
  const { item, answer } = matches[0]!;
  return {
    kind: 'recall',
    text: (gap ? '' : cap(answer) + '. ') + cap(sentence(item)) + '.',
    answer,
    subject: item.actor,
  };
}
export function askInDialect(
  book: Notebook,
  query: string,
  rules: Pattern[],
  probe?: (text: string) => Thought,
): Thought | undefined {
  if (!queryStart.test(query)) return;
  const inverted = statement(query);
  const results = translate(rules, inverted);
  if (!results.length) return;
  if (results.length > 1) return ambiguous();
  const value = results[0]!.value;
  const grounded = grounding(book, value);
  if (grounded) return grounded;
  if (
    probe &&
    queryStart.test(value) &&
    !/\b(?:message|share|tell|pass|note|forget|teach|learn|show|remember|crew|pilot|commander|please)\b/.test(value)
  ) {
    const reply = probe(value + '?');
    if (reply.kind === 'answer' && reply.answer && reply.source === undefined) return reply;
  }
  return uncertain();
}

function askClause({ actor, verb, object }: Clause) {
  const plural = many(actor);
  const aux = copular(verb) ? finite(verb, plural) : plural ? 'do' : 'does';
  return cap(aux) + ' ' + actor + ' ' + (copular(verb) ? '' : verb + ' ') + object + '?';
}
const prompt =
  /^(?:(?:can|could|would) you )?(?:(?:make|build|write|form|give me|say|compose|create) (?:me )?(?:a |an |one |another )?(?:new |original |short |different |full |complete |true )?(sentence|question|description|line|example|summary) (?:about|using|with|for|of)|(?:describe|summari[sz]e|explain) (.+) in (?:one sentence|your own words|other words|a sentence|english)|put (.+) in (?:your own words|a sentence)|paraphrase) ?(.*)$/;
export function generate(book: Notebook, query: string, id: number, rules: Pattern[]): Thought | undefined {
  const ask = prompt.exec(query);
  if (!ask) return;
  const context = (ask[2] || ask[3] || ask[4]!).trim();
  if (!context || /\b(?:story|scene|poem|joke|riddle)\b/.test(context)) return;
  const subject = /^(?:that|this|it|them|that again)$/.test(context)
    ? focus12(book) || book.facts.focus || ''
    : context;
  const items = evidence(book);
  const key = norm(subject);
  const choices = items.filter((item) => same(item.actor, key) || noun12(item.actor) === noun12(key));
  const given = items.filter((item) => same(sentence(item), key));
  const candidates = given.length ? given : choices;
  if (!candidates.length) {
    if (rules.some((rule) => identifies(rule, key))) return example(book, rules, key);
    return { kind: 'uncertain', text: 'I need a detail to work with. What would you like me to say about it?' };
  }
  const options = candidates.filter((item) => ask[1] !== 'question' || !item.row.negative);
  if (!options.length) return;
  const index = (id + book.turns) % options.length;
  const first = options[index]!;
  const name = first.actor;
  if (ask[1] === 'question') return { kind: 'speech', subject: name, text: askClause(first) };
  const alternative = options.find(
    (item) => item.actor === name && predicate(item) !== predicate(first) && item.verb !== first.verb,
  );
  if (!alternative) return { kind: 'speech', subject: name, text: cap(sentence(first)) + '.' };
  const contrast = !!first.row.negative !== !!alternative.row.negative;
  const [main, side] = first.verb === 'be' ? [alternative, first] : [first, alternative];
  let text = cap(sentence(first)) + (contrast ? ' but ' : ' and ') + predicate(alternative) + '.';
  if (!contrast && side.verb === 'be' && (id + book.turns) % 2 === 0)
    text = cap(name) + ', which ' + predicate(side) + ', ' + predicate(main) + '.';
  if (text.length > 196) text = cap(sentence(main)) + '.';
  return { kind: 'speech', subject: name, text };
}
export function example(book: Notebook, rules: Pattern[], key: string): Thought | undefined {
  const matching = rules.filter((rule) => identifies(rule, key));
  if (!matching.length) return;
  const readings: Reading[] = [];
  for (const item of evidence(book)) {
    if (item.row.negative) continue;
    const canonical = sentence(item);
    const values = translate(matching, canonical, true);
    if (values.length > 1) return ambiguous();
    const selected = values[0];
    if (!selected) continue;
    const roundTrip = translate(rules, selected.value);
    if (roundTrip.length !== 1 || roundTrip[0]!.value !== canonical) continue;
    readings.push(selected);
  }
  if (readings.length) {
    const selected = readings[book.turns % readings.length]!;
    return { kind: 'speech', text: 'I’d say “' + cap(selected.value) + '.”', answer: selected.value };
  }
  const anchors = unique(matching.flatMap((rule) => rule.evidence.map((row) => row[0])))
    .filter((text) => !/\b(?:x|y)\b/.test(text))
    .slice(0, 2);
  if (anchors.length)
    return {
      kind: 'speech',
      text: 'You used ' + list(anchors.map((value) => '“' + value + '”')) + '. Give me another subject to try.',
    };
  return { kind: 'uncertain', text: 'What should I put in that sentence? Give me an example in plain English.' };
}
