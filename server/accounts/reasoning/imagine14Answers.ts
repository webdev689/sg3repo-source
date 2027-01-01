import { assess, connected, proof, rule, report, type Answer, type Row } from '../commandMechanismGraph.ts';
import { parse } from '../commandMechanismLanguage.ts';
import { changed, named } from '../commandMechanism.ts';
import { naturalForm } from '../commandMechanismForms.ts';
import { worldTurn } from './world.ts';
import { answer12 } from './ask12.ts';
import { ago, cap, list, mentions, unique } from './schema.ts';
import { describe, describePin, type Model, type Focus, type Step } from './imagine14Model.ts';

export const unsure = 'I can’t establish that from these assumptions.';
const state = (name: string, value: Answer | undefined) =>
  named(name) +
  {
    yes: ' would be on',
    no: ' would be off',
    unknown: ' is uncertain',
    conflict: ' has conflicting reports',
  }[value ?? 'unknown'];
function result(view: Model, node: string) {
  const { graph, pins } = view;
  const trace = proof(graph, node, pins);
  const values = assess(graph, pins);
  if (trace.answer === 'unknown' || trace.answer === 'conflict') {
    // The current game proof exports the traversed rows. Derive gaps only
    // along unresolved links. A satisfied OR may include unused inputs.
    const missing = (name: string) => {
      const reading = values.get(name);
      return !reading || reading === 'unknown' || reading === 'conflict';
    };
    const unresolved = unique([
      node,
      ...trace.evidence.flatMap(([name, , inputs]) => (missing(name) ? inputs : [])),
    ]).filter(missing);
    const conflict = unresolved.find((name) => values.get(name) === 'conflict');
    if (conflict) return 'The reports conflict on ' + named(conflict) + '. I can’t settle ' + named(node) + '.';
    const open = unresolved.find((name) => !graph.rows.some(([effect, kind]) => name === effect && rule(kind)));
    if (open && open !== node) return 'I can’t tell yet about ' + named(node) + '. Is ' + named(open) + ' active?';
    if (graph.rows.some(([effect, kind]) => effect === node && kind === 'cause'))
      return 'I can’t tell whether ' + named(node) + ' follows. Missing one trigger doesn’t rule out another.';
    if (open) return 'I have no independent reading for ' + named(node) + '.';
    return 'I can’t establish ' + named(node) + ' from that chain. I need an independent reading.';
  }
  const event = graph.rows.some(([effect, kind]) => effect === node && (kind === 'cause' || kind === 'block'));
  const target = event
    ? named(node) + (trace.answer === 'yes' ? ' would follow' : ' would be blocked')
    : state(node, trace.answer);
  const path = unique(
    trace.evidence.flatMap(([name, kind]) =>
      rule(kind) && name !== node && values.get(name) === trace.answer ? [name] : [],
    ),
  );
  if (!path.length) return cap(target) + '.';
  return cap(state(path[0]!, trace.answer)) + ', so ' + target + '.';
}
function ruleText([name, kind, inputs]: Row) {
  if (kind === 'need') return named(name) + ' needs ' + list(inputs.map(named), 'or');
  return list(inputs.map(named)) + (kind === 'block' ? ' blocks ' : ' triggers ') + named(name);
}
function reasoning(view: Model, node: string) {
  const { graph, pins } = view;
  const trace = proof(graph, node, pins);
  if (trace.answer === 'unknown' || trace.answer === 'conflict') return result(view, node);
  const support = trace.evidence.filter(([, kind]) => rule(kind) && !(kind === 'block' && trace.answer === 'yes'));
  const reports = trace.evidence.filter(([, kind]) => report(kind));
  const given = reports[0];
  const assumption = trace.assumptions.length
    ? 'We assumed ' + list(trace.assumptions.slice(0, 3).map(describePin)) + '.'
    : '';
  const reading = given
    ? 'You reported ' + changed(given[0], given[1] === 'up') + ' ' + ago(graph.day, given[3]) + '.'
    : '';
  const links = support
    .slice(0, 3)
    .reverse()
    .map((row) => cap(ruleText(row)) + '.');
  const chain = [assumption, ...links, reading].filter(Boolean);
  if (!chain.length) return unsure;
  return chain.reduce((text, next) => (text.length + next.length < 201 ? (text + ' ' + next).trim() : text), '');
}
function rephrase(query: string) {
  return query
    .replace(/^where (?:would|might|could|will) (.+?) (?:be|end up|go)$/, 'where is $1')
    .replace(/^who (?:would|will) (?:have|hold|carry) /, 'who has ')
    .replace(/^(?:would|will) (.+?) (?:still )?be (in|on|at|under|with|inside|near|behind|beside) /, 'is $1 $2 ')
    .replace(/^(?:would|could) (.+?) (?:still )?be able to /, 'can $1 ')
    .replace(/^could /, 'can ')
    .replace(/^what (?:would|could) (.+?) (?:be able to )?do$/, 'what can $1 do')
    .replace(/^what (.+?) would (.+) be$/, 'what $1 is $2')
    .replace(/^what would (.+?) be made of$/, 'what is $1 made of')
    .replace(/\b(?:actually|really|still|then|now)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
export function graphQuestion(view: Model, query: string, focus?: Focus) {
  const text = query
    .replace(/^(?:what would it take to|what can (?:we|i) do to) /, 'how could we ')
    .replace(/^how (?:can|could) (?:we|i) (?:make|get) (.+) (?:work|run)$/, 'how could we restore $1');
  const parsed = parse(naturalForm(view.graph, text) ?? text, view.graph.day, focus?.[1]);
  if (parsed?.kind === 'ask' && !parsed.pins && ['why', 'root', 'status', 'restore', 'prevent'].includes(parsed.ask))
    return parsed;
  return;
}
function question([task, name, relation]: Focus) {
  switch (task) {
    case 'where':
      return 'where is the ' + name;
    case 'holder':
      return 'who has the ' + name;
    case 'status':
      return 'is the ' + name + ' on';
    case 'property':
      return relation === 'kind'
        ? 'what is a ' + name
        : relation === 'can'
          ? 'what can ' + name + ' do'
          : relation === 'material'
            ? 'what is ' + name + ' made of'
            : 'what ' + relation + ' is ' + name;
  }
}
interface Reply {
  focus: Focus;
  text: string;
}
export function answer(view: Model, focus: Focus, raw = ''): Reply {
  const { graph, scene, facts } = view;
  const query = rephrase(raw || question(focus));
  const request = graphQuestion(view, query, focus);
  if (request && (request.ask === 'status' || request.ask === 'why' || request.ask === 'root'))
    return {
      focus: ['status', request.node, ''],
      text: request.ask === 'status' ? result(view, request.node) : reasoning(view, request.node),
    };
  const imagined = { ...scene, focus: focus[1], item: focus[1] };
  const response = worldTurn(imagined, graph.pilot, graph.day, query + '?');
  if (response) {
    const name = response.subject || focus[1];
    return { focus: [/^who has /.test(query) ? 'holder' : 'where', name, ''], text: cap(response.text) };
  }
  const detail = answer12(query, focus[1], facts, graph.day);
  if (detail) {
    const name = detail.subject ?? detail.fact?.subject ?? focus[1];
    const relation = detail.fact?.relation ?? (focus[0] === 'property' ? focus[2] : 'kind');
    return { focus: ['property', name, relation], text: detail.text };
  }
  if (!raw && focus[0] === 'status') return { focus, text: result(view, focus[1]) };
  return { focus, text: unsure };
}
export function explain(view: Model, steps: Step[], focus: Focus) {
  const [task, name] = focus;
  if (task === 'status') return reasoning(view, name);
  const latest = steps.at(-1)!;
  if (task === 'property') {
    const claim = steps.findLast((step) => step[0] === 'assume' && step[1] === name) ?? latest;
    const result = answer(view, focus);
    return 'We assumed ' + describe(claim) + '. ' + result.text;
  }
  const proof = worldTurn({ ...view.scene, item: name, focus: name }, view.graph.pilot, view.graph.day, 'why?');
  const source = proof?.text.replace(/^You told me /i, 'In this version, ');
  if (latest[0] === 'omit') return 'We skipped the move of the ' + latest[1][1] + '. ' + answer(view, focus).text;
  return source ?? unsure;
}
export function compare(view: Model, other: Model, focus: Focus, prior: boolean) {
  const lead = prior ? 'Earlier' : 'From your reports';
  if (focus[0] === 'status') {
    const name = focus[1];
    const before = assess(other.graph, other.pins).get(name);
    const now = assess(view.graph, view.pins).get(name);
    return lead + ', ' + state(name, before) + '. In this version, ' + state(name, now) + '.';
  }
  const left = answer(other, focus).text,
    right = answer(view, focus).text;
  if (left === right) return 'Both versions give the same answer. ' + left;
  return lead + ', I had this. ' + left + ' Now I get a different answer. ' + right;
}
export function nextFocus(view: Model, prior: Focus, current: Focus, step: Step) {
  if (
    prior[0] === 'status' &&
    step[0] === 'set' &&
    connected(
      view.graph,
      step[1].map((pin) => pin[0]),
    ).includes(prior[1])
  )
    return prior;
  if ((prior[0] === 'where' || prior[0] === 'holder') && step[0] === 'move') {
    const subject = step[1][1];
    if (mentions(answer(view, prior).text.toLowerCase(), [subject]).length) return prior;
  }
  return current;
}
