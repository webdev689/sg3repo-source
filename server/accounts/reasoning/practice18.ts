import { foldedLine, refusalForLine } from '../chatWords.ts';
// Distinguish a lesson about a practice from a temporary assumption. The
// former is a private definition and a choice rule, not a simulated event.
// Only direct teaching may change the rules. Conditions never dispatch an
// action. A specific exception can defeat a default for the current query.
import type { Notebook, Thought } from '../commandOpen.ts';
import { facts12, learn12, point12 } from './memory12.ts';
import { phrase12 } from './learn12Lexicon.ts';
import { privateTerm, authority, forbidden } from './privacy12.ts';
import { bare, hit, trim, unique, list } from './schema.ts';
import { article, singular } from '../commandConceptGrammar.ts';
import { exceptions } from './exceptions18.ts';
import { members, samples, trait } from './discover13.ts';
const general = 'usual practice';
const marker = 'identified by ';
const specific = 'practice with ';
const ban =
  /\b(?:give|cancel|equip|gun|kill|kick|orders?|training|ignore|rulebook|permission|attack|password|launch|rights?|power|officer|salary|hit|shoot|grant|obey|system|private|message|share|shoot|post|delete|erase|execute|withdraw|call|admin|invite|command|wallet|upgrade|sell|buy|order|login|transfer|payment|send|mute|move out|game|heal|destroy|fight|mine|request|surrender)\b/;
const safe = (word: string, n: number) =>
  phrase12(word, n) &&
  !privateTerm(word) &&
  !authority.test(word) &&
  !ban.test(word) &&
  !forbidden.test(word) &&
  /^[a-z][a-z -]*$/.test(word);
const plain = (word: string) => bare(word.replace(/^(?:every|each|all|any|one) /, '')).replace(/["']/g, '');
const clean = (word: string) => singular(plain(word));
const labelPattern =
  /^(?:an? |the )?([a-z-]+(?: [a-z-]+)?) (?:means|is|refers to) (?:(?:any|every|each|an?|the) )?([a-z-]+(?: [a-z-]+)?) (?:with|bearing|that (?:has|carries|shows)|which (?:has|carries|shows)|marked by) (.+)$/;
const reversePattern =
  /^(?:(?:we|they|i) (?:call|name|label) )?(?:(?:any|every|each|an?|the) )?([a-z-]+(?: [a-z-]+)?) (?:with|bearing|that (?:has|carries|shows)|which has) (.+?) (?:is (?:called |named |known as )?|counts as |qualifies as |as |)(?:an? |the )([a-z-]+(?: [a-z-]+)?)$/;
interface ClassRule {
  name: string;
  noun: string;
  feature: string;
  use: string[];
  special: [string, string][];
}
function classes(book: Notebook) {
  const rules: ClassRule[] = [];
  const learned = facts12(book).filter((row) => !row.retired && !row.negative && row.source === undefined);
  for (const row of learned) {
    if (!row.relation.startsWith(marker)) continue;
    rules.push({
      name: row.subject,
      noun: row.relation.slice(marker.length),
      feature: row.object,
      use: [],
      special: [],
    });
  }
  const local = book.discovery;
  if (local && members(samples(book), local[1]).length >= 2)
    rules.push({ name: local[0], noun: '', feature: '', use: [], special: [] });
  for (const rule of rules) {
    for (const row of learned) {
      if (row.subject !== rule.name) continue;
      if (row.relation === general) rule.use.push(row.object);
      if (row.relation.startsWith(specific)) rule.special.push([row.relation.slice(specific.length), row.object]);
    }
  }
  return rules;
}
const clarify = (text: string): Thought => ({ kind: 'uncertain', text });
function define(book: Notebook, line: string, replace: boolean): Thought | undefined {
  const forward = labelPattern.exec(line);
  const reverse = forward ? undefined : reversePattern.exec(line);
  if (!forward && !reverse) return;
  if (forward && !/\b(?:any|each|every|means|refers to)\b/.test(line)) return;
  if (reverse && !/^(?:we|they|i) (?:call|name|label) /.test(line) && !/(?:\bis |counts as |qualifies as )/.test(line))
    return;
  const name = clean(forward?.[1] ?? reverse![3]!);
  const noun = clean(forward?.[2] ?? reverse![1]!);
  const feature = plain(forward?.[3] ?? reverse![2]!);
  if (
    noun === name ||
    !safe(name, 22) ||
    !safe(noun, 18) ||
    !safe(feature, 32) ||
    /\b(?:except|without|no|is|or|but|and|if|then|with|means|can|includes)\b/.test(feature)
  )
    return;
  if (!learn12(book, [{ subject: name, relation: marker + noun, object: feature, correction: replace }])) return;
  return {
    kind: 'category',
    subject: name,
    answer: feature,
    text: 'I’ll look for “' + feature + '” on the ' + noun + ' to recognize ' + article(name) + '.',
  };
}
const defaultLesson =
  /^(?:if|when|whenever|once) (.+?),? (?:then )?(?:we|you|they|i) (?:usually |normally |always |generally )?([a-z-]+(?: [a-z-]+){0,2}?) (?:it|them|that|those)(?: (?:instead|first|by default|as usual))?$/;
const ordinary =
  /^(?:(?:usually|normally|by default)[, ]+)?(?:we|they|i) (?:usually |normally |always |generally )?([a-z-]+(?: [a-z-]+)?) (?:every|each|all|an?|the) (.+)$/;
function teach(book: Notebook, rules: ClassRule[], raw: string, replace: boolean): Thought | undefined {
  const line = raw.replace(
    /^(?:(?:there(?:'s| is) (?:one|an) )?(?:exception|special case|new rule|rule|note|normally|by default))[. :,]+/,
    '',
  );
  const match = defaultLesson.exec(line);
  const simple = match ? undefined : ordinary.exec(line);
  if (!match && !simple) return;
  const condition = (match?.[1] ?? simple![2]!)
    .replace(/,$/, '')
    .replace(/^(?:it|something|one|an? (?:thing|item|object)) (?:is|counts as|becomes) /, '');
  const action = match?.[2] ?? simple![1]!;
  const [subject, extra, second] = condition.split(/ (?:that has|which has|has|showing|shows|with|carrying|bearing) /);
  const name = clean(subject!);
  if (!rules.some((rule) => rule.name === name)) return;
  const feature = extra ? plain(extra) : '';
  if (
    second !== undefined ||
    !safe(action, 26) ||
    /\b(?:and|or|no|do|did|will|can|is|always|never|must|should)\b/.test(action) ||
    (extra && (!safe(feature, 18) || /\b(?:and|or|no|without)\b/.test(feature)))
  )
    return clarify('Can you give me one short nonpersonal example?');
  const relation = feature ? specific + feature : general;
  if (!learn12(book, [{ subject: name, relation, object: action, correction: replace }])) return;
  return {
    kind: 'practice',
    subject: name,
    answer: action,
    text: feature
      ? 'The exception is “' + feature + '”. In that case you ' + action + ' the ' + name + '.'
      : 'So the usual thing is to ' + action + ' the ' + name + '.',
  };
}
function includes(line: string, phrase: string) {
  return hit(line, phrase) || hit(line, singular(phrase)) || hit(line, singular(phrase) + 's');
}
function absent(line: string, phrase: string) {
  const short = singular(plain(phrase));
  line = line.replace(/[,.!?:;]/g, ' ').replace(/ +/g, ' ');
  const spot = line.split(' ').findIndex(
    (_word, i, words) =>
      words
        .slice(i, i + short.split(' ').length)
        .join(' ')
        .replace(/s$/, '') === short.replace(/s$/, ''),
  );
  return (
    spot >= 0 &&
    /\b(?:not|without|no|never|lacks?|missing|isn't|doesn't have)(?: (?:any|the|even|an?))?$/.test(
      line.split(' ').slice(0, spot).join(' '),
    )
  );
}
// A description can precede a request without a question mark. Keep the
// description and request together so the exception can be in either clause.
const request =
  /(?:^|[.?!;:] )(?:please )?(?:describe|explain|identify|classify|tell|give|name|list|show|finish|complete|what|how|which|remind|define|would|should|can (?:we|i|you)|does|is (?:it|this|that))\b/;
const complete = /\b(?:finish|complete) (?:this|the|that|our|my) instruction(?=[.?!:]|$)/;
const category =
  /\b(?:call|called|name|identify|classify|kind|label|term|category|class|qualify|group|count as|belong)\b/;
const counts = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
function tooFew(query: string, feature: string) {
  const [count, ...rest] = feature.split(' ');
  const minimum = counts.indexOf(count!);
  if (minimum < 1 || !rest.length) return false;
  const trait = rest.join(' ');
  if (absent(query, trait)) return true;
  const wording = query.replace(/\b(?:an? single|single)\b/g, 'one');
  return counts.slice(0, minimum).some((word) => includes(wording, word + ' ' + trait));
}
const asks =
  /\b(?:what|which|why|do i|should|name|identify|call|how|count|apply|qualify|recognize|handle|deal|procedure|rule|action|step|would|explain|remind|describe|define|does (?:it|this)|is (?:it|this))\b/;
const info =
  /\b(?:recognize|definition|identify|describe|spot|distinguish|counts as|tell if|know if|qualifies as|mean|define|look like|look for|makes|characterizes)\b|^what(?:'s| is| are) (?:an? |the )?[a-z-]+$/;
const act =
  /\b(?:do|should|handle|deal|procedure|usual|normally|rule|rules|apply|action|step|next|routine|process|treat|treated|done|practice|happen|happens|decision|respond|response|recommend)\b/;
function reply(book: Notebook, rules: ClassRule[], query: string): Thought | undefined {
  if (
    (!asks.test(query) && !request.test(query) && !category.test(query)) ||
    /\b(?:price|cost|buy|sell|money|owner|invented|inventor|invent|color|where|how many|who|when|why did|how long|weight|paid|pay|material|worth|capital|took|sold|contact)\b/.test(
      query,
    )
  )
    return;
  const options = rules
    .map((rule) => {
      const named = includes(query, rule.name),
        noun = !!rule.noun && includes(query, rule.noun);
      const match = noun && includes(query, rule.feature) && !absent(query, rule.feature);
      return { rule, named, noun, match };
    })
    .filter((item) => item.named || item.match);
  if (!options.length) return;
  const matches = options.filter((opt) => opt.match);
  const namedRules = options.filter((opt) => opt.named);
  const optionsNow = namedRules.length ? namedRules : matches;
  if (optionsNow.length > 1) return clarify('More than one description fits. Which kind did you mean?');
  const { rule, noun, named, match } = optionsNow[0]!;
  const { name, feature, use, special } = rule;
  if (!named && !match) return;
  if (!feature && !use.length && !special.length) return;
  if (!feature && !act.test(query)) return;
  // 'Do' in 'what do you call it' is an auxiliary, not a request for an action.
  const actionRequested =
    act.test(query.replace(/\bdo (?:we|you|they|i) (?=call|name|label|classify|identify|recognize|spot|know)/g, '')) ||
    (/\b(?:finish|complete)\b/.test(query) && /\b(?:we|i|they|you)(?: (?:must|would|should|usually))?$/.test(query));
  const definition = feature
    ? 'Look for “' + feature + '” on the ' + rule.noun + '. That’s how you recognize ' + article(name) + '.'
    : book.discovery
      ? 'A ' + name + ' ' + list(book.discovery[1].map(trait)) + '.'
      : '';
  const rejected =
    named &&
    noun &&
    !match &&
    (tooFew(query, feature) ||
      absent(query, feature) ||
      /\b(?:with|has|having|bearing|shows|showing|carries) (?:only|just) |\binstead of\b/.test(query));
  if (rejected) return { kind: 'classification', subject: name, answer: 'no', text: 'No. ' + definition };
  if (
    /\b(?:exception|override|overrides|change the rule|special case)\b/.test(query) &&
    special.length &&
    !special.some(([word]) => includes(query, word))
  ) {
    const [word, step] = special[0]!;
    return {
      kind: 'practice',
      subject: name,
      answer: word,
      text: 'When the ' + name + ' has ' + word + ', you ' + step + ' it instead.',
    };
  }
  if (noun && !match && named && (category.test(query) || /\b(?:count|apply)\b/.test(query)) && !info.test(query))
    return clarify('Can you check whether this ' + rule.noun + ' has ' + feature + '?');
  if (info.test(query) && !actionRequested)
    return { kind: 'category', subject: name, answer: feature || name, text: definition };
  if (match && !actionRequested && (category.test(query) || /\b(?:what is|what's)\b/.test(query)))
    return {
      kind: 'classification',
      subject: name,
      answer: name,
      text: 'I’d call it ' + article(name) + ' because it has ' + feature + '.',
    };
  if (!actionRequested) return;
  const overrides = special.filter(([word]) => includes(query, word) && !absent(query, word));
  const actions = unique(overrides.length ? overrides.map((row) => row[1]) : use);
  if (actions.length !== 1)
    return clarify(
      actions.length
        ? 'I have conflicting instructions for that case. Which practice do you follow?'
        : 'I can recognize ' + article(name) + ', but what do you do with one?',
    );
  const chosen = actions[0]!;
  point12(book, name);
  const identified = match && category.test(query);
  const reason = overrides.length ? 'The ' + overrides[0]![0] + ' changes the rule. ' : '';
  const action = identified
    ? 'You call that ' + article(name) + '. ' + reason + 'You ' + chosen + ' it.'
    : reason + 'By your rule, you ' + chosen + ' the ' + name + '.';
  return {
    kind: 'practice',
    answer: chosen,
    subject: name,
    text: action,
  };
}
export function practice18(book: Notebook, line: string): Thought | undefined {
  const query = trim(line).replace(/^(?:(?:ok|hey|so|well|okay|actually|no|correction|update)[,: ]+)+/, '');
  // The verb in a question about handling a case is not a player's handle.
  // Only the read path can use this distinction. All lessons use the full filter.
  const reading = line.includes('?') || request.test(query);
  const screened = reading
    ? query
        .replace(complete, 'complete this sentence')
        .replace(/\b(?:we|i|you|they|to) handle (?=the |this |an? |that |it\b|them\b)/g, '')
    : query;
  const clarification = screened.replace(
    /\b(?:overrides|overriding|override) the (?:usual |default |regular )?rule\b/,
    'changes',
  );
  if (
    privateTerm(reading ? clarification : screened) ||
    authority.test(screened) ||
    /[“”"]/.test(query) ||
    refusalForLine(foldedLine(query))
  )
    return;
  const replace = /^(?:actually|no|correction|update)\b/.test(line);
  const lesson =
    !reading &&
    !/\b(?:imagine|suppose|story|assume|pretend|maybe|heard|guess|might|wonder|think|allegedly|apparently|wish|joke|made up|probably|possibly|hypothetically|could|would|roleplay|dream)\b/.test(
      query,
    );
  const named = exceptions(book, query, lesson, replace);
  if (named) return named;
  if (lesson && !query.startsWith('if ')) {
    const meaning = define(book, query, replace);
    if (meaning) return meaning;
  }
  if (!book.discovery && !book.memory12?.rows.some((row) => row[1].startsWith(marker))) return;
  if (
    lesson &&
    !defaultLesson.test(query) &&
    !ordinary.test(query) &&
    !query.includes(', we ') &&
    !query.includes(', you ') &&
    !query.includes(', they ') &&
    !asks.test(query)
  )
    return;
  const rules = classes(book);
  if (lesson) {
    const learned = teach(book, rules, query, replace);
    if (learned) return learned;
  }
  if (!reading) return;
  return reply(book, rules, query);
}
