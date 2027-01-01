// Owner-scoped language memory. The caller owns identity, privacy, moderation and the opportunity to speak.
// Nothing here grants a game action, reads public chatter or sends a statement to a peer on its own.
import { POPULATION } from '../../shared/commanders.ts';
import {
  allowedSubject,
  article,
  asLine,
  capital,
  isRelation,
  phrase,
  sameValue,
  type Predicate,
  type Relation,
  type Statement,
} from './commandConceptGrammar.ts';

export type Fact = [...Statement, day: number, via: number[]];
export interface Concepts {
  facts: Fact[];
  focus?: string;
  last?: [Relation, string];
  pending?: Relation;
  asked?: string[];
  // Names and substances, which the player gave without an article.
  bare?: string[];
}
export interface ConceptResult {
  text: string;
  kind: 'learn' | 'answer' | 'unknown' | 'question' | 'correction' | 'conflict';
  subject?: string;
  answer?: string;
  depth?: number;
  source?: number;
}
export function concepts(): Concepts {
  return { facts: [] };
}
export function conceptForget(state: Concepts): void {
  delete state.focus;
  delete state.last;
  delete state.pending;
}
export const isPilot = (id: unknown): id is number =>
  typeof id === 'number' && Number.isInteger(id) && id >= 0 && id < POPULATION;
const validDay = (day: unknown): day is number => typeof day === 'number' && Number.isSafeInteger(day) && day >= 0;
const cap = 48,
  reach = 9;
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function pathOk(value: unknown): value is number[] {
  return Array.isArray(value) && value.length <= reach && value.every(isPilot) && new Set(value).size === value.length;
}
export function wellFormed(value: unknown): value is Fact {
  if (!Array.isArray(value) || value.length !== 6) return false;
  const [subject, verb, object, negated, day, via] = value as unknown[];
  return (
    allowedSubject(subject) &&
    isRelation(verb) &&
    phrase(object) &&
    (verb !== 'kind' || (allowedSubject(object) && subject !== object)) &&
    typeof negated === 'boolean' &&
    validDay(day) &&
    pathOk(via)
  );
}
export function validConcepts(value: unknown): value is Concepts {
  if (!record(value)) return false;
  const { facts, focus, last, pending, asked, bare } = value;
  return (
    Object.keys(value).every((key) => ['facts', 'focus', 'last', 'pending', 'asked', 'bare'].includes(key)) &&
    Array.isArray(facts) &&
    facts.length <= cap &&
    facts.every(wellFormed) &&
    (focus === undefined || allowedSubject(focus)) &&
    (pending === undefined || (focus !== undefined && isRelation(pending))) &&
    (last === undefined ||
      (focus !== undefined && Array.isArray(last) && last.length === 2 && isRelation(last[0]) && phrase(last[1]))) &&
    (bare === undefined || (Array.isArray(bare) && bare.length <= 12 && bare.every(allowedSubject))) &&
    (asked === undefined ||
      (Array.isArray(asked) &&
        asked.length <= 6 &&
        asked.every(
          (entry) =>
            typeof entry === 'string' && entry.length <= 44 && /^(?:kind|can|has|is|means) [a-z0-9 '-]+$/.test(entry),
        )))
  );
}
export const local = (fact: Fact) => fact[5].length === 0;
const relationKey = (verb: Relation) => (verb === 'kind' ? 'is' : verb);
const covers = (claim: Fact | Statement, other: Statement | Fact) =>
  claim[0] === other[0] && relationKey(claim[1]) === relationKey(other[1]) && sameValue(claim[2], other[2]);
export const dayValid = (state: Concepts, day: number) => validDay(day) && !state.facts.some((fact) => fact[4] > day);
const put = (state: Concepts, fact: Fact) => {
  state.facts.unshift(fact);
  if (state.facts.length <= cap) return;
  // When full, let direct experience replace the oldest piece of hearsay
  // before losing a player-taught definition. Peer writes reserve their own slot.
  const stale = state.facts.findLastIndex((entry) => !local(entry));
  if (stale > 0) state.facts.splice(stale, 1);
  else state.facts.pop();
};
export const knownSubjects = (state: Concepts) =>
  [...new Set(state.facts.flatMap((fact) => (fact[1] === 'kind' && !fact[3] ? [fact[0], fact[2]] : [fact[0]])))].sort(
    (a, b) => b.length - a.length,
  );
function tag(word: string, subject: string) {
  return (' ' + word.replace(/[^a-z0-9'-]+/g, ' ') + ' ').includes(' ' + subject + ' ');
}
export function mention(words: string, subjects: readonly string[]) {
  return (
    subjects.find((subject) => tag(words, subject)) ??
    subjects.find(
      (subject) =>
        tag(words, subject + 's') ||
        tag(words, subject + 'es') ||
        (subject.endsWith('y') && tag(words, subject.slice(0, -1) + 'ies')),
    )
  );
}
export const directFocus = (state: Concepts, subject: string, verb?: Relation, value?: string) => {
  state.focus = subject;
  delete state.pending;
  if (verb && value) state.last = [verb, value];
  else delete state.last;
};
export const item = (subject: string) => article(subject);
export function render(verb: Relation, obj: string, negated: boolean) {
  switch (verb) {
    case 'kind':
      return (negated ? 'isn’t ' : 'is ') + article(obj);
    case 'is':
      return (negated ? 'isn’t ' : 'is ') + obj;
    case 'has':
      return (negated ? 'doesn’t have ' : 'has ') + obj;
    case 'can':
      return (negated ? 'can’t ' : 'can ') + obj;
    case 'means':
      return (negated ? 'doesn’t mean ' : 'means ') + obj;
  }
}
export const describe = (fact: Fact | Statement) => render(fact[1], fact[2], fact[3]);
/** Says "Nora is tall", not "a Nora": a name or a substance keeps the form the player gave it. */
export const worded = (state: Concepts, text: string) =>
  (state.bare ?? []).reduce(
    (line, name) =>
      line.replace(
        new RegExp('\\b(a|an) ' + name + '(?= (?:is|isn|has|can|does|doesn|do|have|means)\\b|[.?,’]|$)', 'gi'),
        (full) => (/^A/.test(full) ? capital(name) : name),
      ),
    text,
  );
export const tell = (subject: string, fact: Fact | Statement) => capital(item(subject)) + ' ' + describe(fact) + '.';
export const append = (a: string, b: string) => (a.length + 1 + b.length <= 180 ? a + ' ' + b : a);
export interface Proof {
  step: Fact;
  path: Fact[];
  conflict?: boolean;
}
export const matches = (step: Fact, [verb, value]: Predicate) =>
  relationKey(step[1]) === relationKey(verb) && sameValue(step[2], value);
function pathWeight(proof: Proof) {
  return proof.path.length * 20 + proof.step[5].length;
}
// Only explicit class membership can transmit a predicate. Never infer a converse or a negative from absence.
// A specific exception shadows a more general claim. Equal-distance disagreements remain questions.
export function infer(state: Concepts, subject: string, deep: boolean): Proof[] {
  const queue: [string, Fact[]][] = [[subject, []]];
  const visited = new Set<string>();
  const result: Proof[] = [];
  for (let i = 0; i < queue.length; i++) {
    const [name, path] = queue[i]!;
    if (visited.has(name)) continue;
    visited.add(name);
    const group = state.facts.filter((row) => row[0] === name);
    for (const step of group) {
      if (step[1] === 'kind' && step[2] === subject) continue;
      if (step[1] === 'means' && path.length) continue;
      const previous = result.find((row) => matches(row.step, [step[1], step[2], step[3]]));
      const proof = { step, path };
      if (previous) {
        if (previous.path.length < path.length) continue;
        if (local(previous.step) && !local(step)) continue;
        if (previous.step[3] !== step[3] && local(previous.step) === local(step)) {
          previous.conflict = true;
          continue;
        }
        if (pathWeight(previous) <= pathWeight(proof)) continue;
        result.splice(result.indexOf(previous), 1);
      }
      result.push(proof);
    }
    if (deep && path.length < 5) {
      for (const proof of result) {
        const rule = proof.step;
        if (rule[0] !== name || rule[1] !== 'kind' || rule[3] || proof.conflict || proof.path !== path) continue;
        if (!visited.has(rule[2])) queue.push([rule[2], [...path, rule]]);
      }
    }
  }
  return result;
}
export const instructor = ({ step, path }: Proof) => step[5].at(-1) ?? path.find((row) => row[5].length)?.[5].at(-1);
export const cited = (proof: Proof) => {
  const source = instructor(proof);
  return { depth: proof.path.length, ...(source === undefined ? {} : { source }) };
};
export function why(proof: Proof) {
  const clauses = [...proof.path, proof.step].map((step) => tell(step[0], step));
  const trail = clauses.join(' ');
  if (trail.length <= 180) return trail;
  return append(clauses[0]!, clauses.at(-1)!);
}
export const teach = (
  state: Concepts,
  claims: Statement[],
  day: number,
  correct: boolean,
  id: number,
  mode: number,
): ConceptResult => {
  const head = claims[0]!;
  const old = state.last;
  let change =
    correct &&
    claims.some((claim) =>
      infer(state, claim[0], mode >= 2).some(
        (proof) =>
          matches(proof.step, [claim[1], claim[2], claim[3]]) && (proof.conflict || proof.step[3] !== claim[3]),
      ),
    );
  let fresh = false;
  for (const claim of claims) {
    const [subject, verb, , negative] = claim;
    const oldCount = state.facts.length;
    const withdrawn: Fact[] = [];
    state.facts = state.facts.filter((step) => {
      if (covers(step, claim)) {
        if (step[3] !== negative) change = true;
        return false;
      }
      // An explicit substitution removes the last claim of that type. Preserve unrelated attributes.
      const replacing =
        correct &&
        !negative &&
        !step[3] &&
        step[0] === subject &&
        step[1] === verb &&
        ((state.focus === subject && old?.[0] === verb && step[2] === old[1]) || verb === 'means' || verb === 'kind');
      if (replacing && !claims.some((other) => covers(step, other))) {
        // A peer who already received the old classification can subsequently
        // receive this retraction, even if the old proof used several rules.
        if (!withdrawn.some((prior) => covers(prior, step))) withdrawn.push([subject, verb, step[2], true, day, []]);
        change = true;
        return false;
      }
      return true;
    });
    if (oldCount === state.facts.length) fresh = true;
    for (const lost of withdrawn) put(state, lost);
    put(state, [...claim, day, []]);
  }
  directFocus(state, head[0], head[1], head[2]);
  const [topic, , value] = head;
  const voice = (id * 31 + (day % 5) * 17 + state.facts.length + topic.length) % 5;
  const note = change
    ? [
        'That changes things. ',
        'I had that wrong. ',
        'Thanks for clearing that up. ',
        'I’ll go with your correction. ',
        'I’ll revise that. ',
      ]
    : fresh
      ? ['', 'Let me see if I have this. ', 'Got it. ', '', 'So that’s how it works. ']
      : [
          'That fits what I remember. ',
          'I remember that. ',
          'That lines up. ',
          'That sounds familiar. ',
          'We’ve talked about that. ',
        ];
  let text = note[voice]! + tell(topic, head);
  const extra = claims[1];
  if (extra) text = append(text, extra[0] === topic ? 'It ' + describe(extra) + '.' : tell(extra[0], extra));
  else if (mode >= 2 && !change && fresh && head[1] === 'kind') {
    const inherited = infer(state, topic, true).find((entry) => entry.path.length && !entry.conflict);
    if (inherited) text = append(text, 'So it ' + describe(inherited.step) + ' too.');
    else if (mode === 4 && (id + day + value.length) % 3 === 0) text = append(text, 'What makes it different?');
  }
  return { kind: change ? 'correction' : 'learn', subject: topic, answer: value, depth: 0, text };
};

export function conceptShare(from: Concepts, to: Concepts, fromId: number, toId: number, day: number): boolean {
  if (
    from === to ||
    fromId === toId ||
    !isPilot(fromId) ||
    !isPilot(toId) ||
    !dayValid(from, day) ||
    !dayValid(to, day)
  )
    return false;
  for (const fact of from.facts) {
    const [subject, verb, value, negated, when, via] = fact;
    if (via.length >= reach || via.includes(toId) || via.includes(fromId) || !wellFormed(fact)) continue;
    const related = to.facts.filter((other) => covers(other, fact));
    if (related.some(local)) continue;
    const origin = via[0] ?? fromId;
    const older = related.filter((row) => row[5][0] === origin);
    if (older.some((row) => row[4] > when || (row[4] === when && (row[3] === negated || row[5].at(-1) !== fromId))))
      continue;
    if (related.some((row) => row[3] === negated && row[4] >= when) && !older.some((row) => row[3] !== negated))
      continue;
    // Contradictory hearsay may prompt a question, but cannot be relayed as a settled fact.
    if (from.facts.some((other) => covers(other, fact) && other[3] !== negated)) continue;
    if (to.facts.length >= cap && older.length === 0) {
      const expendable = to.facts.findLastIndex((row) => !local(row) && row[4] < when);
      if (expendable < 0) continue;
      to.facts.splice(expendable, 1);
    }
    if (older.length) to.facts = to.facts.filter((row) => !older.includes(row));
    put(to, [subject, verb, value, negated, when, [...via, fromId]]);
    return true;
  }
  return false;
}

export function conceptTraits(state: Concepts, line: string): { subject: string; facts: string[] } | undefined {
  if (typeof line !== 'string' || line.length > 240) return;
  const subject = mention(asLine(line), knownSubjects(state));
  if (!subject) return;
  const facts = infer(state, subject, true)
    .filter((entry) => !entry.step[3] && !entry.conflict)
    .sort(
      (a, b) =>
        Number(!!b.path.length) - Number(!!a.path.length) || Number(b.step[1] === 'can') - Number(a.step[1] === 'can'),
    )
    .slice(0, 4)
    .map((proof) => describe(proof.step));
  if (!facts.length) return;
  return { subject, facts };
}
export function conceptAsk(state: Concepts, id: number, day: number): string | undefined {
  const question = gap(state, id, day);
  return question && worded(state, question);
}
function gap(state: Concepts, id: number, day: number): string | undefined {
  if (!isPilot(id) || !dayValid(state, day)) return;
  // A player can introduce an unknown subject simply by asking. Preserve that
  // gap even when the new word does not occur in a single stored proposition.
  if (state.pending && state.focus && !state.asked?.includes(state.pending + ' ' + state.focus)) {
    const subject = state.focus;
    const verb = state.pending;
    const proofs = infer(state, subject, true);
    const target = state.last;
    const known = target
      ? proofs.some((proof) => !proof.conflict && matches(proof.step, [...target, false]))
      : proofs.some((proof) => !proof.conflict && proof.step[1] === verb);
    if (!known) {
      state.asked = [verb + ' ' + subject, ...(state.asked ?? [])].slice(0, 6);
      if (target)
        return (
          'Can you settle something for me? Is it true that ' +
          item(subject) +
          ' ' +
          render(verb, target[1], false) +
          '?'
        );
      if (verb === 'can') return 'I’m still wondering. What can ' + item(subject) + ' do?';
      if (verb === 'has') return 'What does ' + item(subject) + ' have?';
      if (verb === 'is') return 'How would you describe ' + item(subject) + '?';
      return 'I’m still curious about ' + subject + '. What is it?';
    }
  }
  if (!state.facts.length) return;
  const subjects = knownSubjects(state);
  const options: { subject: string; verb: Relation; score: number; conflict?: Fact }[] = [];
  for (const subject of subjects) {
    const proofs = infer(state, subject, true);
    const conflict = proofs.find((proof) => proof.conflict);
    if (conflict) options.push({ subject, verb: conflict.step[1], score: 100, conflict: conflict.step });
    const kinds: Relation[] = ['can', 'kind', 'is', 'has'];
    for (const [index, verb] of kinds.entries()) {
      if (proofs.some((proof) => proof.step[1] === verb)) continue;
      const score =
        Number(subject === state.focus) * 3 + (3 - index) + ((id * 13 + day * 7 + index * 3 + subject.length) % 7);
      options.push({ subject, verb, score });
    }
  }
  const pick = options
    .filter((option) => !state.asked?.includes(option.verb + ' ' + option.subject))
    .sort((a, b) => b.score - a.score)[0];
  if (!pick) return;
  const { subject, verb, conflict } = pick;
  state.asked = [verb + ' ' + subject, ...(state.asked ?? [])].slice(0, 6);
  directFocus(state, subject);
  state.pending = verb;
  if (conflict) {
    state.last = [verb, conflict[2]];
    return 'I heard two different accounts. Is it true that ' + item(subject) + ' ' + describe(conflict) + '?';
  }
  if (verb === 'can') return 'What can ' + item(subject) + ' do?';
  if (verb === 'kind') return 'What sort of thing is ' + item(subject) + '?';
  if (verb === 'is') return 'How would you describe ' + item(subject) + '?';
  return 'What does ' + item(subject) + ' have that I should know about?';
}
