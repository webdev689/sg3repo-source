// Requirements constrain what is possible. A sufficient trigger predicts an
// outcome. Neither direction alone tells us what actually happened in the field.
import { asLine } from './commandConceptGrammar.ts';
import { assess, type Mechanism } from './commandMechanismGraph.ts';

type Inquiry = { kind: 'guarantee' | 'necessity' | 'reverse' | 'separate'; target: string; input?: string };

function question(text: string): Inquiry | undefined {
  const value = asLine(text);
  const enough =
    /^(?:does|would|will) (.+?) (?:alone )?guarantee (.+)$/.exec(value) ??
    /^is (.+?) (?:alone )?(?:enough|sufficient) (?:for |to )(.+)$/.exec(value);
  if (enough) return { kind: 'guarantee', input: enough[1]!, target: enough[2]! };
  const required = /^is (.+?) (?:necessary|required|essential) (?:for |to )(.+)$/.exec(value);
  if (required) return { kind: 'necessity', input: required[1]!, target: required[2]! };
  const backwards = /^(?:does|would) (.+?) (?:alone )?(?:prove|confirm|establish) (.+)$/.exec(value);
  if (backwards) return { kind: 'reverse', target: backwards[1]!, input: backwards[2]! };
  const separate =
    /^(?:what (?:else )?(?:might|could|can) explain|how (?:can|could|do) (?:we|i|you) tell what (?:caused|triggered)|what should (?:i|we) check for) (.+)$/.exec(
      value,
    );
  if (separate) return { kind: 'separate', target: separate[1]! };
  return;
}
export const inquiryLine = (line: string) => !!question(line);

function resolve(book: Mechanism, raw: string, focus?: string) {
  const name = raw
    .replace(/^(?:(?:i|we|you) can )?(?:start|open|run|operate|use|power|activate) /, '')
    .replace(/^(?:a|an|the) /, '')
    .replace(/ (?:alone|works|runs|happened|occurred|is online|will run|to run|to work)$/, '');
  if (/^(?:it|that|this)$/.test(name)) return focus;
  const nodes = new Set(book.rows.flatMap(([effect, , inputs]) => [effect, ...inputs]));
  if (nodes.has(name)) return name;
  const options = [...nodes].filter((node) => node.endsWith(' ' + name));
  return options.length === 1 ? options[0] : undefined;
}

// Find the currently unknown input that best separates the remaining direct
// hypotheses. The list is open, so even one possible route is never called proof.
function differentiate(book: Mechanism, target: string) {
  const readings = assess(book);
  const causes = book.rows.filter(([effect, kind]) => effect === target && kind === 'cause');
  if (!causes.length) return 'I have no recorded trigger for ' + target + '. A link alone wouldn’t tell me.';
  if (
    readings.get(target) === 'conflict' ||
    causes.some(([, , terms]) => terms.some((term) => readings.get(term) === 'conflict'))
  )
    return 'The reports conflict. I need a consistent reading before I can separate the causes.';
  if (readings.get(target) === 'no')
    return 'Your reports point against ' + target + '. First check whether it actually happened.';
  const routes = causes.filter(([, , inputs]) => inputs.every((term) => readings.get(term) !== 'no'));
  if (!routes.length) return 'The triggers you gave me are ruled out. I need another explanation for ' + target + '.';
  const alternatives = routes.map(([, , inputs]) => inputs.join(' and ')).sort();
  if (routes.length === 1)
    return 'One recorded possibility is ' + alternatives[0] + '. That alone doesn’t prove the cause.';
  const inputs = [...new Set(routes.flatMap(([, , terms]) => terms))].sort();
  let best = '',
    eliminated = 0;
  for (const term of inputs) {
    if (readings.get(term) !== 'unknown') continue;
    const count = routes.filter(([, , terms]) => terms.includes(term)).length;
    if (count < routes.length && count * (routes.length - count) > eliminated) {
      best = term;
      eliminated = count * (routes.length - count);
    }
  }
  if (best) {
    const next = routes.find(([, , terms]) => !terms.includes(best))![2].join(' and ');
    return 'Check ' + best + '. If it was absent, rule out anything that needs it. I’d still consider ' + next + '.';
  }
  return 'I have ' + routes.length + ' possible paths to ' + target + '. The outcome alone doesn’t identify one.';
}

export function inquiry(book: Mechanism, line: string, recent: boolean) {
  const request = question(line);
  if (!request || !book.rows.length) return;
  const focus = recent ? book.focus : undefined;
  const target = resolve(book, request.target, focus);
  let input = request.input && resolve(book, request.input, focus);
  // A pronoun may refer to the entire preceding requirement. Only recover its
  // subject when the target has a single input. Multiple antecedents need clarification.
  if (request.kind === 'guarantee' && target && target === input && /^(?:it|that|this)$/.test(request.input!)) {
    const items = new Set(
      book.rows.flatMap(([name, kind, terms]) =>
        name === target && (kind === 'need' || kind === 'cause') ? terms : [],
      ),
    );
    if (items.size !== 1) return 'Which condition do you mean? Give me its full name.';
    input = [...items][0];
  }
  if (!target || (!input && request.kind !== 'separate'))
    return 'I need the full names of the links you want me to check.';
  if (request.kind === 'separate') return differentiate(book, target);
  if (!input || target === input) return 'I need two different conditions to compare.';
  const rows = book.rows.filter(([effect]) => effect === target);
  const necessary = rows.some(([, kind, terms]) => kind === 'need' && terms.length === 1 && terms[0] === input);
  const substitute = rows.find(([, kind, terms]) => kind === 'need' && terms.includes(input) && terms.length > 1);
  const causes = rows.filter(([, kind]) => kind === 'cause');
  const direct = causes.some(([, , terms]) => terms.includes(input) && terms.length === 1);
  if (assess(book).get(target) === 'conflict')
    return 'The reports disagree on ' + target + '. I need that cleared up first.';
  if (request.kind === 'necessity') {
    if (necessary) return 'Yes, you made ' + input + ' a requirement for ' + target + '.';
    if (substitute)
      return 'That condition can also be met by ' + substitute[2].filter((term) => term !== input).join(' or ') + '.';
    return 'I have no rule making ' + input + ' mandatory for ' + target + '.';
  }
  if (request.kind === 'reverse') {
    if (necessary)
      return (
        'Under your rule, ' + target + ' requires ' + input + '. That doesn’t establish what caused ' + target + '.'
      );
    if (!causes.some(([, , terms]) => terms.includes(input))) return 'I can’t infer ' + input + ' from ' + target + '.';
    const other = causes.find(([, , terms]) => !terms.includes(input));
    if (other)
      return 'No. You also listed ' + other[2].join(' and ') + ' as a trigger. The outcome alone doesn’t settle it.';
    return 'No. A trigger can explain an outcome without being its only possible cause.';
  }
  if (direct) {
    const restricted = rows.some(([, kind, terms]) => kind === 'block' || (kind === 'need' && !terms.includes(input)));
    if (restricted)
      return 'You listed ' + input + ' as a trigger, but other conditions still matter for ' + target + '.';
    return 'Yes, under the rule you gave me, ' + input + ' by itself triggers ' + target + '.';
  }
  if (necessary)
    return 'No guarantee. You said the ' + target + ' needs the ' + input + '. You didn’t say that alone is enough.';
  return 'I have no rule saying ' + input + ' alone guarantees ' + target + '.';
}
