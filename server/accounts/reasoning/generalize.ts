// Analogies are relations, not similarities between spellings. Read the
// original signed evidence on each turn, including after a correction.
import type { BaseBook, Fact, Reply } from './schema.ts';
import { unique, cap, token, list, bare, mentions, trim } from './schema.ts';

type Edge = [from: string, role: string, to: string];
type Pattern = { group: string; ability: string; support: string[]; against: string[]; unseen: string[] };
export type Lens = { terms: string[]; topic: string; property: string; at: number; turn: number };
export const lens = (): Lens => ({ terms: [], topic: '', property: '', at: 0, turn: 0 });
export function validLens(value: unknown): value is Lens {
  const item = value as Lens;
  return (
    !!item &&
    Object.keys(item).length === 5 &&
    [item.at, item.turn].every((n) => Number.isSafeInteger(n) && n >= 0) &&
    Array.isArray(item.terms) &&
    item.terms.length <= 4 &&
    item.terms.every(token) &&
    [item.topic, item.property].every((t) => t === '' || token(t))
  );
}
function settled(rows: Fact[]) {
  const claims = new Map<string, Fact[]>();
  for (const row of rows) {
    const key = JSON.stringify(row.slice(0, 3)),
      set = claims.get(key) ?? [];
    set.push(row);
    claims.set(key, set);
  }
  const fixed: Fact[] = [];
  for (const set of claims.values()) {
    const peers = set.filter((x) => !x[5].length);
    const group = peers.length ? peers : set;
    if (group.every((x) => x[3] === group[0]![3])) fixed.push(group[0]!);
  }
  return fixed;
}
function edges(facts: Fact[], book: BaseBook): Edge[] {
  const out: Edge[] = (book.details?.rows ?? []).map(([name, key, value]) => [
    name,
    key === 'type' ? 'kind' : key,
    value,
  ]);
  for (const [name, rel, value, neg] of facts) {
    if (neg) continue;
    let link: string = rel,
      end = bare(value);
    const component = /^(part of|made (?:of|from)|inside|built from|powered by|used for|located in) (.+)$/.exec(value);
    if (component) {
      link = component[1]!;
      end = bare(component[2]!);
    }
    if (rel === 'can' && value.includes(' ')) {
      const [verb, ...args] = value.split(' ');
      end = bare(args.join(' '));
      link = 'can ' + verb;
    }
    out.push([name, link, end]);
    if (rel === 'can' && value.includes(' ')) out.push([name, 'ability', value]);
  }
  for (const [target, verb, parts] of book.mechanisms?.rows ?? []) {
    if (['link', 'up', 'down'].includes(verb)) continue;
    for (const part of parts) out.push([target, verb + ':' + parts.length, part]);
  }
  return out;
}
const plural = (phraseText: string) =>
  /[^aeiou]y$/.test(phraseText)
    ? phraseText.slice(0, -1) + 'ies'
    : /(?:sh|ch|s|x)$/.test(phraseText)
      ? phraseText + 'es'
      : phraseText + 's';
function patterns(facts: Fact[]): Pattern[] {
  const classes = new Map<string, string[]>();
  for (const [name, rel, group, negative, , via] of facts)
    if (rel === 'kind' && !negative && !via.length) classes.set(group, [...(classes.get(group) ?? []), name]);
  const candidates: Pattern[] = [];
  for (const [group, names] of classes) {
    if (names.length < 2) continue;
    const examples = facts.filter((row) => row[1] === 'can' && names.includes(row[0]) && !row[5].length);
    const observed = unique(examples.filter((row) => !row[3]).map((row) => row[2]));
    for (const ability of observed) {
      const support = unique(examples.filter((x) => x[2] === ability && !x[3]).map((x) => x[0]));
      if (support.length < 2) continue;
      const against = unique(
        facts
          .filter((x) => x[1] === 'can' && x[2] === ability && x[3] && (names.includes(x[0]) || x[0] === group))
          .map((x) => x[0]),
      );
      candidates.push({
        group,
        ability,
        support,
        against,
        unseen: names.filter((x) => !support.includes(x) && !against.includes(x)),
      });
    }
  }
  return candidates.sort((a, b) => b.support.length - a.support.length);
}
function linkName(rel: string) {
  return (
    (
      {
        'need:1': 'requires',
        'cause:1': 'is triggered by',
        'block:1': 'is blocked by',
        kind: 'is a type of',
        ability: 'can',
        is: 'is',
        means: 'means',
        has: 'has',
      } as Record<string, string>
    )[rel] ?? (rel.startsWith('need:') ? 'can rely on' : rel.includes(':') ? 'has a related condition involving' : rel)
  );
}
function explain(edge: Edge) {
  return edge[0] + ' ' + linkName(edge[1]) + ' ' + edge[2];
}
const roleQuestion =
  /^(.+?) (?:is to|goes with|relates to) (.+?) (?:as|like|then|so) (.+?) (?:is to|goes with|relates to)(?: (?:what|which|who|\?+|_+))?$/;
export function generalize(book: BaseBook, memory: Lens, day: number, line: string): Reply | undefined {
  const queryItem = trim(line)
    .replace(/^(?:(?:hey|wait|ok|okay|so|well|actually|now|but|then|if|tell me)[, ]+)+/, '')
    .replace(/, /g, ' ');
  const continued = day - memory.at <= 2 && book.turns - memory.turn <= 2 && !!memory.terms.length;
  const query = roleQuestion.exec(queryItem) ?? /^([^:]+):([^:]+)::([^:]+):?$/.exec(queryItem);
  const contrast =
    /\b(?:common|similar|alike|comparable|analogy|compare|same|difference|different|differ|share|unites|connects|contrasts?|distinguish|how are .+ related)\b/.test(
      queryItem,
    );
  const induction =
    /\b(?:generali[sz]e?|prediction|predict|theory|hypothesis|hunch|guess|speculat\w*|pattern|rule|conclude|infer|expect|probably|usually|what have you noticed|what can we learn|what did you learn|seem to|all of them|suggest|likely)\b/.test(
      queryItem,
    );
  const counter =
    /\b(?:counterexample|counter example|exception|contradict\w*|disprove|falsify|prove .* wrong|test (?:it|that|your|this)|what would change your mind|how sure|how confident|for sure|evidence|what about)\b/.test(
      queryItem,
    );
  const why =
    continued &&
    /^(?:why|how so|explain|really|what else|then what|why is that|how come|how do you know|what makes you (?:think|say) (?:so|that)|say more|give me (?:an |another )?example|are you sure)$/.test(
      queryItem,
    );
  const possible = /^(?:can|could|might|will|would|do|does) .+/.test(queryItem);
  if (!query && !induction && !contrast && !counter && !why && !possible) return;
  if (!book.facts.facts.length && !query) return;
  const facts = settled(book.facts.facts);
  const terms = unique(
    facts.flatMap(([phraseText, relationItem, valueName]) =>
      relationItem === 'kind' ? [phraseText, valueName] : [phraseText],
    ),
  );
  const selected = mentions(queryItem, terms);
  const say = (text: string, items: string[], topic = '', property = ''): Reply => {
    memory.at = day;
    memory.turn = book.turns;
    memory.terms = items.filter(token).slice(0, 4);
    memory.topic = token(topic) ? topic : '';
    memory.property = token(property) ? property : '';
    const reply =
      text.length > 230
        ? (text.match(/^.{1,219}[.!?](?= |$)/)?.[0] ??
          'There are too many parts to put that clearly. Which two should I compare first?')
        : text;
    return { kind: 'analogy', text: cap(reply), ...(items.length ? { subject: items[0]! } : {}) };
  };
  if (query) {
    const [a, b, third] = [1, 2, 3].map((i) => bare(query[i]!)) as [string, string, string];
    if (![a, b, third].every(token)) return;
    const links = edges(facts, book);
    const solutions: { one: Edge; two: Edge; answer: string }[] = [];
    for (const one of links) {
      const rev = one[2] === a && one[0] === b;
      if (!rev && !(one[0] === a && one[2] === b)) continue;
      for (const two of links)
        if (one[1] === two[1] && (rev ? two[2] : two[0]) === third)
          solutions.push({ one, two, answer: two[rev ? 0 : 2] });
    }
    const answers = unique(solutions.map((x) => x.answer).filter(token));
    if (answers.length === 0)
      return say(
        'I can’t complete that comparison yet. How do ' +
          a +
          ' and ' +
          b +
          ' relate, and what plays that role for ' +
          third +
          '?',
        [a, b, third],
      );
    if (answers.length > 1)
      return say(
        'More than one fits. I have ' + list(answers.slice(0, 3), 'or') + '. Which connection are you after?',
        [a, b, third],
      );
    const solution = solutions.find((x) => x.answer === answers[0])!;
    const voice = (edge: Edge) =>
      edge[1].startsWith('can ') ? 'the ' + edge[0] + ' ' + edge[1] + ' the ' + edge[2] : explain(edge);
    return say(solution.answer + '. ' + cap(voice(solution.one)) + ', just as ' + voice(solution.two) + '.', [
      a,
      b,
      third,
      solution.answer,
    ]);
  }
  if (continued && why && memory.terms.length === 4 && !memory.topic) {
    const [a, b, third, detail] = memory.terms;
    const relation = edges(facts, book).find(
      (edge) => (edge[0] === a && edge[2] === b) || (edge[2] === a && edge[0] === b),
    );
    if (relation)
      return say(
        'I matched the relationship “' +
          linkName(relation[1]) +
          '”. It connects ' +
          a +
          ' with ' +
          b +
          ' the same way it connects ' +
          third +
          ' with ' +
          detail +
          '.',
        memory.terms,
      );
  }
  if (induction || possible || (continued && (why || counter))) {
    const match = patterns(facts).find((patternItem) => {
      const relevant = selected.some(
        (n) =>
          patternItem.group === n ||
          patternItem.unseen.includes(n) ||
          patternItem.support.includes(n) ||
          patternItem.against.includes(n),
      );
      if (possible && !induction && !counter)
        return (
          !/\b(?:not|never|can't|cannot)\b/.test(queryItem) &&
          relevant &&
          queryItem.endsWith(' ' + patternItem.ability) &&
          !facts.some((x) => x[0] === patternItem.group && x[1] === 'can' && x[2] === patternItem.ability) &&
          !selected.some((x) => patternItem.support.includes(x) || patternItem.against.includes(x))
        );
      if (selected.length) return relevant;
      return continued && memory.topic
        ? memory.topic === patternItem.group && memory.property === patternItem.ability
        : induction;
    });
    if (match) {
      const { group, ability, support, against, unseen } = match;
      const store = (text: string) => say(text, [group, ...support.slice(0, 2)], group, ability);
      const candidate = selected.find((x) => unseen.includes(x)) ?? unseen[0];
      if (against.length)
        return store(
          'There’s an exception. ' +
            cap(against[0]!) +
            ' can’t ' +
            ability +
            ', even though ' +
            list(support.slice(0, 2)) +
            ' can. I’d drop the blanket rule.',
        );
      if (why)
        return store(
          'You told me ' +
            list(support.slice(0, 2)) +
            ' are ' +
            plural(group) +
            '. Both can ' +
            ability +
            '. That’s enough to ask about another one, but it doesn’t settle it.',
        );
      if (counter)
        return store(
          'That’s based on ' +
            support.length +
            ' examples. Test ' +
            (candidate ?? 'a different ' + group) +
            '. If it can’t ' +
            ability +
            ', the pattern has an exception.',
        );
      if (possible || (candidate && selected.includes(candidate)))
        return store(
          'I’d guess ' +
            (candidate && selected.includes(candidate) ? candidate : plural(group)) +
            ' could ' +
            ability +
            '. ' +
            cap(list(support.slice(0, 2))) +
            ' can, but that’s a prediction, not a fact.',
        );
      return store(
        list(support.slice(0, 2)) +
          ' are both ' +
          plural(group) +
          ' and can ' +
          ability +
          '. My hunch is that more ' +
          plural(group) +
          ' can too. How could we test that?',
      );
    }
  }
  if (contrast || (why && continued && !memory.topic)) {
    let focus = selected.filter((x) => facts.some((row) => row[0] === x));
    if (!focus.length && why) focus = memory.terms;
    if (!focus.length && /\b(?:these|they|both|those|the two)\b/.test(queryItem) && book.domain === 'concept')
      focus = unique(facts.map((x) => x[0])).slice(0, 2);
    if (focus.length !== 2) return;
    const [a, b] = focus as [string, string];
    const one = facts.filter((x) => x[0] === a),
      two = facts.filter((x) => x[0] === b);
    const shared = one.filter((x) => !x[3] && two.some((y) => y[1] === x[1] && x[2] === y[2] && !y[3]));
    const apart = one.find((x) => two.some((y) => x[1] === y[1] && x[2] === y[2] && x[3] !== y[3]));
    if (apart) {
      const [yes, negativeTerm] = apart[3] ? [b, a] : [a, b];
      const verb = apart[1] === 'can' ? 'cannot' : apart[1] === 'has' ? 'doesn’t have' : 'isn’t';
      return say(
        explain([yes, apart[1], apart[2]]) + ' but ' + negativeTerm + ' ' + verb + ' ' + apart[2] + '.',
        focus,
      );
    }
    const common = shared.map(
      (x) => ({ kind: 'are types of ', can: 'can ', has: 'have ', is: 'are ', means: 'mean ' })[x[1]] + x[2],
    );
    if (common.length && !/differ|contrast|distinguish/.test(queryItem))
      return say(
        a +
          ' and ' +
          b +
          ' both ' +
          list(common.slice(0, 2)) +
          '.' +
          (shared.length === 1 ? ' That’s the overlap I can verify.' : ''),
        focus,
      );
    const notShared = (x: Fact) => !x[3] && !shared.some((y) => x[1] === y[1] && x[2] === y[2]);
    const left = one.find(notShared),
      right = two.find(notShared);
    if (left && right)
      return say(
        explain([a, left[1], left[2]]) +
          '. ' +
          cap(explain([b, right[1], right[2]])) +
          '. I don’t know whether either trait is exclusive.',
        focus,
      );
    return say('I don’t have a confirmed difference. Which property should we check for both?', focus);
  }
  return;
}
