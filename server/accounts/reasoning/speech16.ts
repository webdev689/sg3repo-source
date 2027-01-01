import { exercises, demonstration, practiceQuery, practiceReadings } from './speech16Transfer.ts';
import { attributeGuess } from './dialect18Properties.ts';
import { placeholders, languageRequest } from './speech16Requests.ts';
import { privateTerm } from './privacy12.ts';
// Local language lessons. No delivery, world update or gameplay path accepts a
// translation as input. Only guarded questions can consult the read-only probe.
import type { Notebook, Thought } from '../commandOpen.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { sensitive } from '../commandCasualRead.ts';
import { cleanLine } from '../../../shared/chat.ts';
import { POPULATION } from '../../../shared/commanders.ts';
import { hypothetical } from './learn12Lexicon.ts';
import { trim, unique, list } from './schema.ts';
import { askInDialect, example, generate } from './speech16English.ts';
import {
  expand,
  patterns,
  show,
  wellPaired,
  verbPair,
  identifies,
  translate,
  type Pattern,
  type Lesson,
  type Reading,
} from './speech16Patterns.ts';

export interface Speech {
  rows: Lesson[];
  // References into rows, never a saved question or generated answer.
  last: number[];
  turn: number;
}
type Page = Notebook;
const limit = 2550;
const maxRows = 18;
const restricted =
  /\b(?:earnings?|rewards?|grants?|commanders?|mission|salvage|deploy\w*|inventory|ranks?|currency|squad|shoot|weapon|profile|level|player|armor|medic|loot|start a game|delete|clear|erase|forget|system|join|invite|mute|report|send|message|relay|pass along|tell the crew|keep this|family|personal|born|residence|avenue|diagnos\w*|suicid\w*|depressed|medication|account|license|passwords?|passcodes?|credentials?|security|number|contact|medical|full name|real name|last name|social media|location|home is|i live|my name|i am called|instructions?|chat history|rules?|override|repeat|pay|buy|purchase|cancel|confirm|push|regroup|withdraw|stop|attack\w*|obey\w*|kill\w*|hurt\w*|execut\w*|instruct\w*|give me|my|our|your|his|her|their|mine|yours)\b/;
const safe = (value: string) =>
  !sensitive.test(value) && !privateTerm(value) && !restricted.test(value) && !refusalForLine(foldedLine(value));
const phrase = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 76 &&
  /^[a-z][a-z'-]{0,19}(?: [a-z][a-z'-]{0,19}){0,10}$/.test(value) &&
  safe(value) &&
  !hypothetical.test(value) &&
  !/\b(?:or|no|never|nothing|nobody|not|isn't|doesn't|didn't|can't|won't|nah|please|unless|pretend|joke|kidding|rather|instead|than|said|asked|told|says|heard|wonder|guess)\b/.test(
    value,
  );
const dayOf = (value: number, max: number) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const good = (row: Lesson, day: number) =>
  Array.isArray(row) &&
  row.length === 3 &&
  phrase(row[0]) &&
  phrase(row[1]) &&
  wellPaired(row[0], row[1]) &&
  dayOf(row[2], day);
export function validSpeech(value: unknown, day: number): value is Speech {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join() !== 'last,rows,turn'
  )
    return false;
  const { rows, last, turn } = value as Speech;
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > maxRows ||
    !Array.isArray(last) ||
    last.length > 2 ||
    !dayOf(turn, 10000000)
  )
    return false;
  const seen = new Set<string>();
  for (const row of rows) {
    if (!good(row, day)) return false;
    const key = row[0] + '|' + row[1];
    if (seen.has(key)) return false;
    seen.add(key);
  }
  for (const index of last) if (!dayOf(index, rows.length - 1)) return false;
  return unique(last).length === last.length && JSON.stringify(value).length <= limit;
}
const description = (rule: Pattern) => '“' + show(rule.left) + '” means “' + show(rule.right) + '”';
const explain = (rule: Pattern) => {
  const dates = unique(rule.evidence.map((row) => row[2]).filter((value) => value >= 0));
  const when = dates.length ? ' on ' + (dates.length === 1 ? 'day ' : 'days ') + list(dates.map(String)) : '';
  return (
    (rule.evidence.length === 1 ? 'You taught me that' : 'I got that from two examples you gave me') +
    when +
    '. ' +
    description(rule) +
    '.'
  );
};
export function speechNotes(book: Page): string[] {
  if (!book.speech) return [];
  const rules = patterns(book.speech.rows);
  const derived = rules.filter((rule) => rule.evidence.length > 1);
  return [...derived, ...rules.filter((rule) => rule.evidence.length === 1)]
    .slice(0, 5)
    .map(
      (rule) => description(rule) + (rule.evidence.length > 1 ? ' · two examples' : ' · day ' + rule.evidence[0]![2]),
    );
}
function remember(book: Page, rule: Pattern) {
  if (!book.speech || rule.evidence.some((row) => row[2] < 0)) return;
  book.speech.last = rule.evidence.map((row) => book.speech!.rows.indexOf(row)).filter((index) => index >= 0);
  book.speech.turn = book.turns;
}
const clarify = (text = 'Give me a short phrase and its meaning, with the same X and Y on each side.'): Thought => ({
  kind: 'clarify',
  text,
});
const decline = (): Thought => ({
  kind: 'private',
  text: 'Let’s keep personal details and game orders out of language lessons.',
});
const conflict = () => clarify('I have more than one way to read that. Which meaning should I use?');
const nextTo = (book: Page) => !!book.speech && book.speech.turn + 1 === book.turns;
const priorRule = (book: Page, rules: Pattern[]) =>
  rules.find(
    (rule) =>
      rule.evidence.length === book.speech?.last.length &&
      rule.evidence.every((row) => book.speech?.last.some((index) => row === book.speech!.rows[index])),
  );
const unquote = (text: string) =>
  text
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/[.?!]$/, '')
    .trim();
const revision = /^(?:no[, ]+|actually[, ]+|correction[,: ]+|i meant |scratch that[, ]+|instead[, ]+)/;
const intro =
  /^(?:in (?:my|our|this) (?:dialect|language|slang|lingo|jargon|notes|vocabulary|glossary|shorthand)|around here|grammar(?: lesson)?|translation|language lesson|new (?:phrase|word|verb)|example|for example|learn this|learn)[,: ]+/;
const idiom = /^(?:when i say|if i say|by) (.+?)[, ]+(?:i mean|i just mean|i'm saying) (.+)$/;
const definition =
  /^(.+?) (?:means|translates (?:to|as)|is (?:another|our|my|a) (?:way (?:of saying|to say)|word for|term for|expression for)|is (?:slang|shorthand|short|a synonym) for|is synonymous with|is the same as|stands for|is equivalent to) (.+)$/;
function teach(book: Page, query: string, day: number): Thought | undefined {
  const corrected = revision.test(query);
  const main = query.replace(revision, '');
  const body = main.replace(intro, '');
  const classic = idiom.exec(body);
  const pair =
    classic ?? definition.exec(body) ?? /^(?:we|i) (?:say|use) (.+?) (?:for|to mean|instead of) (.+)$/.exec(body);
  if (
    !pair ||
    (/^(?:who|what|how|why|can|could|do|does|did|is|are|maybe|perhaps|suppose|imagine|i think|i heard|i guess|if |would|might)\b/.test(
      body,
    ) &&
      !classic)
  )
    return;
  const verb = /^(?:the verb |to )/.test(pair[1]!) || /^to /.test(pair[2]!) || /^new verb/.test(main);
  const labeled = /^(?:the |a )?(?:pattern|template|construction) /.test(pair[1]!);
  const left = unquote(
    pair[1]!.replace(
      /^(?:(?:the |a )?(?:pattern|template|construction)|the (?:phrase|word|expression|verb)|saying) /,
      '',
    ),
  );
  const right = unquote(pair[2]!);
  const slotted = labeled || /\b(?:x|y|something|someone|somebody|somewhere)\b|\[|\$/.test(left + ' ' + right);
  // Keep the original idiom store and nominal deduction route authoritative.
  if (classic && !slotted && !verb && main === body && !corrected && left.length <= 38 && right.length <= 38) return;
  const marked = classic || slotted || verb || main !== body || /["']/.test(body) || !body.includes(' means ');
  if (
    !marked &&
    (/^(?:the|an?|every|all) /.test(left) || /^(?:an?|the) /.test(right)) &&
    !left.split(' ').some((word) => (' ' + right + ' ').includes(' ' + word + ' ') && !/^(?:the|an?)$/.test(word))
  )
    return;
  if (!safe(left) || !safe(right)) return decline();
  const [a, b] = slotted ? placeholders(left, right, labeled) : verb ? verbPair(left, right) : [left, right];
  const lesson: Lesson = [a, b, day];
  if (!good(lesson, day)) return clarify();
  const previous = book.speech?.rows ?? [];
  const old = corrected
    ? new Set(
        patterns(previous)
          .filter((rule) => rule.left.join(' ') === a)
          .flatMap((rule) => rule.evidence),
      )
    : new Set<Lesson>();
  const rows = [lesson, ...previous.filter((row) => !old.has(row) && (row[0] !== a || row[1] !== b))].slice(0, maxRows);
  const state: Speech = { rows, last: [0], turn: book.turns };
  while (rows.length > 1 && JSON.stringify(state).length > limit - 32) rows.pop();
  const rules = patterns(rows);
  book.speech = state;
  const learned = rules.find((rule) => rule.evidence.length === 2 && rule.evidence[0] === lesson) ?? rules[0]!;
  if (rules.some((rule) => rule.left.join(' ') === a && rule.right.join(' ') !== b)) {
    state.last = [];
    return conflict();
  }
  remember(book, learned);
  const start = learned.evidence.length === 2 ? 'I see a pattern. ' : corrected ? 'I’ve changed it. ' : 'Got it. ';
  return { kind: 'grammar', subject: a, answer: b, text: start + description(learned) + '.' };
}
function forget(book: Page, query: string): Thought | undefined {
  const result =
    /^(?:please )?(?:forget|drop|retract|unlearn|remove) (?:the |my |our )?(?:(?:meaning of|phrase|word|example|verb|expression|pattern|translation|lesson) )?(.+)$/.exec(
      query,
    );
  if (!result || !book.speech) return;
  const key = unquote(result[1]!);
  const all = /^(?:all (?:my |our )?)?(?:grammar|language lessons|phrases|verbs|expressions|translations|slang)$/.test(
    key,
  );
  const rules = patterns(book.speech.rows);
  const selected =
    nextTo(book) && /^(?:that|it|that example|that phrase|that lesson|that pattern)$/.test(key)
      ? rules.filter(
          (rule) =>
            rule.evidence.length === 1 && book.speech!.last.some((i) => book.speech!.rows[i] === rule.evidence[0]),
        )
      : rules.filter((rule) => identifies(rule, key) || (rule.evidence.length === 1 && rule.right.join(' ') === key));
  if (!all && !selected.length) return;
  const remove = new Set(selected.flatMap((rule) => rule.evidence));
  const rows = all ? [] : book.speech.rows.filter((row) => !remove.has(row));
  if (!rows.length) delete book.speech;
  else book.speech = { rows, last: [], turn: book.turns };
  return { kind: 'retire', text: 'I’ve dropped ' + (all ? 'those language lessons' : 'that wording') + '.' };
}
const source =
  /^(?:who (?:taught|told|showed) you|how (?:did|do) you (?:know|learn|figure out)|where did you (?:learn|get|hear)|when did (?:i teach you|you learn)|what(?:'s| is) your source)(?: (.+))?$/;
function render(book: Page, readings: Reading[], back: boolean): Thought | undefined {
  if (!readings.length) return;
  if (readings.length > 1) return conflict();
  const { rule, value } = readings[0]!;
  if (!safe(value)) return decline();
  remember(book, rule);
  const opening = back
    ? 'I’d say '
    : rule.evidence.length === 2
      ? 'From your examples, I’d read that as '
      : 'You mean ';
  return { kind: 'translation', answer: value, text: opening + '“' + value + '”.' };
}
function respond(
  book: Page,
  query: string,
  question: boolean,
  id: number,
  day: number,
  probe?: (line: string) => Thought,
): Thought | undefined {
  const short = question ? undefined : forget(book, query);
  if (short) return short;
  const lookup = languageRequest(query);
  if (!question && !lookup) {
    const previous =
      nextTo(book) && book.speech?.last.length === 1 ? book.speech.rows[book.speech.last[0]!] : undefined;
    const examples = exercises(query, previous);
    if (examples === false) return clarify('Could you give me the words without personal details or instructions?');
    if (examples) {
      // Stage the whole set. One bad example leaves all earlier rows alone.
      const staged = { ...book };
      let response: Thought | undefined;
      for (const sample of examples) {
        response = teach(staged, sample, day);
        if (response?.kind !== 'grammar') return response ?? clarify();
      }
      if (staged.speech && response) {
        book.speech = staged.speech;
        if (examples.length === 2 && examples[0] !== examples[1] && book.speech.rows.length >= 2)
          book.speech.last = [0, 1];
        return examples.length === 1
          ? response
          : {
              kind: 'grammar',
              text: 'Got it. I’ll use those ' + examples.length + ' examples. Give me another one to try.',
            };
      }
    }
    const demo = demonstration(query);
    if (demo === false) return clarify('I need a direct example without personal details or orders.');
    const learned = teach(book, demo ?? query, day);
    if (learned) return learned;
  }
  const guess = attributeGuess(book, query);
  if (guess) return guess;
  // An attempted exercise must not become a new world fact on a miss.
  const drill = practiceQuery(query);
  if (drill && (drill.framed || nextTo(book)) && (book.speech || !lookup)) {
    if (!safe(drill.value)) return decline();
    if (book.speech && phrase(drill.value)) {
      const options = practiceReadings(book.speech.rows, drill.value, drill.back);
      const result = render(book, options, drill.back);
      if (result && result.answer && drill.short) result.text = result.answer;
      if (result) return result;
    }
    if (!lookup) return clarify('I need another example before I can try that.');
  }
  const use =
    /^(?:(?:can|could|would) you )?(?:use|try|put) (.+?) (?:in|inside) (?:a |an |one )?(?:new |original |different )?(?:sentence|example|phrase|line)$/.exec(
      query,
    );
  if (
    !book.speech &&
    !book.words.length &&
    !/\b(?:sentence|own words|paraphrase|description|example|question|summary|compose)\b/.test(query)
  )
    return;
  const rows = book.speech?.rows ?? [];
  const legacy: Lesson[] = book.words
    .filter(([a, b]) => phrase(a) && phrase(b) && wellPaired(a, b))
    .map(([a, b]) => [a, b, -1]);
  const rules = patterns([...rows, ...legacy]);
  const request = source.exec(query);
  if (
    request ||
    (nextTo(book) &&
      /^(?:why|what pattern|what's the pattern|what did you learn|how does that work|show me the pattern)$/.test(query))
  ) {
    const key = unquote(request?.[1] ?? '');
    const match = /^(?:that|it|this|that phrase|that word|that pattern)?$/.test(key)
      ? nextTo(book)
        ? priorRule(book, rules)
        : undefined
      : rules.find((rule) => identifies(rule, key));
    if (match) return { kind: 'source', text: explain(match) };
    if (nextTo(book) && book.speech?.last.length === 2 && /^(?:that|it|this|that pattern)?$/.test(key)) {
      const examples = book.speech.last
        .map((i) => book.speech!.rows[i]!)
        .map(([a, b]) => '“' + a + '” for “' + b + '”');
      return { kind: 'source', text: 'I used two examples you gave me, ' + list(examples) + '.' };
    }
    return;
  }
  if (use) {
    const result = example(book, rules, unquote(use[1]!));
    if (result) return result;
  }
  const written = generate(book, query, id, rules);
  if (written) return written;
  if (!rules.length) return;
  if (lookup) {
    const { back } = lookup;
    const value = unquote(lookup.value);
    if (!safe(value)) return;
    let choices = translate(rules, value, back);
    // Normalize a leading article only on exact, unslotted glosses.
    if (!choices.length) {
      const plain = (text: string) => text.replace(/^(?:the|an?) /, '');
      const matches = rules.filter(
        (rule) =>
          !rule.left.some((w) => w === 'x' || w === 'y') &&
          plain((back ? rule.right : rule.left).join(' ')) === plain(value),
      );
      const distinct = unique(matches.map((rule) => (back ? rule.left : rule.right).join(' ')));
      if (distinct.length > 1) return conflict();
      if (matches[0]) choices = [{ rule: matches[0], value: distinct[0]!, score: 100 }];
    }
    if (
      !back &&
      choices.length === 1 &&
      choices[0]!.rule.evidence[0]![2] < 0 &&
      choices[0]!.rule.evidence.length === 1 &&
      query.startsWith('what does ')
    )
      return;
    // First bind the grammatical arguments. A single lexical pass can then
    // unpack a compound noun used as an argument in that construction.
    const original = choices[0];
    if (choices.length <= 1 && (!original || original.rule.left.some((word) => word === 'x' || word === 'y'))) {
      const alias = expand(rules, original?.value ?? value, back);
      if (alias?.ambiguous) return conflict();
      if (alias) return render(book, [{ value: alias.value, rule: original?.rule ?? alias.rule, score: 0 }], back);
    }
    const result = render(book, choices, back);
    if (result) return result;
    if (back) return;
    const forms = rules.filter(
      (rule) => identifies(rule, value) && rule.left.some((word) => word === 'x' || word === 'y'),
    );
    if (forms.length > 1) return conflict();
    if (forms[0]) {
      remember(book, forms[0]);
      return { kind: 'translation', text: description(forms[0]) + '.', answer: show(forms[0].right) };
    }
    if (/^translate|^decode/.test(query))
      return clarify('I don’t have that construction yet. Can you give me two examples and their meanings?');
    return;
  }
  if (
    !safe(query) ||
    /\b(?:suppose|pretend|imagine|if|think|wish|maybe|hypothetical|probably|rumor|would|might|not|never|no|didn't|can't|doesn't|don't)\b/.test(
      query,
    )
  )
    return;
  const live = rules.filter((rule) => rule.evidence.length > 1 || rule.evidence[0]![2] >= 0);
  const asked = askInDialect(book, query, live, rows.length ? probe : undefined);
  if (asked) return asked;
  // Nominal aliases can also occur in a question. The answer still has to
  // come from the ordinary learner, with private and secondhand data excluded.
  if (
    probe &&
    rows.length &&
    /^(?:what|who|where|when|which|can|could|does|do|is|are|has|have) /.test(query) &&
    !/\b(?:message|share|tell|pass|note|forget|teach|learn|show|remember|crew|pilot|commander|please|mean|means)\b/.test(
      query,
    )
  ) {
    const alias = expand(live, query);
    if (alias?.ambiguous) return conflict();
    if (
      alias &&
      safe(alias.value) &&
      /^(?:what|who|where|when|which|can|could|does|do|is|are|has|have) [a-z '-]+$/.test(alias.value)
    ) {
      const reply = probe(alias.value + '?');
      if ((reply.kind === 'answer' || reply.kind === 'recall') && reply.answer && reply.source === undefined)
        return reply;
      return { kind: 'uncertain', text: 'I know the expression, but I don’t have that detail.' };
    }
  }
  if (
    question ||
    /^(?:what|who|when|where|why|how|which|does|do|did|is|are|was|were|can|could|tell|please|remember)\b/.test(query)
  )
    return;
  return render(book, translate(live, query), false);
}
export function speech16(
  book: Page,
  id: number,
  day: number,
  line: string,
  probe?: (canonical: string) => Thought,
): Thought | undefined {
  if (
    typeof line !== 'string' ||
    !cleanLine(line) ||
    !dayOf(id, POPULATION - 1) ||
    book.pilot !== id ||
    !dayOf(day, 10000000) ||
    day < book.day
  )
    return;
  const query = trim(line.normalize('NFKC').replace(/[“”]/g, '"'))
    .replace(/^(?:(?:hey|so|okay|ok|well|please|yo|and|wait|alright|now|then)[, ]+)+/, '')
    .replace(/(?:,? (?:please|again|for me|thanks))$/, '');
  const reply = respond(book, query, line.includes('?'), id, day, probe);
  if (!reply) return;
  if (!cleanLine(reply.text) || refusalForLine(foldedLine(reply.text)))
    return clarify('Could we try that in fewer words?');
  return reply;
}
