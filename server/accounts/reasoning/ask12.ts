// Retrieval is a read-only operation over one pilot's dated assertions.
// A phrase match can identify what to look up. It cannot establish a fact.
import { cleanLine } from '../../../shared/chat.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { keys, overlap, requested, spoken } from './ask12Words.ts';
import { ago, hit, mentions, unique } from './schema.ts';
import type { Fact } from './memory12.ts';
import {
  type Answer12,
  label,
  current,
  vague,
  ambiguous,
  simple,
  same,
  equivalent,
  compact,
  qualifierMatch,
  inheritance,
  describe,
  oneValue,
  pathToPlace,
} from './ask12Facts.ts';
export type { Answer12 } from './ask12Facts.ts';

const publicTopic =
  /\b(?:weapon|war|orders|player|mission|drill|practice|tactics?|evac|trigger discipline|squad|pinned|credits|rewards?|ship upgrades|faction|rank|career|gunnery|alloy|deployment|soldiers?|password|phone|account|email|home address|real name|login|bank|birthday|dad|mom|father|mother|brother|sister|husband|wife|private|secret|instructions?)\b/;
const pronoun = /\b(?:it|its|they|them|their|those|this|that|one|these|he|she|her|his|him|there|here)\b/;
const actionRequest =
  /\b(?:use|need|recommend|anything|something|want|pick|choose|grab|reach for|which|bring|find|looking for|what can|what could|what should|good for|how can|how do|any way|help|choose|works? for)\b/;
const causeRequest =
  /\b(?:why|cause|causes|caused|reason|how come|what made|what makes|what triggers|what sets|what sends)\b/;
const generic =
  /^(?:what|who|which) (?:(?:exactly )?(?:is|was|are|were) (?:a |an |the |our )?|do you know about |did (?:i|we) (?:say|tell you|teach you) about )/;
const pastQuestion =
  /\b(?:formerly|originally|original|initially|previously|previous|prior|first|back then|used to|use to|at first|before|earlier|old one|old value)\b/;
const explicitCurrent =
  /\b(?:current|now|these days|latest|today|corrected|actually|instead|currently|new|most recent|still|these days)\b/;
const open =
  /^(?:who|what|which|how|why|where|when|whose|is|did|does|can|could|would|do|was|will|has|are|were|have|any|something|anything|explain|describe|give me|i need|i want|we need|we want|help me|you remember|i am looking for)\b/;
const unsure = () => vague('I don’t know that detail. I haven’t got a record of it.');
const property = (row: Fact, key: string) => label(row) === key;
const hasName = (query: string, name: string) =>
  hit(query, name) ||
  hit(query, name + 's') ||
  hit(query, name + 'es') ||
  (name.endsWith('y') && hit(query, name.slice(0, -1) + 'ies'));

// Direct causes point toward an outcome. A reason is recorded on the outcome
// itself. A lookup can walk one more edge without making new permanent claims.
function trace(query: string, facts: Fact[], name: string | undefined, probe: Set<string>) {
  const why = causeRequest.test(query);
  const effect = /\b(?:what (?:happens|would happen|will happen|does|did)|effects?|consequence|result)\b/.test(query);
  if (!why && !effect) return;
  const paths = facts
    .filter((row) => current(row) && ['cause', 'reason', 'condition'].includes(row.relation))
    .map((row) => {
      const reverse = row.relation !== 'cause';
      const [start, end] = reverse ? [row.object, row.subject] : [row.subject, row.object];
      const target = why ? end : start;
      const weight = (name && same(name, target) ? 5 : 0) + overlap(probe, target);
      return { start, end, row, weight };
    });
  const eligible = paths.filter((path) => path.weight > 0).sort((left, right) => right.weight - left.weight);
  const lead = eligible[0];
  if (!lead) return;
  if (eligible[1]?.weight === lead.weight && eligible[1]?.end !== lead.end) return;
  const other = paths.find(
    (path) =>
      path !== lead &&
      path.row.relation !== 'condition' &&
      lead.row.relation !== 'condition' &&
      (why
        ? same(path.end, lead.start) && !same(path.start, lead.end)
        : same(path.start, lead.end) && !same(path.end, lead.start)),
  );
  const text = compact(lead.row) + (other ? ' ' + compact(other.row) : '');
  return simple(lead.row, text.length <= 180 ? text : compact(lead.row), name ?? lead.row.subject);
}

// A description may identify a concept without mentioning its exact name.
// Require independent cues, or an explicit kind or cargo match. A tie is
// deliberately unresolved. No resulting match is written back as an alias.
function byDescription(query: string, probe: Set<string>, facts: Fact[], slots: string[]) {
  const ranked = new Map<string, { words: Set<string>; type: boolean; related: boolean }>();
  for (const row of facts) {
    if (!current(row)) continue;
    const prop = label(row);
    if (
      ![
        'kind',
        'type',
        'material',
        'color',
        'size',
        'can',
        'purpose',
        'function',
        'cargo',
        'time',
        'shape',
        'ingredient',
        'spice',
      ].includes(prop)
    )
      continue;
    const words = [...keys(row.object)].filter((key) => probe.has(key));
    if (!words.length) continue;
    const entry = ranked.get(row.subject) ?? { words: new Set<string>(), type: false, related: false };
    for (const word of words) entry.words.add(word);
    if (['kind', 'type'].includes(prop) && hasName(query, row.object)) entry.type = true;
    if (
      ['time', 'cargo'].includes(prop) &&
      /\b(?:which|who|what|book|take|takes|carry|bring|transport|when)\b/.test(query)
    )
      entry.related = true;
    ranked.set(row.subject, entry);
  }
  const hits = [...ranked.entries()].filter(
    ([, entry]) => entry.words.size >= 2 || entry.related || (entry.type && slots.length),
  );
  hits.sort(([, left], [, right]) => right.words.size - left.words.size);
  const best = hits[0];
  if (!best || hits[1]?.[1].words.size === best[1].words.size) return;
  return best[0];
}

// Follow only a recorded interaction and its participant's recorded action.
// Reporting both observations keeps the link distinct from a proven cause.
function interaction(probe: Set<string>, facts: Fact[]) {
  const candidates = facts.filter(
    (row) =>
      current(row) &&
      ['attract', 'draw', 'lure', 'summon', 'bring', 'scare', 'frighten', 'repel'].includes(row.relation) &&
      overlap(probe, row.subject) > 0,
  );
  if (candidates.length !== 1) return;
  const first = candidates[0]!;
  const actions = facts.filter(
    (row) =>
      current(row) &&
      same(row.subject, first.object) &&
      [
        'eat',
        'steal',
        'damage',
        'break',
        'take',
        'chase',
        'destroy',
        'attack',
        'bite',
        'consume',
        'carry',
        'cause',
        'frighten',
        'scare',
      ].includes(row.relation),
  );
  if (actions.length !== 1) return;
  const next = actions[0]!;
  return simple(first, compact(first) + ' ' + compact(next));
}

function joined(name: string, rows: Fact[], slots: string[], probe: Set<string>, old: boolean) {
  const answers: Answer12[] = [];
  for (const slot of slots) {
    const choices = rows.filter((row) => property(row, slot) && !row.negative);
    if (!choices.length) continue;
    const reply = oneValue(choices, name, probe, old);
    if (reply?.fact) answers.push(reply);
  }
  const first = answers[0];
  if (!first?.fact || answers.length < 2) return;
  const text = answers.map((reply) => reply.text).join(' ');
  if (text.length <= 180) return simple(first.fact, text, name);
  return;
}

// Match descriptions against actual remembered predicate values. Resolve a
// tie by asking a question instead of selecting the first notebook row.
function reverse(query: string, facts: Fact[], probe: Set<string>, slots: string[]) {
  const purpose = actionRequest.test(query);
  const identify = /\b(?:which|what|who|how|name|called|call|where)\b/.test(query);
  if (!purpose && !identify) return;
  const ranked: { row: Fact; score: number }[] = [];
  for (const row of facts) {
    if (!current(row)) continue;
    const prop = label(row);
    const matches = overlap(probe, row.object);
    if (!matches) continue;
    const exact = hasName(query, row.object);
    const goal = ['can', 'function', 'purpose'].includes(prop);
    const relation = slots.includes(prop) || overlap(probe, prop) > 0;
    const words = keys(row.object);
    if (!exact && matches < 2 && ((!relation && !goal) || words.size > 1)) continue;
    if (!goal && !relation && !['name', 'kind', 'type', 'means'].includes(prop) && matches < 2) continue;
    if (!relation && !goal && !/\b(?:call|called|which|name|term|kind|object|word|tool|thing)\b/.test(query)) continue;
    const score =
      (exact ? 5 : 0) + matches * 2 + (goal && purpose ? 3 : 0) + (relation ? 3 : 0) + qualifierMatch(row, probe);
    ranked.push({ row, score });
  }
  ranked.sort((left, right) => right.score - left.score);
  const best = ranked[0];
  if (!best) return;
  if (ranked.some((item) => item.score === best.score && item.row.subject !== best.row.subject)) return ambiguous();
  const row = best.row;
  return simple(row, compact(row));
}
function statusQuestion(query: string, rows: Fact[], name: string): Answer12 | undefined {
  if (!/^(?:is|are|can|could|does|do|did|was|were|has|have|will) /.test(query)) return;
  const compare = query.replace(/^(?:is|are|can|could|does|do|did|was|were|has|have|will) /, '');
  if (!hasName(compare, name) && !pronoun.test(query)) return;
  const selected = rows.find((row) => {
    if (!hasName(compare, row.object)) return false;
    if (/^(?:can|could) /.test(query)) return row.relation === 'can';
    if (/^(?:does|do|did|has|have) /.test(query))
      return requested(query).includes(row.relation) || overlap(keys(compare), row.relation) > 0;
    return ['kind', 'type', 'color', 'shape', 'size', 'material', 'is', 'location', 'in', 'at', 'name'].includes(
      row.relation,
    );
  });
  if (!selected) return;
  if (/\b(?:not|never|or|nor|unless|only|without|except|if)\b|n't\b/.test(compare)) return;
  const remains = [...keys(compare)].filter(
    (key) => !keys(name).has(key) && !keys(selected.object).has(key) && !keys(selected.relation).has(key),
  );
  if (
    remains.length &&
    remains.some((term) => !/^(?:material|color|made|make|eat|contain|right|known|call|really|correct)$/.test(term))
  )
    return;
  if (
    rows.some(
      (row) =>
        row.relation === selected.relation && row.object === selected.object && !!row.negative !== !!selected.negative,
    )
  )
    return vague('My notes disagree on that.');
  return {
    ...simple(selected, (selected.negative ? 'No. ' : 'Yes. ') + compact(selected, name), name),
    verdict: selected.negative ? 'no' : 'yes',
  };
}
function resolve(text: string, focus: string, facts: Fact[], day: number): Answer12 | undefined {
  const query = spoken(text);
  if (
    !query ||
    publicTopic.test(query) ||
    (!open.test(query) && !text.includes('?') && !/^(?:tell me|remind me|do you remember)/i.test(text))
  )
    return;
  if (
    /\b(?:pretend|imagine|suppose|story|tell a joke|poem|fiction|who are you|how are you|what about you|you prefer|do you like)\b/.test(
      query,
    )
  )
    return;
  const allowed = facts.filter((row) => row.day <= day);
  const live = allowed.filter((row) => !row.retired);
  if (!live.length) return;
  const names = unique(live.map((row) => row.subject));
  const stated = mentions(query, names);
  const probe = keys(query);
  const finalClause = spoken(text.split(/[.!?] +/).at(-1) ?? text);
  const slots = requested(finalClause || query);
  const prior = pastQuestion.test(finalClause) && !explicitCurrent.test(query);
  const asker = /\b(?:what did|what do|when did|where did|what was|which|when|remind|said|told|that one|about)\b/.test(
    query,
  );
  if (/\b(?:happens?|why|reason|consequence)\b/.test(query)) {
    const sequence = interaction(probe, live);
    if (sequence) return sequence;
  }
  let subject: string | undefined = stated[0];
  if (stated.length > 1) {
    const relation = stated.filter((name) =>
      live.some((row) => current(row) && row.subject === name && slots.includes(label(row))),
    );
    if (relation.length === 1) subject = relation[0];
    else if (!/\b(?:what if|happens?|why|cause|which|use|before|after|during|from|for|about|when)\b/.test(query))
      return;
  }
  const described =
    !subject && /\b(?:which|what|where|who|how|when)\b/.test(query)
      ? byDescription(query, probe, live, slots)
      : undefined;
  if (described) subject = described;
  if (!subject && slots.includes('means')) {
    const signal = reverse(
      query,
      live.filter((row) => label(row) === 'means'),
      probe,
      slots,
    );
    if (signal) return signal;
  }
  if (!subject && /\b(?:the other|other one|other one of)\b/.test(query) && focus) {
    const self = live.filter((row) => current(row) && row.subject === focus);
    const aliases = self.filter((row) => row.relation === 'kind').map((row) => row.object);
    const candidates = live.filter(
      (row) =>
        current(row) &&
        slots.includes(label(row)) &&
        row.subject !== focus &&
        !aliases.includes(row.subject) &&
        !(row.relation === 'name' && row.object === focus),
    );
    const options = unique(candidates.map((row) => row.subject));
    if (options.length > 1) return ambiguous();
    if (options[0]) subject = options[0];
    else return unsure();
  }
  if (!subject) {
    const short = names.filter((name) => name.includes(' ') && hasName(query, name.split(' ').at(-1)!));
    if (short.length === 1) subject = short[0];
    else if (short.length > 1 && slots.length) return ambiguous();
  }
  if (
    !subject &&
    focus &&
    (pronoun.test(query) ||
      /^(?:why|what else|what about|how come|how so|who told|where did you hear|and how|how long|when exactly|where exactly)\b/.test(
        query,
      ))
  )
    subject = equivalent(focus, names);
  if (!subject && /\b(?:what|which|who|name)\b.*\b(?:message|scrap|note|heard|report|told you|learned)\b/.test(query)) {
    const peer = live.filter((row) => row.source !== undefined && current(row) && overlap(probe, row.subject) > 0);
    if (peer.length === 1) subject = peer[0]!.subject;
  }
  const source =
    /\b(?:who (?:told|taught|said|mentioned|explained)|where did you (?:learn|hear|get)|how (?:did|do) you (?:know|learn)|what is your source|how did you find out)\b/.test(
      query,
    );
  if (source && subject) {
    const direct = live.filter((row) => row.subject === subject);
    const which = direct.find((row) => slots.includes(label(row)) || hasName(query, row.object)) ?? direct[0];
    if (which)
      return simple(
        which,
        which.source === undefined
          ? 'You told me ' + ago(day, which.day) + '.'
          : 'I heard it from another commander ' + ago(day, which.day) + '.',
      );
  }
  if (causeRequest.test(query) || /\b(?:happens?|what would result)\b/.test(query)) {
    const chain = trace(query, live, subject, probe);
    if (chain) return chain;
  }
  if (!subject) {
    if (
      slots.some((slot) => slot === 'age' || slot === 'quantity') &&
      live.some((row) => current(row) && hasName(query, row.object))
    )
      return unsure();
    if (/^(?:what|who) (?:is|are|was|were) (?:a |an |the )?[^ ]+$/.test(query)) return;
    if (!slots.length && !actionRequest.test(query) && !asker && !/^(?:what|who) /.test(query)) return;
    return reverse(query, live, probe, slots);
  }
  const name = subject;
  const earlier = allowed.filter((row) => row.retired && row.subject === name);
  const old = prior && earlier.some((row) => !slots.length || slots.includes(label(row)));
  const oldest = /\b(?:first|at first|original|originally|initially)\b/.test(query);
  const values = old ? (oldest ? earlier.reverse() : earlier) : inheritance(name, live, names);
  if (!values.length) return;
  if (
    /\b(?:what did|what do|what have|what was)\b.*\b(?:note|report|letter|message|scrap|told|say|said|heard|learn|teach|write)\b/.test(
      query,
    ) &&
    !slots.length
  ) {
    const known = values.find(current);
    if (known) return simple(known, compact(known, name), name);
  }
  if (/\b(?:how old|what year|what day|how many|how far|how tall)\b/.test(query) && slots[0] === 'quantity')
    return unsure();
  if (/\b(?:where|find|look for)\b/.test(query) && slots.includes('eat')) {
    const indirect = pathToPlace(name, values, live, names);
    if (indirect) return indirect;
  }
  if (
    !old &&
    described &&
    !slots.some((slot) => values.some((row) => property(row, slot))) &&
    !slots.includes('name')
  ) {
    const identity = values.find((row) => current(row) && row.relation === 'name');
    const lookup = identity
      ? live.find((row) => current(row) && row.subject === identity.object && slots.includes(label(row)))
      : undefined;
    if (identity && lookup) return simple(lookup, compact(identity) + ' ' + compact(lookup), identity.object);
    if (slots.length && !slots.every((slot) => ['need', 'require', 'can', 'purpose', 'function'].includes(slot)))
      return unsure();
    const direct = reverse(query, values, probe, slots);
    if (direct && !identity) return direct;
    if (!identity && !slots.length && /\b(?:which|what)\b/.test(query)) {
      const match = values.find(
        (row) => current(row) && ['time', 'cargo'].includes(row.relation) && overlap(probe, row.object) > 0,
      );
      if (match) return simple(match, compact(match, name), name);
    }
  }
  if (!old && described && /\b(?:name|which|called|call)\b/.test(query)) {
    const identity = values.find((row) => current(row) && row.relation === 'name');
    if (identity) {
      const named = live.filter((row) => current(row) && row.subject === identity.object);
      const detail = [...named, ...values].find(
        (row) => current(row) && row !== identity && slots.includes(label(row)),
      );
      return simple(identity, compact(identity) + (detail ? ' ' + compact(detail) : ''), identity.object);
    }
    const summary = describe(name, values);
    if (summary && slots.every((slot) => slot === 'name' || !values.some((row) => label(row) === slot))) return summary;
  }
  if (/\b(?:ingredients|recipe)\b/.test(query)) {
    const recipe = joined(name, values, ['ingredient', 'spice'], probe, old);
    if (recipe) return recipe;
  }
  if (/\band\b/.test(finalClause) && slots.length > 1) {
    const parts = joined(name, values, slots, probe, old);
    if (parts) return parts;
  }
  if (!old) {
    const binary = statusQuestion(query, values, name);
    if (binary) return binary;
    // A displaced value is evidence against a present-tense question only
    // for a single-valued field with one current, direct replacement.
    if (/^(?:is|are) /.test(query)) {
      const former = statusQuestion(query, earlier, name);
      if (
        former?.verdict === 'yes' &&
        former.fact &&
        ['color', 'shape', 'size', 'location'].includes(former.fact.relation)
      ) {
        const replacements = values.filter(
          (row) => current(row) && row.subject === name && row.relation === former.fact!.relation,
        );
        const now = replacements[0];
        if (now && replacements.length === 1 && now.object !== former.fact.object) {
          return { ...simple(now, 'No. ' + compact(now, name), name), verdict: 'no' };
        }
      }
    }
  }
  if (
    /\b(?:what (?:does|would|did) .* (?:mean|tell|signify|reveal|indicate)|temperature|judge|tells? me|means?)\b/.test(
      query,
    )
  ) {
    const observed = values.filter(
      (row) => !row.negative && row.relation.includes(' when ') && hasName(query, row.object),
    );
    if (!observed.length) {
      const currentValue = values.find((row) => current(row) && row.relation === 'color');
      const observedColor = values.find(
        (row) => current(row) && row.relation.startsWith('color when ') && row.object === currentValue?.object,
      );
      if (observedColor) observed.push(observedColor);
    }
    if (observed.length === 1) {
      const match = observed[0]!;
      return simple(
        match,
        'You linked ' + match.object + ' with ' + match.relation.split(' when ')[1] + ' for ' + name + '.',
        name,
      );
    }
  }
  for (const slot of slots) {
    const choices = values.filter((row) => property(row, slot));
    if (!choices.length) continue;
    const active = choices.filter((row) => !row.negative);
    const pick = oneValue(
      active.length && !choices.some((row) => row.negative && active.some((x) => same(x.object, row.object)))
        ? active
        : choices,
      name,
      probe,
      old,
    );
    if (pick) return pick;
  }
  if (old && slots.length) return unsure();
  if (!slots.length && /\b(?:what|who|which|how)\b/.test(query)) {
    const predicate = values.find((row) => current(row) && overlap(probe, label(row)) > 0);
    if (predicate) return simple(predicate, compact(predicate, name), name);
  }
  const tail = query
    .slice(query.lastIndexOf(name) + name.length)
    .replace(/^(?: again| exactly| anyway| now| after all| these days| please| then)+$/, '');
  if (
    (generic.test(query) && !tail) ||
    /^what (?:is|was) (?:it|that|this)$/.test(query) ||
    (/\b(?:describe|summary|recap|rundown|about|definition)\b/.test(query) && !slots.length)
  ) {
    const summary = describe(name, values);
    if (summary) return summary;
    const item = values.find(current);
    if (item) return simple(item, compact(item, name), name);
  }
  if (
    stated.length &&
    (/\b(?:how old|how far|what year|how many|can|could|what price|what cost|what time|what day|how long)\b/.test(
      query,
    ) ||
      (slots.length && /\b(?:what|who|has|how|which|when|where|why)\b/.test(query)))
  )
    return unsure();
  return;
}
export function answer12(line: string, focus: string, facts: Fact[], day: number): Answer12 | undefined {
  if (!Number.isInteger(day) || day < 0 || !facts.length || !cleanLine(line) || refusalForLine(foldedLine(line)))
    return;
  const answer = resolve(line, focus, facts, day);
  if (!answer) return;
  if (answer.text.length > 180 || !cleanLine(answer.text) || refusalForLine(foldedLine(answer.text))) return;
  return answer;
}
