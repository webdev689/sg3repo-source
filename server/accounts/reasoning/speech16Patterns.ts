// A construction pairs two token sequences. The only variables are X and Y.
// Rules derived from examples are disposable. Erasing or evicting either
// example withdraws its support in both directions without a dependency log.
import { many, third, root, formOf, ing, pastOf } from './speech16Morph.ts';
export { many, third } from './speech16Morph.ts';
import { unique } from './schema.ts';

export type Lesson = [utterance: string, gloss: string, day: number];
export interface Pattern {
  left: string[];
  right: string[];
  evidence: Lesson[];
}
export interface Reading {
  value: string;
  rule: Pattern;
  score: number;
}
const variable = (word: string) => word === 'x' || word === 'y';
const article = /^(?:the|an?)$/;
const structural =
  /^(?:and|or|by|a|an|the|in|of|to|on|is|was|at|are|were|has|have|had|can|will|with|for|not|from|as|when|if|does|do|did|that|this|my|your|it|its|i|we|you|they|he|she)$/;
const shape = (words: string[]) => words.filter(variable).sort().join('');
export function wellPaired(left: string, right: string) {
  const a = left.split(' '),
    b = right.split(' ');
  const form = shape(a);
  // Adjacent slots need an unambiguous separator on the other side.
  const adjacent = (side: string[]) => side.some((word, i) => variable(word) && variable(side[i + 1] ?? ''));
  return (
    left !== right &&
    form === shape(b) &&
    !(adjacent(a) && adjacent(b)) &&
    ['', 'x', 'y', 'xy'].includes(form) &&
    [a, b].every((side) => side.some((word) => !variable(word) && !structural.test(word)))
  );
}
// A pair of distinct, aligned conjugations is evidence for a verb.
// A lone nickname or repeated noun does not license a verb.
function inflection(a: Pattern, b: Pattern): Pattern | undefined {
  if ([a.left, a.right, b.left, b.right].some((side) => side.length !== 1)) return;
  const baseFor = (x: string, y: string) => {
    if (x === y) return;
    const possible = unique([root(x), root(y)]);
    const matches = possible.filter((verb) => {
      const first = formOf(verb, x),
        second = formOf(verb, y);
      return verb.length >= 2 && !structural.test(verb) && !!first && !!second && first !== second;
    });
    return matches.length === 1 ? matches[0] : undefined;
  };
  const from = baseFor(a.left[0]!, b.left[0]!),
    to = baseFor(a.right[0]!, b.right[0]!);
  if (
    !from ||
    !to ||
    from === to ||
    formOf(from, a.left[0]!) !== formOf(to, a.right[0]!) ||
    formOf(from, b.left[0]!) !== formOf(to, b.right[0]!)
  )
    return;
  return { left: [from, 'x'], right: [to, 'x'], evidence: [...a.evidence, ...b.evidence] };
}
const agree = (name: string, past: boolean) =>
  past ? (many(name) && name !== 'i' ? 'were' : 'was') : name === 'i' ? 'am' : many(name) ? 'are' : 'is';

// Align the unchanging words of two examples by longest common subsequence.
// A difference may stand for a noun phrase only if it survives intact, once,
// in each interpretation. This permits reordered roles but no guessed values.
function align(a: string[], b: string[]) {
  const size = Array.from({ length: a.length + 1 }, () => new Uint8Array(b.length + 1));
  const same = (i: number, j: number) => a[i] === b[j] && !article.test(a[i]!);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      size[i]![j] = same(i, j) ? 1 + size[i + 1]![j + 1]! : Math.max(size[i + 1]![j]!, size[i]![j + 1]!);
  const anchors: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (same(i, j)) anchors.push([i++, j++]);
    else if (size[i + 1]![j]! >= size[i]![j + 1]!) i++;
    else j++;
  }
  anchors.push([a.length, b.length]);
  return anchors;
}
function substitute(words: string[], phrase: string[], slot: string) {
  const starts = words.flatMap((_token, i) => (phrase.every((word, j) => word === words[i + j]) ? [i] : []));
  if (starts.length !== 1) return false;
  words.splice(starts[0]!, phrase.length, slot);
  return true;
}
function induce(a: Pattern, b: Pattern): Pattern | undefined {
  const left: string[] = [],
    right = [...a.right],
    check = [...b.right];
  let start = 0,
    other = 0,
    slots = 0;
  for (const [i, j] of align(a.left, b.left)) {
    const one = a.left.slice(start, i),
      two = b.left.slice(other, j);
    if (one.join(' ') === two.join(' ')) left.push(...one);
    else {
      if (
        slots === 2 ||
        [one, two].some((part) => !part.length || part.length > 5 || part.every((word) => structural.test(word)))
      )
        return;
      // An observed pair of neighboring arguments can change together.
      // Split only if each token maps to a distinct unambiguous role on
      // both right sides and the destination supplies a boundary.
      if (!slots && one.length === 2 && two.length === 2 && [...one, ...two].every((w) => !structural.test(w))) {
        const out = right.slice(),
          otherOut = check.slice();
        if (
          substitute(out, [one[0]!], 'x') &&
          substitute(out, [one[1]!], 'y') &&
          substitute(otherOut, [two[0]!], 'x') &&
          substitute(otherOut, [two[1]!], 'y') &&
          Math.abs(out.indexOf('x') - out.indexOf('y')) > 1 &&
          out.join(' ') === otherOut.join(' ')
        ) {
          right.splice(0, right.length, ...out);
          check.splice(0, check.length, ...otherOut);
          left.push('x', 'y');
          slots = 2;
          start = i + 1;
          other = j + 1;
          if (i < a.left.length) left.push(a.left[i]!);
          continue;
        }
      }
      const slot = slots++ ? 'y' : 'x';
      if (!substitute(right, one, slot) || !substitute(check, two, slot)) return;
      left.push(slot);
    }
    if (i < a.left.length) left.push(a.left[i]!);
    start = i + 1;
    other = j + 1;
  }
  if (!slots || right.join(' ') !== check.join(' ') || !wellPaired(left.join(' '), right.join(' '))) return;
  return { left, right, evidence: [...a.evidence, ...b.evidence] };
}
export function patterns(rows: Lesson[]) {
  const rules: Pattern[] = rows.map((row) => ({ left: row[0].split(' '), right: row[1].split(' '), evidence: [row] }));
  const samples = rules.filter((rule) => !shape(rule.left));
  const seen = new Set(rows.map(([a, b]) => a + '|' + b));
  for (const [index, a] of samples.entries())
    for (const b of samples.slice(index + 1)) {
      const merged =
        a.left.length === 1
          ? inflection(a, b)
          : a.left.some((word) => !structural.test(word) && b.left.includes(word))
            ? induce(a, b)
            : undefined;
      if (!merged) continue;
      const key = merged.left.join(' ') + '|' + merged.right.join(' ');
      if (!seen.has(key)) rules.push(merged);
      seen.add(key);
    }
  return rules;
}

// Inflect only the verb, never a name or the fixed tail of a phrasal verb.
const head = (pattern: string[]) => (variable(pattern[0]!) ? 1 : 0);
const canInflect = (pattern: string[]) => {
  const word = pattern[head(pattern)]!;
  return !variable(word) && (!structural.test(word) || /^(?:is|are|was|were|have|has|had)$/.test(word));
};
const badSlot =
  /\b(?:do|does|did|has|have|had|was|is|are|were|can|could|will|would|might|maybe|or|never|not|if|means|mean|because|unless|why|how|when|say|said|didn't|doesn't|won't|can't|no|nothing|without)\b/;
function match(rule: Pattern, words: string[], reverse: boolean, readings: Reading[]) {
  const from = reverse ? rule.right : rule.left,
    to = reverse ? rule.left : rule.right;
  const slots = shape(from).length;
  const bindings = new Map<string, string>();
  const verb = head(from),
    target = head(to);
  const flex = slots && canInflect(from) && canInflect(to);
  const base = flex ? root(from[verb]!) : '';
  function walk(i: number, j: number, tense?: string, aux = '') {
    if (i === from.length) {
      if (j !== words.length) return;
      const output = to.map((word) => bindings.get(word) ?? word);
      if (tense && flex) {
        const translated = root(to[target]!);
        const subject = target ? output[0]! : '';
        const past = tense === 'past' || /^(?:was|were)$/.test(aux);
        output[target] =
          translated === 'be'
            ? agree(subject, past)
            : tense === 'progressive'
              ? (aux ? agree(subject, past) + ' ' : '') + ing(translated)
              : past
                ? pastOf(translated)
                : subject && !many(subject)
                  ? third(translated)
                  : translated;
      }
      const value = output.join(' ');
      if (value !== words.join(' '))
        readings.push({
          value,
          rule,
          score: slots ? (rule.evidence.length === 1 ? 40 : 20) + from.length - slots : 100,
        });
      return;
    }
    if (j >= words.length) return;
    const part = from[i]!;
    if (variable(part)) {
      const max = Math.min(words.length - j - (from.length - i - 1), 5);
      for (let count = 1; count <= max; count++) {
        const phrase = words.slice(j, j + count).join(' ');
        if (
          badSlot.test(phrase) ||
          /^(?:and|or) /.test(phrase) ||
          article.test(phrase) ||
          /(?:^| )(?:an?|the|and)$/.test(phrase)
        )
          continue;
        bindings.set(part, phrase);
        walk(i + 1, j + count, tense, aux);
      }
      return;
    }
    if (i === verb && flex) {
      const word = words[j]!;
      const form = formOf(base, word);
      if (form) walk(i + 1, j + 1, form);
      else if (part === word) walk(i + 1, j + 1);
      if (/^(?:am|is|are|was|were)$/.test(word) && formOf(base, words[j + 1] ?? '') === 'progressive')
        walk(i + 1, j + 2, 'progressive', word);
    } else if (part === words[j]) walk(i + 1, j + 1, tense, aux);
  }
  walk(0, 0);
}
export function translate(rules: Pattern[], input: string, reverse = false) {
  const words = input.split(' '),
    readings: Reading[] = [];
  if (words.length > 20) return [];
  for (const rule of rules) match(rule, words, reverse, readings);
  if (!readings.length) return [];
  const highest = Math.max(...readings.map((row) => row.score));
  const best = readings.filter((row) => row.score === highest);
  return unique(best.map((row) => row.value)).map((value) => best.find((row) => row.value === value)!);
}

// An expressly taught transitive verb licenses subject + verb + object.
// Standalone nominal aliases never acquire transitive or tense behavior.
export function verbPair(left: string, right: string): [string, string] {
  const add = (piece: string) => 'x ' + piece.replace(/^to /, '') + ' y';
  return [add(left), add(right)];
}
export const show = (words: string[]) => words.map((word) => (variable(word) ? word.toUpperCase() : word)).join(' ');
export function identifies(rule: Pattern, key: string) {
  if (!shape(rule.left)) return rule.left.join(' ') === key;
  const phrase = rule.left.filter((word) => !variable(word)).join(' ');
  return (
    phrase === key ||
    rule.left.join(' ') === key ||
    (canInflect(rule.left) && !!formOf(root(rule.left[head(rule.left)]!), key))
  );
}

// A nominal alias is only substituted on token boundaries, never inside a
// name. Prefer the longest phrase and do not feed the output back into this
// pass. In particular a circular pair of aliases terminates immediately.
export function expand(rules: Pattern[], input: string, reverse = false) {
  const terms = rules.filter(
    (rule) => !shape(rule.left) && rule.evidence.length === 1 && rule.left.length <= 4 && rule.right.length <= 5,
  );
  const words = input.split(' ');
  const output: string[] = [];
  const applied: Pattern[] = [];
  for (let i = 0; i < words.length;) {
    let width = 0;
    const matches: Pattern[] = [];
    for (const rule of terms) {
      const from = reverse ? rule.right : rule.left;
      if (from.length < width || !from.every((word, j) => word === words[i + j])) continue;
      if (from.length > width) matches.length = 0;
      width = from.length;
      matches.push(rule);
    }
    if (!matches.length) {
      output.push(words[i++]!);
      continue;
    }
    const values = unique(matches.map((rule) => (reverse ? rule.left : rule.right).join(' ')));
    if (values.length > 1) return { ambiguous: true as const };
    const value = values[0]!;
    if (article.test(output.at(-1) ?? '') && article.test(value.split(' ')[0]!)) output.pop();
    output.push(...value.split(' '));
    applied.push(matches[0]!);
    i += width;
  }
  if (!applied.length || output.length > 20) return;
  return { ambiguous: false as const, value: output.join(' '), rule: applied[0]! };
}
