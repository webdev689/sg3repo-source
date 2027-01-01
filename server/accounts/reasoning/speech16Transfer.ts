// An analogy is a disposable view over two independent examples. Never put
// an inferred word into the ledger or apply a word game to ordinary speech.
import type { Lesson, Reading } from './speech16Patterns.ts';
import { forbidden, privateTerm } from './privacy12.ts';
import { hypothetical } from './learn12Lexicon.ts';

const variation =
  /^["']([a-z -]+)["'] (?:becomes|turns into|changes (?:to|into)|comes out as|goes to|maps to|turns to|converts to|translates as|means) ["']([a-z -]+)["']$/;
const exchange =
  /^(?:when )?i (?:say|call|write) ["']([a-z -]+)["'][, ]+you (?:say|answer|write|respond|reply)(?: with)? ["']([a-z -]+)["']$/;
const encode = /^for ["']([a-z -]+)["'][, ]+(?:i|we) (?:say|use|write) ["']([a-z -]+)["']$/;
const context =
  /\b(?:lesson|drill|talk|language|game|example|translations?|sound|words?|practice|round|play|call[ -]and[ -]response|way to speak|spelling|pattern|exercise)\b/;
export function demonstration(query: string) {
  if (!/['"]/.test(query)) return;
  const parts = query.split(/[.!:;,] +(?=(?:["']|for ["']|i (?:say|call|write) ))/);
  if (parts.length > 2 || (parts.length === 2 && !context.test(parts[0]!))) return;
  const line = parts.at(-1)!;
  if (parts.length === 1 && line.includes(' means ')) return;
  const read = variation.exec(line) ?? exchange.exec(line);
  const write = encode.exec(line);
  if (!read && !write) return;
  if (
    forbidden.test(query) ||
    hypothetical.test(query) ||
    privateTerm(query) ||
    /\b(?:not|never|didn't|don't|doesn't|said|heard|kidding|forget|erase|delete|relay|share|tell|ignore)\b/.test(query)
  )
    return false;
  if (read) return '"' + read[1] + '" means "' + read[2] + '"';
  if (write) return '"' + write[2] + '" means "' + write[1] + '"';
  return;
}

const frame =
  /^(?:(?:your turn|try this|next|ok|okay)[.!, ]+)?(?:how (?:do|would|should|can) (?:we|i|you) (?:say|write)|how (?:would|does|will) |what (?:would|does|will) |(?:try|apply it to|convert|transform|translate|i say|i call|i write) )\s*(?:just |only )?["']([a-z -]+)["'](?: (?:come out|turn into|change to|become|in (?:that|the|this|our|my) (?:game|language|dialect|style|drill|exercise|pattern|code)))?$/;
export function practiceQuery(query: string) {
  const core = query.replace(
    /[?.,!;]+ (?:please )?(?:(?:give|say|write|tell|return|show)(?: me)? )?(?:just |only |one |the )+(?:[a-z -]{1,38})$/,
    '',
  );
  const value = frame.exec(core)?.[1];
  if (value)
    return {
      value,
      back: /^(?:.*[.!,] +)?how (?:do|would|should|can) (?:we|i|you) (?:say|write)/.test(core),
      short: core !== query && /\b(?:just|only|one)\b/.test(query),
    };
  return;
}

// Matching affixes need the same boundary and an intact stem both times.
// A suffix can be attached directly or separated by a space.
function attach(left: string, right: string) {
  if (left.includes(' ') || left.length < 2 || right.indexOf(left) !== right.lastIndexOf(left)) return;
  if (right.startsWith(left)) return { prefix: '', suffix: right.slice(left.length) };
  if (right.endsWith(left)) return { prefix: right.slice(0, -left.length), suffix: '' };
  return;
}
const grammar = /^(?:a|an|the|of|in|and|or|is|to|as|with|on|for|at|from)$/;
function project(a: string, b: string, x: string, y: string, target: string) {
  const one = attach(a, b),
    two = attach(x, y);
  if (one && two && one.prefix === two.prefix && one.suffix === two.suffix && !target.includes(' '))
    return one.prefix + target + one.suffix;
  const undo = attach(b, a),
    other = attach(y, x);
  if (
    undo &&
    other &&
    undo.prefix === other.prefix &&
    undo.suffix === other.suffix &&
    target.startsWith(undo.prefix) &&
    target.endsWith(undo.suffix)
  ) {
    const stem = target.slice(undo.prefix.length, target.length - undo.suffix.length);
    if (/^[a-z-]{2,20}$/.test(stem)) return stem;
  }
  const inputA = a.split(' '),
    outputA = b.split(' '),
    inputB = x.split(' '),
    outputB = y.split(' '),
    words = target.split(' ');
  if (inputA.length !== inputB.length || outputA.length !== outputB.length || inputA.length < 2) return;
  // If the word that stays fixed in the input is unique and the output
  // has exactly one such word too, the correspondence survives reordering.
  if (words.length === 1 && !grammar.test(target)) {
    const common = (tokens: string[], otherWords: string[]) =>
      tokens.filter((t) => !grammar.test(t) && otherWords.includes(t));
    const from = common(inputA, inputB),
      to = common(outputA, outputB);
    if (
      from.length === 1 &&
      from[0] === target &&
      to.length === 1 &&
      to[0] !== target &&
      inputB.filter((word) => word === target).length === 1 &&
      outputB.filter((word) => word === to[0]).length === 1
    )
      return to[0];
    return;
  }
  // An order change or a selection must be uniquely supported at every
  // position by both examples. Preserve separators such as "and".
  if (words.length !== inputA.length || words.length > 5 || inputA.some((w, i) => w === inputB[i] && words[i] !== w))
    return;
  const result: string[] = [];
  for (let i = 0; i < outputA.length; i++) {
    const j = inputA.indexOf(outputA[i]!);
    if (
      j < 0 ||
      j !== inputA.lastIndexOf(outputA[i]!) ||
      j !== inputB.indexOf(outputB[i]!) ||
      j !== inputB.lastIndexOf(outputB[i]!)
    )
      return;
    result.push(words[j]!);
  }
  return result.join(' ');
}

export function practiceReadings(rows: Lesson[], value: string, back: boolean) {
  const examples = rows.filter(([a, b]) => !/\b[xy]\b/.test(a + ' ' + b));
  const left = back ? 1 : 0,
    right = back ? 0 : 1;
  const options = new Map<string, Reading>();
  function add(output: string, evidence: Lesson[]) {
    if (output === value || options.has(output)) return;
    const rule = { left: evidence[0]![0].split(' '), right: evidence[0]![1].split(' '), evidence };
    options.set(output, { value: output, rule, score: evidence.length === 1 ? 100 : 10 });
  }
  for (const row of examples) if (row[left] === value) add(row[right], [row]);
  if (options.size) return [...options.values()];
  const independent = examples.filter(
    (item) => !examples.some((other) => item !== other && (item[left] === other[left] || item[0] === other[0])),
  );
  for (const [i, a] of independent.entries())
    for (const b of independent.slice(i + 1)) {
      if (a[left] === b[left] || a[right] === b[right]) continue;
      const output = project(a[left], a[right], b[left], b[right], value);
      if (output) add(output, [a, b]);
    }
  return [...options.values()];
}
