import {
  allowedSubject,
  asLine,
  capital,
  correction,
  parseClaims,
  predicate,
  pronoun,
  sameValue,
  singular,
  subjectOf,
  unmarked,
  type Predicate,
  type Relation,
} from './commandConceptGrammar.ts';
import {
  append,
  cited,
  conceptForget,
  concepts,
  dayValid,
  describe,
  directFocus,
  infer,
  instructor,
  isPilot,
  item,
  knownSubjects,
  local,
  matches,
  mention,
  render,
  teach,
  tell,
  wellFormed,
  worded,
  why,
  type ConceptResult,
  type Concepts,
  type Fact,
  type Proof,
} from './commandConceptMemory.ts';
export {
  conceptAsk,
  conceptForget,
  concepts,
  conceptShare,
  conceptTraits,
  validConcepts,
  type ConceptResult,
  type Concepts,
} from './commandConceptMemory.ts';

interface Request {
  topic?: string;
  verb?: Relation;
  check?: Predicate;
  reverse?: Predicate[];
  intent: 'recall' | 'test' | 'why' | 'source' | 'solve' | 'compare' | 'invent' | 'another';
  other?: string;
}
function readQuestion(
  line: string,
  known: readonly string[],
  focus?: string,
  pool: readonly Fact[] = [],
): Request | undefined {
  const resolve = (word: string) => subjectOf(word, known, focus);
  const query = line
    .replace(/^(?:what do we call|what do i call) /, 'what is the name for ')
    .replace(
      /^(?:do you know|do you remember|can you describe|can you define) ((?!if |whether |what |how |why |who |that ).+)$/,
      'define $1',
    )
    .replace(/^what (.+) means$/, 'what does $1 mean')
    .replace(
      /^(?:do you know (?:if |whether )?|can you tell me (?:if |whether )?|tell me |do you remember (?:if |whether )?|remind me |could you tell me (?:if |whether )?|in that case[, ]+|would you say |so )/,
      '',
    )
    .replace(/^what(?:'s|s) /, 'what is ')
    .replace(/^(?:tell me )?more about /, 'about ')
    .replace(/^(?:do|does|did) (.+?) (?:still )?belong to /, 'is $1 a ')
    .replace(/^what (.+) means$/, 'what does $1 mean');
  // In an embedded question the subject precedes the modal. Distinguish a
  // request for its capabilities from a yes/no check of a particular action.
  const capability =
    /(?:^|\b)(?:what|which things|what sort of things|what kinds of things|what else) (.+?) (?:can|could|would|might|will|is able to) (?:actually |really |even |still )?(?:do|accomplish|be used for|help with|offer|achieve|manage|be useful for)$/.exec(
      query,
    );
  if (capability) {
    const topic = resolve(capability[1]!);
    if (topic) return { intent: 'recall', topic, verb: 'can' };
  }
  const tool =
    /\b(?:what|how) .{0,66}?\b(?:with|using|use|useful about|useful for) (.+?)(?: for| to do| instead)?$/.exec(query);
  if (
    tool &&
    /\b(?:do|use|achieve|accomplish|get|manage|make|help|build|perform|possible|good|useful|handle|create)\b/.test(
      query,
    )
  ) {
    const topic = resolve(tool[1]!);
    if (topic && known.includes(topic)) return { intent: 'recall', topic, verb: 'can' };
  }
  const familiar =
    /^(?:(?:do you (?:know|remember|recall)|have you heard|any idea|can you (?:tell me|explain)) )?(?:what|who) (.+?) (?:is|are|means|was|were|refers to|stands for)$/.exec(
      line,
    );
  if (familiar) {
    const topic = resolve(familiar[1]!);
    if (topic) return { intent: 'recall', topic };
  }
  const oldTerm =
    /^(?:what (?:was|is) (?:the )?(?:meaning|definition) (?:for|of)|what was|do you recall|remind me about) (.+)$/.exec(
      line,
    );
  if (oldTerm) {
    const topic = resolve(oldTerm[1]!);
    if (topic) return { intent: 'recall', topic };
  }
  const attribute =
    /^(?:what (?:color|shape|size|texture) (?:is|are) (.+)|what is (its|their|.+?)[’']?s? (?:color|shape|size|texture))$/.exec(
      query,
    );
  if (attribute) {
    const topic = resolve(attribute[1] ?? (attribute[2] === 'its' || attribute[2] === 'their' ? 'it' : attribute[2]!));
    if (topic) return { intent: 'recall', topic, verb: 'is' };
  }
  if (
    /^(?:why|why is that|how (?:so|come|do you know(?: that)?|do you figure(?: that)?|did you work that out|did you get there)|explain(?: that| your reasoning| it)?|what makes you (?:think|say) (?:that|so)|can you explain(?: why)?|are you sure)$/.test(
      query,
    ) &&
    focus
  )
    return { intent: 'why', topic: focus };
  if (
    /^(?:who (?:taught|told|showed|gave|explained|said|mentioned|did|passed|defined)|where (?:did|do) you (?:get|hear|learn|pick|find)|whose (?:claim|idea)|source)\b/.test(
      query,
    )
  ) {
    const topic = mention(query, known) ?? focus;
    if (topic) return { intent: 'source', topic };
    return;
  }
  if (/^(?:and )?(?:another|what else|any more|anything else|keep going|go on|tell me more|more)$/.test(query) && focus)
    return { intent: 'another', topic: focus };
  const pair =
    /^(?:how (?:are|do|would you combine|could you combine|would you mix)|what (?:if (?:we|you|i) (?:combined?|mixed?)|happens if (?:we|you|i) (?:combine|mix)|would (?:happen if (?:we|you|i) (?:combined|mixed)))|combine|mix|invent .*?using|design .*?using|compare|what is the difference between|what is common to|what do|what are the differences between) (.+?) (?:and|with|versus|vs|to) (.+?)(?: differ| alike| different| similar| in common| have in common| together)?$/.exec(
      query,
    );
  if (pair) {
    const topic = resolve(pair[1]!),
      other = resolve(pair[2]!);
    if (topic && other && (known.includes(topic) || known.includes(other)))
      return {
        intent: /\b(?:combine|combined|mix|mixed|invent|design)\b/.test(query) ? 'invent' : 'compare',
        topic,
        other,
      };
  }
  const particular =
    /^(?:what|which) (?:is|are|was|were|does|do|can|will|could|would) (.+?) (?:do|used for|useful for|good for|for|be used for|capable of|able to do|mean|have|possess|contain|look like|like)$/.exec(
      query,
    );
  if (particular) {
    const topic = resolve(particular[1]!);
    if (topic)
      return {
        intent: 'recall',
        topic,
        ...(/ mean$/.test(query)
          ? {}
          : { verb: /(?:have|possess|contain)$/.test(query) ? 'has' : /like$/.test(query) ? 'is' : 'can' }),
      };
  }
  const definition =
    /^(?:what (?:is|are|exactly is)|define|describe|about|what about|how about|tell me about|what (?:do|can|did|have) you (?:know|learn|remember|recall|heard|learned|tell me) (?:of|about|on)|what kind of thing is|give me (?:the|a) definition of|ever heard of|have you (?:ever )?heard of|do you know|what (?:kind|sort|type) of .+? is|what is the meaning of|what is meant by|do you remember) (.+)$/.exec(
      query,
    );
  if (
    definition &&
    !/^(?:able to|capable of|used to|useful for|a good way to|something that|a thing that|an? \w+ that|it that|there that|able to|an? example of) /.test(
      definition[1]!,
    )
  ) {
    const topic = resolve(definition[1]!);
    if (topic) return { intent: 'recall', topic };
  }
  const reverse =
    /^(?:what|which|who)(?: (?:object|thing|device|item|tool|one|of (?:them|those|these)|of (?:those|these) \w+|kind of thing|type of .+?))? (?:can|could|would|might|will|do|does|is able to|is used to|is capable of|should) (.+)$/.exec(
      query,
    ) ??
    /^(?:what (?:is|would be) (?:something|a thing|an? [a-z-]+|there) that (?:can )?|what is (?:a good way|the best way) to |what (?:is|would be) useful for |help me |i (?:need|want)(?: something| an? [a-z-]+)? (?:that (?:can )?|to )|how (?:do|could|can|should) (?:i|we|you) )(.+)$/.exec(
      query,
    );
  if (reverse) {
    const need = reverse[1]!.replace(
      /^(?:(?:i|we|you) (?:use|pick|choose|bring|take|want|need|recommend|suggest|use it) (?:to|for|if (?:i|we) need to) |(?:you )?use to |help (?:me |us )?(?:to )?|be used to |both )/,
      '',
    );
    if (/\b(?:you|i|it|she|he|we|they|my|your|our|do|did|mean|doing|me|his|her)\b/.test(need)) return;
    const demand = need.split(/ (?:and(?: also)?|as well as|but) /).map((text) => predicate(text, false, 'can'));
    const clean = demand.filter((term): term is Predicate => !!term);
    if (clean.length === demand.length && clean.length > 0 && clean.length <= 3)
      return { intent: 'solve', reverse: clean };
  }
  const byAttribute =
    /^(?:what|which|who)(?: (?:object|thing|device|item|tool|one|of (?:them|those|these)))? (has|is|contains|possesses) (.+)$/.exec(
      query,
    );
  if (byAttribute) {
    const term = predicate(byAttribute[1] + ' ' + byAttribute[2]);
    if (term) return { intent: 'solve', reverse: [term] };
  }
  const test =
    /^(can|could|will|would|does|do|is|are|has|have|did) (?!it true |that mean |it follow |you saying )(.+)$/.exec(
      query,
    );
  if (test) {
    const [, verb, tail] = test;
    const words = tail!.replace(/^(?:all|each|any|every|an?|the) /, '').split(' ');
    if (words.length < 2) return;
    let length = 1,
      fallback = 0;
    for (let n = Math.min(4, words.length - 1); n >= 1; n--) {
      const candidate = words.slice(0, n).join(' ');
      if (known.includes(candidate) || known.includes(singular(candidate)) || pronoun.test(candidate)) {
        length = n;
        fallback = 0;
        break;
      }
      if (!fallback) {
        const suffix = words.slice(n).join(' ');
        if (pool.some((row) => sameValue(row[2], suffix))) fallback = n;
      }
    }
    if (fallback > 0) length = fallback;
    const left = words.slice(0, length).join(' ');
    const topic = resolve(left);
    if (!topic) return;
    const right = words
      .slice(length)
      .join(' ')
      .replace(/^(?:really|actually|still|also) /, '');
    const request = ['is', 'are', 'has', 'have'].includes(verb!)
      ? verb + ' ' + right
      : /^(?:have|contain|possess|mean|belong to|qualify as|count as|need to) /.test(right)
        ? right
        : 'can ' + right;
    const check = predicate(request, verb === 'are');
    if (check) return { intent: 'test', topic, check };
  }
  const embedded =
    /^(?:is it true (?:that )?|does that mean (?:that )?|would that mean (?:that )?|would it follow (?:that )?|are you saying (?:that )?)(.+)$/.exec(
      query,
    );
  if (embedded) {
    const first = parseClaims(embedded[1]!, known, focus)[0];
    if (first) return { intent: 'test', topic: first[0], check: [first[1], first[2], first[3]] };
  }
  return;
}

const unclear = (subject?: string, verb?: Relation): ConceptResult => {
  const text = !subject
    ? 'I don’t have an example that fits. Can you give me a clue?'
    : verb === 'can'
      ? 'I don’t know what ' + item(subject) + ' can do. What have you seen?'
      : verb === 'has'
        ? 'What would I find on ' + item(subject) + '?'
        : 'I haven’t learned enough about ' + item(subject) + '. How would you describe it?';
  return { text, kind: 'unknown', ...(subject !== undefined ? { subject } : {}) };
};
function dispute(state: Concepts, topic: string, proof: Proof): ConceptResult {
  directFocus(state, topic, proof.step[1], proof.step[2]);
  state.pending = proof.step[1];
  return {
    kind: 'conflict',
    subject: topic,
    text: 'I have two answers. Is it true that ' + item(topic) + ' ' + describe(proof.step) + '?',
  };
}
function solve(state: Concepts, deep: boolean, needs: Predicate[]): ConceptResult {
  const choices: { subject: string; results: Proof[]; rank: number }[] = [];
  for (const subject of knownSubjects(state)) {
    const proofs = infer(state, subject, deep);
    const results: Proof[] = [];
    for (const need of needs) {
      const proof = proofs.find((term) => matches(term.step, need));
      if (!proof || proof.conflict || proof.step[3] !== need[2]) break;
      results.push(proof);
    }
    if (results.length === needs.length)
      choices.push({ subject, results, rank: results.reduce((sum, proof) => sum + proof.path.length, 0) });
  }
  if (!choices.length) return unclear();
  // Prefer a concrete subtype when the requested predicate is a class rule.
  const best = choices.sort((a, b) => b.rank - a.rank)[0]!;
  const first = best.results[0]!;
  directFocus(state, best.subject, first.step[1], first.step[2]);
  const clauses = best.results.map((proof) => describe(proof.step)).join(' and ');
  const body = capital(item(best.subject)) + ' ' + clauses + '.';
  const text = body.length <= 180 ? body : tell(best.subject, first.step);
  return { text, subject: best.subject, kind: 'answer', answer: best.subject, ...cited(first) };
}

function pairUp(state: Concepts, topic: string, other: string, deep: boolean, invent: boolean): ConceptResult {
  const left = infer(state, topic, deep).filter((proof) => !proof.conflict && !proof.step[3]);
  const right = infer(state, other, deep).filter((proof) => !proof.conflict && !proof.step[3]);
  if (!left.length || !right.length) return unclear(left.length ? other : topic);
  const same = left.find((first) =>
    right.some((second) => matches(first.step, [second.step[1], second.step[2], false])),
  );
  if (!invent && same) {
    const fact = same.step;
    directFocus(state, topic, fact[1], fact[2]);
    const word = describe(fact);
    const text = append(tell(topic, fact), 'So does ' + item(other) + '.');
    const more = word.startsWith('is ')
      ? append(tell(topic, fact), 'So is ' + item(other) + '.')
      : word.startsWith('can ')
        ? append(tell(topic, fact), 'So can ' + item(other) + '.')
        : text;
    return { kind: 'answer', subject: topic, answer: fact[2], text: more, ...cited(same) };
  }
  const first = left.find((entry) => entry.step[1] === 'can') ?? left[0]!;
  const second =
    right.find((entry) => entry.step[1] === 'can' && entry.step[2] !== first.step[2]) ??
    right.find((entry) => entry.step[2] !== first.step[2]) ??
    right[0]!;
  directFocus(state, topic, first.step[1], first.step[2]);
  const proposal =
    first.step[2] === second.step[2]
      ? 'Both share that trait. What would the combination need to do differently?'
      : 'Imagine something that ' + describe(first.step) + ' and ' + describe(second.step) + '.';
  const text =
    invent && deep && proposal.length <= 180 ? proposal : append(tell(topic, first.step), tell(other, second.step));
  return { kind: 'answer', subject: topic, answer: first.step[2] + ' / ' + second.step[2], text, ...cited(first) };
}

function respond(state: Concepts, mode: number, request: Request): ConceptResult {
  const deep = mode >= 2;
  const { intent, topic, check, verb, reverse } = request;
  if (reverse) return solve(state, deep, reverse);
  if (!topic) return unclear();
  if (request.other) return pairUp(state, topic, request.other, deep, intent === 'invent');
  const proofs = infer(state, topic, deep);
  const previous = state.focus === topic ? state.last : undefined;
  const recent = previous ? proofs.find((proof) => matches(proof.step, [...previous, false])) : undefined;
  let proof: Proof | undefined;
  if (check) proof = proofs.find((entry) => matches(entry.step, check));
  else if (intent === 'another') proof = proofs.find((entry) => entry !== recent);
  else if (intent === 'why' || intent === 'source') {
    if (!recent && state.focus === topic && state.pending) {
      return {
        kind: 'unknown',
        subject: topic,
        text: 'I’m missing that part. I’d be guessing if I gave you an answer.',
      };
    }
    proof = recent ?? proofs[0];
  } else if (verb)
    proof =
      proofs.find((entry) => entry.step[1] === verb && !entry.step[3]) ??
      proofs.find((entry) => entry.step[1] === verb);
  else
    proof =
      proofs.find((entry) => !entry.step[3] && (entry.step[1] === 'means' || entry.step[1] === 'kind')) ??
      proofs.find((entry) => !entry.step[3]) ??
      proofs[0];
  if (!proof) {
    directFocus(state, topic);
    if (check) {
      state.last = [check[0], check[1]];
      state.pending = check[0];
      return {
        kind: 'unknown',
        subject: topic,
        text: 'I don’t know if ' + item(topic) + ' ' + render(...check) + '. What do you think?',
      };
    }
    if (intent === 'another')
      return { kind: 'unknown', subject: topic, text: 'That’s all I know about ' + item(topic) + '.' };
    state.pending = verb ?? 'kind';
    return unclear(topic, verb);
  }
  if (proof.conflict) return dispute(state, topic, proof);
  const step = proof.step;
  directFocus(state, topic, step[1], step[2]);
  const output = { kind: 'answer' as const, subject: topic, ...cited(proof) };
  const truth = tell(topic, step);
  if (intent === 'source') {
    const speaker = instructor(proof);
    return {
      ...output,
      answer: speaker === undefined ? 'you' : String(speaker),
      text: speaker === undefined ? 'You taught me that.' : 'I got that from another commander.',
    };
  }
  if (intent === 'why') {
    const reasoning = proof.path.length
      ? why(proof)
      : append(instructor(proof) === undefined ? 'You told me this.' : 'I got this from another commander.', truth);
    return { ...output, text: reasoning, answer: step[2] };
  }
  if (check) {
    const yes = step[3] === check[2];
    let text = (yes ? 'Yes. ' : 'No. ') + truth;
    if (proof.path.length) text = append(text, 'That follows from what I know about ' + item(step[0]) + '.');
    return { ...output, text, answer: yes ? 'yes' : 'no' };
  }
  let text = truth;
  for (const other of proofs) {
    if (
      other === proof ||
      other.conflict ||
      instructor(other) !== instructor(proof) ||
      (verb && verb !== other.step[1]) ||
      intent === 'another'
    )
      continue;
    text = append(text, 'It ' + describe(other.step) + '.');
    break;
  }
  if (instructor(proof) !== undefined) text = append(text, 'I heard that from another commander.');
  return { ...output, text, answer: step[2] };
}

// Project noun definitions into a temporary read view. An idiom never joins
// the transferable fact list, even when used as the middle link in a proof.
export function localTerms(state: Concepts, words: [string, string][], day: number): Concepts {
  if (!words.length) return state;
  const extra: Fact[] = [];
  for (const [name, definition] of words) {
    if (!allowedSubject(name) || !/^an? /.test(definition)) continue;
    const noun = unmarked(definition);
    if (
      allowedSubject(noun) &&
      noun !== name &&
      !state.facts.some((row) => row[0] === name && row[1] === 'kind' && local(row))
    )
      extra.push([name, 'kind', noun, false, day, []]);
  }
  return extra.length ? { ...state, facts: [...state.facts, ...extra] } : state;
}
export function conceptTurn(
  state: Concepts,
  id: number,
  day: number,
  raw: string,
  mode: number,
  terms: [string, string][] = [],
): ConceptResult | undefined {
  const result = turn(state, id, day, raw, mode, terms);
  if (!result) return;
  const { subject } = result;
  if (subject && ['learn', 'correction'].includes(result.kind)) {
    const others = (state.bare ?? []).filter((name) => name !== subject);
    const plain = new RegExp('^(?:' + correction.source + ')?' + subject + ' (?:is|has|can|means)\\b').test(
      asLine(raw),
    );
    if (plain) state.bare = [subject, ...others].slice(0, 12);
    else if (state.bare) state.bare = others;
  }
  return { ...result, text: worded(state, result.text) };
}
function turn(
  state: Concepts,
  id: number,
  day: number,
  raw: string,
  mode: number,
  terms: [string, string][],
): ConceptResult | undefined {
  if (
    !isPilot(id) ||
    !dayValid(state, day) ||
    typeof raw !== 'string' ||
    !raw ||
    raw.length > 240 ||
    !Number.isInteger(mode) ||
    mode < 0 ||
    mode > 4
  )
    return;
  if (/[<>@#\\/\p{Cc}\p{Cf}]/u.test(raw) || /(?:\d\D*){7}/.test(raw)) return;
  const line = asLine(raw)
    .replace(/^its (?:a |an |the )/, 'it is a ')
    .replace(/^what is (.+?) (?:called|known as)$/, 'what is the name for $1')
    .replace(
      /^(?:did you know (?:that )?|remember this[:, ]+|remember that |let me teach you (?:that |about )?|you should know (?:that )?|in my language[, ]+|i made up a (?:word|thing)[:, ]+|here is a new word[:, ]+)/,
      '',
    )
    .replace(/^(?!what )(.+?) is (?:the |a )?(?:name|word|term|slang) for /, '$1 means ')
    .replace(
      /^(?:anything|anything at all|everything|something) (?:that|which) is (?:an? )?(.+?) (can|has|is) /,
      'every $1 $2 ',
    )
    .replace(/^(.+?) is (?:any|the) (?:kind|type|sort) of /, '$1 is a ')
    .replace(/^(?:yes|yeah|yep|sure)[, ]+(?=(?:it|they|an? |the )\b)/, '');
  if (!line) return;
  const knowledge = mode === 0 ? concepts() : state;
  const view = localTerms(knowledge, terms, day);
  const known = knownSubjects(view);
  const focus = knowledge.focus;
  // An explicitly imagined premise is confined to the next question, even if it conflicts with memory.
  const supposition =
    /^(?:if|what if|suppose|imagine|assuming|pretend|let's say) (?:that )?(.+?)(?:[,;] | then )(?:then )?((?:would|will|what|is|are|can|could|do|does|which) .+)$/.exec(
      line,
    );
  if (supposition && mode >= 2) {
    const claims = parseClaims(
      supposition[1]!.replace(/\b(?:was|were)\b/, 'is').replace(/\bcould\b/, 'can'),
      known,
      focus,
    );
    if (!claims.length) return;
    const local: Concepts = { facts: knowledge.facts.slice() };
    teach(local, claims, day, true, id, mode);
    const trial = readQuestion(supposition[2]!, knownSubjects(local), local.focus);
    if (!trial || trial.intent === 'source' || trial.intent === 'why') return;
    const outcome = respond(local, mode, trial);
    const prefix = 'Under that assumption, ';
    const reply =
      outcome.text.length + prefix.length <= 180
        ? outcome.text
        : outcome.text.slice(0, outcome.text.indexOf('.') + 1) || 'I need another clue.';
    return { ...outcome, text: prefix + reply.slice(0, 1).toLowerCase() + reply.slice(1) };
  }
  const reverseName = /^what is the name for (.+)$/.exec(line);
  if (reverseName) {
    const item = unmarked(reverseName[1]!);
    const fact = knowledge.facts.find(
      (row) => (row[1] === 'means' || row[1] === 'kind') && !row[3] && sameValue(row[2], item),
    );
    if (!fact) return unclear();
    directFocus(knowledge, fact[0], fact[1], fact[2]);
    return {
      text: tell(fact[0], fact),
      kind: 'answer',
      subject: fact[0],
      answer: fact[0],
      ...cited({ step: fact, path: [] }),
    };
  }
  const request = readQuestion(line, known, focus, view.facts);
  if (request) {
    const result = respond(view, mode, request);
    if (knowledge !== view) {
      const facts = knowledge.facts;
      conceptForget(knowledge);
      Object.assign(knowledge, view, { facts });
    }
    return result;
  }
  if (
    raw.includes('?') ||
    (/^(?:my|we|i|you|your|our|he|she|they|his|her|their|they're|i'm|you're|we're)\b/.test(line) &&
      !(/^(?:i|we) call /.test(line) || (/^they /.test(line) && focus)))
  )
    return;
  const correcting = correction.test(line);
  const stripped = correcting ? line.replace(correction, '') : line;
  const content =
    !correcting ||
    !stripped ||
    (/^no /.test(line) && !line.includes(',') && !/^(?:it|they|the|an?|actually)\b/.test(stripped))
      ? line
      : stripped;
  const parsed = parseClaims(content, known, focus, knowledge.pending);
  if (!parsed.length || parsed.some((phrase) => !wellFormed([...phrase, day, []]))) return;
  if (mode === 0) return { text: 'I can follow that for now.', kind: 'learn', subject: parsed[0]![0] };
  return teach(state, parsed, day, correcting, id, mode);
}
