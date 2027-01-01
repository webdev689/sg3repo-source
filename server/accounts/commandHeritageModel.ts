// An editor supplies examples for a subject, never a player transcript. The
// nearest example identifies the question. Only approved lines or the pilot's
// own record can supply the answer. A close vote goes back to ordinary chat.
import { FACTION_NAMES, type Foundry } from '../../shared/armory.ts';
import { cleanLine } from '../../shared/chat.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { normalize, people, privateData } from './commandCasualRead.ts';

const personal = [
  'ambition',
  'progress',
  'routine',
  'tradition',
  'expression',
  'trends',
  'usual',
  'reputation',
  'memory',
  'opinion',
  'pledge',
  'title',
  'cosmetic',
] as const;
interface Subject {
  questions: string[];
  source?: string;
  answers?: string[];
  views?: Record<Foundry, string>;
}
const row = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && !!value && !Array.isArray(value);
const approved = (text: unknown): text is string =>
  typeof text === 'string' &&
  !!text &&
  cleanLine(text) === text &&
  !privateData.test(text.toLowerCase()) &&
  !people.test(text.toLowerCase()) &&
  !refusalForLine(foldedLine(text));
const list = (values: unknown, max: number): values is string[] =>
  Array.isArray(values) && values.length > 0 && values.length <= max && values.every(approved);
const factions = Object.keys(FACTION_NAMES);
function valid(name: string, data: unknown): data is Subject {
  if (!row(data) || !list(data['questions'], 32)) return false;
  if (personal.some((key) => key === name)) return Object.keys(data).length === 1;
  if (
    !Object.keys(data).every((key) => ['questions', 'source', 'answers', 'views'].includes(key)) ||
    !approved(data['source']) ||
    !list(data['answers'], 8)
  )
    return false;
  const views = data['views'];
  return (
    views === undefined ||
    (row(views) &&
      Object.keys(views).length === factions.length &&
      factions.every((faction) => approved(views[faction])))
  );
}

// Compute document frequency by subject. Repeating one example, or adding
// twenty ways to ask it, never gives a subject twenty votes.
const common = new Set(
  "a an and any are as at about can could describe did do does explain for have how i in is it me of on or please tell the to was we were what what's when where which who who's why will would you your".split(
    ' ',
  ),
);
function terms(line: string) {
  return new Set(
    (line.match(/[a-z]+(?:'[a-z]+)?/g) ?? [])
      .filter((word) => !common.has(word))
      .map((word) => word.replace(/'s$/, '').replace(/([a-z]{3}[^siu])s$/, '$1')),
  );
}

export function studyHeritage(source: unknown) {
  if (!row(source) || !Object.keys(source).length || Object.keys(source).length > 96)
    throw Error('Expected a bounded set of Company subjects.');
  const subjects = new Map<string, Subject>();
  const exact = new Map<string, string>();
  const counts = new Map<string, number>();
  const examples: { name: string; words: Set<string> }[] = [];
  for (const [name, entry] of Object.entries(source)) {
    if (!/^[a-z]{2,24}$/.test(name) || !valid(name, entry)) throw Error('Invalid Company subject: ' + name);
    const vocabulary = new Set<string>();
    for (const raw of entry.questions) {
      const line = normalize(raw);
      const words = terms(line);
      if (!words.size || (exact.has(line) && exact.get(line) !== name))
        throw Error('Conflicting or empty Company question: ' + raw);
      exact.set(line, name);
      for (const word of words) vocabulary.add(word);
      examples.push({ name, words });
    }
    subjects.set(name, entry);
    for (const word of vocabulary) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const weights = new Map<string, number>();
  for (const [word, count] of counts) weights.set(word, 1 + Math.log((subjects.size + 1) / (count + 1)));
  const unseen = 1 + Math.log(subjects.size + 1);
  function weight(words: Set<string>) {
    let total = 0;
    for (const word of words) total += weights.get(word) ?? unseen;
    return total;
  }
  const rows = examples.map(({ name, words }) => ({ name, words, total: weight(words) }));
  const classify = (prompt: string) => {
    const line = normalize(prompt);
    if (exact.has(line)) return exact.get(line);
    // Sentences, orders and private lessons stay on their existing paths.
    if (
      !/^(?:what|why|who|when|where|how|which|do|did|does|about|is|are|have|can you|could you|explain|describe|any|your)\b/.test(
        line,
      ) ||
      /[.!?;:]|\b(?:my|mine|we|forget|remember that|teach|send|order|orders|roleplay|pretend|imagine|suppose|what if|if i|share|message|actually)\b/.test(
        line,
      )
    )
      return;
    const query = terms(line);
    if (!query.size || query.size > 12) return;
    const size = weight(query);
    const votes = new Map<string, number>();
    for (const { name, words, total } of rows) {
      let overlap = 0;
      for (const word of query) if (words.has(word)) overlap += weights.get(word)!;
      // Weighted Dice similarity penalizes missing words on either side.
      const score = (2 * overlap) / (size + total);
      if (score > (votes.get(name) ?? 0)) votes.set(name, score);
    }
    const [best, next] = [...votes].sort((a, b) => b[1] - a[1]);
    if (best && best[1] >= 0.72 && best[1] - (next?.[1] ?? 0) >= 0.09) return best[0];
    return;
  };
  return { classify, subjects };
}
