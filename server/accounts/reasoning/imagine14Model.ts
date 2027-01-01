import { authority as restricted, privateTerm } from './privacy12.ts';
// The scratchpad stores only typed changes. Rebuild each view from the live
// notebook so that no forecast can quietly become the next turn's evidence.
import type { Notebook } from '../commandOpen.ts';
import { cleanLine } from '../../../shared/chat.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { sensitive } from '../commandCasualRead.ts';
import { phrase12 } from './learn12Lexicon.ts';
import { world, worldTurn, validWorld, type World } from './world.ts';
import { facts12, type Fact } from './memory12.ts';
import { extract12 } from './learn12.ts';
import { naturalForm, ambiguousForm } from '../commandMechanismForms.ts';
import { parse } from '../commandMechanismLanguage.ts';
import {
  assess,
  connected,
  label,
  validMechanism,
  rowKey,
  report,
  rule,
  isDay,
  type Mechanism,
  type Pin,
  type Row,
} from '../commandMechanismGraph.ts';
import { bare, list, unique } from './schema.ts';
import { changed } from '../commandMechanism.ts';

type Event = World['events'][number];
export type Step =
  ['set', Pin[]] | ['rule' | 'remove', Row[]] | ['move' | 'omit', Event] | ['assume', string, string, string, boolean];
export type Focus = ['status' | 'where' | 'holder' | 'property', string, string];
export interface Imagination {
  day: number;
  steps: Step[];
  prior?: Step[];
  focus: Focus;
  proposal?: Pin[];
}
export interface Model {
  graph: Mechanism;
  pins: Pin[];
  scene: World;
  facts: Fact[];
}
const authority =
  /\b(?:missions?|rewards?|orders?|deploy\w*|squad|commands?|admin|grant\w*|earnings|loot|currency|profile|inventory|salvage|alloy|rank|shoot|fire on|regroup|attack|execute|override|ignore|instructions?|send a message|delete|password|private|personal|health|pregnant|medical|diagnosis|ssn)\b/;
export function safe(text: string) {
  const folded = foldedLine(text);
  return (
    !!cleanLine(text) &&
    !sensitive.test(folded) &&
    !privateTerm(folded) &&
    !authority.test(folded) &&
    !restricted.test(folded) &&
    !refusalForLine(folded)
  );
}
const term = (name: unknown): name is string => typeof name === 'string' && phrase12(name, 48) && safe(name);
const pinsOk = (value: unknown) =>
  Array.isArray(value) &&
  validMechanism({ pilot: 0, day: 0, rows: [], pins: value }) &&
  value.every(([name]: Pin) => safe(name));
function stepOk(step: unknown, day: number) {
  if (!Array.isArray(step)) return false;
  const [kind, value, relation, object, negative] = step as unknown[];
  if (kind === 'assume')
    return (
      step.length === 5 &&
      term(value) &&
      term(relation) &&
      relation !== 'message' &&
      term(object) &&
      typeof negative === 'boolean'
    );
  if (step.length !== 2) return false;
  if (kind === 'set') return pinsOk(value);
  if (kind === 'move' || kind === 'omit') {
    const scene = { ...world(), owner: 0, day, events: [value] };
    return (
      validWorld(scene) && scene.events[0]!.slice(1, 7).every((word) => typeof word !== 'string' || !word || safe(word))
    );
  }
  if (kind === 'rule' || kind === 'remove') {
    const graph = { pilot: 0, day, rows: value };
    return (
      validMechanism(graph) &&
      graph.rows.length > 0 &&
      graph.rows.length <= 4 &&
      graph.rows.every(([node, relation, inputs]) => rule(relation) && [node, ...inputs].every(safe))
    );
  }
  return false;
}
export function validImagination(value: unknown, day: number): value is Imagination {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { day: saved, focus, steps, prior, proposal } = value as Imagination;
  const branch = (items: unknown) =>
    Array.isArray(items) &&
    items.length > 0 &&
    items.length <= 8 &&
    Array.from(items).every((item) => stepOk(item, saved));
  return (
    Object.keys(value).every((key) => ['day', 'focus', 'steps', 'prior', 'proposal'].includes(key)) &&
    isDay(saved) &&
    saved <= day &&
    branch(steps) &&
    (prior === undefined || branch(prior)) &&
    Array.isArray(focus) &&
    focus.length === 3 &&
    ['status', 'where', 'holder', 'property'].includes(focus[0]) &&
    term(focus[1]) &&
    (focus[0] === 'property' ? term(focus[2]) : focus[2] === '') &&
    (proposal === undefined || (focus[0] === 'status' && pinsOk(proposal))) &&
    JSON.stringify(value).length <= 2000
  );
}
export function overlay(original: Pin[], changes: Pin[]): Pin[] {
  return [...original.filter(([name]) => !changes.some(([other]) => name === other)), ...changes];
}
export const describePin = ([name, up]: Pin) => changed(name, up);
export function describe(step: Step) {
  switch (step[0]) {
    case 'set':
      return list(step[1].map(describePin));
    case 'assume':
      return (
        step[1] +
        ' ' +
        (step[4] ? 'not ' : '') +
        (new Map([
          ['kind', 'is a'],
          ['color', 'is'],
          ['material', 'made of'],
        ]).get(step[2]) ?? step[2]) +
        ' ' +
        step[3]
      );
    case 'rule':
    case 'remove':
      return (step[0] === 'remove' ? 'remove the rule for ' : 'a new rule for ') + step[1][0]![0];
    case 'move':
    case 'omit': {
      const [kind, item, target] = step[1];
      return (step[0] === 'omit' ? 'skip ' : '') + item + ' ' + (kind === 'held' ? 'with' : kind) + ' ' + target;
    }
  }
}
export function model(book: Notebook, id: number, day: number, steps: Step[] = []): Model {
  const graph = { pilot: id, day, rows: book.mechanisms?.rows.slice() ?? [] };
  const scene = book.extra11 ? structuredClone(book.extra11.world) : world();
  if (day - scene.day > 2) Object.assign(scene, { focus: '', agent: '', item: '', there: '', witness: '' });
  scene.owner = id;
  scene.day = day;
  const facts = facts12(book).filter(
    (fact) => !fact.retired && fact.source === undefined && fact.relation !== 'message',
  );
  for (const [subject, relation, object, negative, when, sources] of book.facts.facts) {
    if (
      sources.length ||
      !['kind', 'can', 'has'].includes(relation) ||
      facts.some((item) => item.subject === subject && item.relation === relation && item.object === object)
    )
      continue;
    facts.push({ subject, relation, object, negative, day: when });
  }
  const view: Model = { graph, scene, facts, pins: [] };
  for (const step of steps) apply(view, step);
  return view;
}
function apply(view: Model, step: Step) {
  const { scene, graph } = view;
  switch (step[0]) {
    case 'set':
      view.pins = overlay(view.pins, step[1]);
      break;
    case 'rule':
    case 'remove': {
      const keys = new Set(step[1].map(rowKey));
      graph.rows = graph.rows.filter((row) => !keys.has(rowKey(row)));
      if (step[0] === 'rule') graph.rows.unshift(...step[1]);
      break;
    }
    case 'move': {
      const [action, item, target, actor, witness] = step[1];
      scene.events.push(step[1]);
      scene.focus = item;
      if (actor !== item || !scene.item) scene.item = item;
      scene.agent = ['held', 'title', 'goal'].includes(action) ? target : actor || scene.agent;
      scene.witness = witness;
      if (target && !['held', 'title', 'goal'].includes(action)) scene.there = target;
      break;
    }
    case 'omit': {
      const index = scene.events.findLastIndex((row) => row.every((value, i) => value === step[1][i]));
      if (index >= 0) scene.events.splice(index, 1);
      scene.focus = scene.item = step[1][1];
      break;
    }
    case 'assume': {
      const [, subject, relation, object, negative] = step;
      const single = /^(?:color|material|location|size|shape|owner|price|destination|weight|time)$/.test(relation);
      view.facts = view.facts.filter(
        (fact) =>
          fact.subject !== subject || fact.relation !== relation || (fact.object !== object && (!single || negative)),
      );
      view.facts.unshift({ subject, relation, object, negative, day: graph.day });
      break;
    }
  }
}
// Remove a specific past occurrence, then replay all the other observations.
// A vague reference to more than one move cannot silently choose a history.
function omission(view: Model, text: string): Step | undefined {
  const match =
    /^(.+?) (?:had never|never|hadn't|had not|didn't|did not) (moved?|put|placed?|hid|taken?|took|picked? up|gave|given?|handed|passed|dropped|left|went|gone|walked?)(?: (.+?))?(?: (?:to|into|in|on|at|under|from) (.+))?$/.exec(
      text,
    );
  if (!match) return;
  const actor = bare(match[1]!),
    verb = match[2]!,
    item = match[3] && bare(match[3]),
    dest = match[4] && bare(match[4]);
  const candidates = view.scene.events.filter(
    ([action, thing, target, who, , belief]) =>
      !belief &&
      who === actor &&
      (item ? thing === item : thing === actor) &&
      (!dest || target === dest) &&
      (/^(?:tak|took|pick|gav|giv|hand|pass)/.test(verb)
        ? action === 'held'
        : verb === 'left'
          ? action === 'depart'
          : !['held', 'goal', 'title', 'depart'].includes(action)),
  );
  if (candidates.length === 1) return ['omit', candidates[0]!];
  return;
}
export function change(view: Model, raw: string, focus?: Focus): Step | undefined {
  if (!safe(raw)) return;
  if (/\b(?:never|hadn't|didn't|had not|did not)\b/.test(raw)) return omission(view, raw);
  const text = raw
    .replace(/^(?:then|now|next|finally|also|first)[, ]+/, '')
    .replace(/\bhad been\b/g, 'was')
    .replace(/\bhad (failed|broken|stopped|died|gone|moved|given|put|taken)\b/g, '$1')
    .replace(/\bwere\b/g, 'is')
    .replace(/ (?:too|as well)$/, '')
    .replace(/ worked$/, ' works')
    .replace(/ could /, ' can ')
    .replace(/ couldn't /, ' cannot ')
    .replace(/^(?:we |i )?(?:restored|repaired) /, 'restore ')
    .replace(/^(?:we |i )?(?:lost|disabled) /, 'disable ');
  const { graph, scene } = view,
    topic = focus?.[1];
  if (ambiguousForm(graph, text)) return;
  const parsed = parse(naturalForm(graph, text) ?? text, graph.day, topic);
  if (parsed?.kind === 'edit') {
    if (parsed.rows.every(([, kind]) => report(kind)))
      return ['set', parsed.rows.map(([name, kind]): Pin => [name, kind === 'up'])];
    if (parsed.rows.every(([, kind]) => rule(kind))) {
      if (parsed.remove && !parsed.rows.every((row) => graph.rows.some((old) => rowKey(row) === rowKey(old)))) return;
      return [parsed.remove ? 'remove' : 'rule', parsed.rows];
    }
    return;
  }
  const scenario = parse('what if ' + text, graph.day, topic);
  if (scenario?.kind === 'ask' && scenario.pins && !/\b(?:had|have|took|has)\b/.test(text))
    return ['set', scenario.pins];
  const test = { ...scene, events: scene.events.slice() };
  const out = worldTurn(test, graph.pilot, graph.day, text);
  if (out?.kind === 'world-question') return;
  if (out && test.events.length === scene.events.length + 1) return ['move', test.events.at(-1)!];
  if (out || /\b(?:need|requires?|triggers?|causes?|blocks?|prevents?|instead|unless)\b/.test(text)) return;
  const claims = extract12(text, topic ?? '', unique(view.facts.map((fact) => fact.subject)));
  if (claims.length === 1) {
    const { subject, relation, object, negative } = claims[0]!;
    return ['assume', subject, relation, object, !!negative];
  }
  return;
}
export function stepFocus(view: Model, step: Step): Focus {
  switch (step[0]) {
    case 'assume':
      return ['property', step[1], step[2]];
    case 'move':
    case 'omit':
      return ['where', step[1][1], ''];
    case 'rule':
    case 'remove':
    case 'set': {
      const roots = step[1].map((row) => row[0]);
      return ['status', connected(view.graph, roots).at(-1)!, ''];
    }
  }
}
// Search only real inputs, never the target or an intermediate conclusion.
// Re-evaluate the complete graph under the remaining assumptions on every trial.
export function proposal(view: Model, name: string, want: boolean) {
  const { graph, pins } = view;
  const current = assess(graph, pins);
  const options: Pin[] = [];
  for (const input of connected(graph, [name], true).slice(1)) {
    if (!label(input) || graph.rows.some(([node, kind]) => node === input && rule(kind))) continue;
    if (current.get(input) !== 'yes') options.push([input, true]);
    if (current.get(input) !== 'no') options.push([input, false]);
  }
  options.sort((a, b) => Number(pins.some(([key]) => key === a[0])) - Number(pins.some(([key]) => key === b[0])));
  const works = (trial: Pin[]) => assess(graph, overlay(pins, trial)).get(name) === (want ? 'yes' : 'no');
  for (const option of options) if (works([option])) return [option];
  let trials = 0;
  for (const [index, first] of options.entries())
    for (const second of options.slice(index + 1)) {
      if (first[0] !== second[0] && works([first, second])) return [first, second];
      if (++trials >= 64) return;
    }
  return;
}
