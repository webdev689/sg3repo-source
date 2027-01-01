// This notebook belongs to the speaker and one pilot. Every durable claim comes
// from that speaker. A scenario is a question, never another source of claims.
import { POPULATION } from '../../shared/commanders.ts';
import { allowedSubject } from './commandConceptGrammar.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';

export type Relation = 'need' | 'cause' | 'block' | 'up' | 'down' | 'link';
export type Row = [effect: string, relation: Relation, inputs: string[], reported: number];
export type Pin = [name: string, on: boolean];
export type Answer = 'yes' | 'no' | 'conflict' | 'unknown';
export interface Mechanism {
  pilot: number;
  day: number;
  rows: Row[];
  focus?: string;
  pins?: Pin[];
}
export const mechanism = (): Mechanism => ({ pilot: -1, day: 0, rows: [] });
export const isPilot = (id: number) => Number.isInteger(id) && id >= 0 && id < POPULATION;
export const isDay = (day: number) => Number.isInteger(day) && day >= 0 && day <= 10000000;
export function label(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 24 &&
    (value === 'a' || allowedSubject(value)) &&
    /^[a-z][a-z0-9-]*(?: [a-z][a-z0-9-]*){0,3}$/.test(value) &&
    !value.includes('--') &&
    !/\b(?:then|now|either|both|uses?|need|needs|requires?|relies|powering|cause|causes|enables?|prevents?|triggers?|depends?|after|before|would|will|when|does|did|do|had|unless|online|offline|try|without|were|was|with|also|only|instead|attack|push|regroup|fire on|always|usually|must|takes?|stop|activate|disable|lost|probably|claim|according|very|everything|none|may|no|all|every|if|so|where|perhaps|could|actually|maybe|turns?|saw|happens?|please|made|observed|heard|yes|thanks|email|social|pass|name)\b/.test(
      value,
    ) &&
    !refusalForLine(foldedLine(value))
  );
}
export const report = (kind: Relation) => kind === 'up' || kind === 'down';
export const rule = (kind: Relation) => kind === 'need' || kind === 'cause' || kind === 'block';
const relation = (value: unknown): value is Relation =>
  typeof value === 'string' && ['need', 'cause', 'block', 'up', 'down', 'link'].includes(value);
function validRow(row: unknown, day: number) {
  if (!Array.isArray(row) || row.length !== 4) return false;
  const [effect, kind, inputs, time] = row as unknown[];
  return (
    label(effect) &&
    relation(kind) &&
    typeof time === 'number' &&
    isDay(time) &&
    time <= day &&
    Array.isArray(inputs) &&
    inputs.length <= 3 &&
    Array.from(inputs).every(label) &&
    !inputs.includes(effect) &&
    new Set(inputs).size === inputs.length &&
    (report(kind) ? inputs.length === 0 : kind === 'link' ? inputs.length === 1 : inputs.length > 0)
  );
}
export const rowKey = ([effect, kind, inputs]: Row) => effect + '|' + kind + '|' + inputs.slice().sort().join('|');
export function validMechanism(value: unknown): value is Mechanism {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { pilot, day, rows, focus, pins } = value as Mechanism;
  if (
    !Object.keys(value).every((key) => ['pilot', 'day', 'rows', 'focus', 'pins'].includes(key)) ||
    !isDay(day) ||
    !Array.isArray(rows) ||
    rows.length > 24 ||
    !Array.from(rows).every((row) => validRow(row, day)) ||
    new Set(rows.map(rowKey)).size !== rows.length
  )
    return false;
  if (pilot === -1) return rows.length === 0 && day === 0 && focus === undefined && pins === undefined;
  return (
    isPilot(pilot) &&
    (focus === undefined || label(focus)) &&
    (pins === undefined ||
      (Array.isArray(pins) &&
        pins.length > 0 &&
        pins.length <= 3 &&
        Array.from(pins).every(
          (pin) => Array.isArray(pin) && pin.length === 2 && label(pin[0]) && typeof pin[1] === 'boolean',
        ) &&
        new Set(pins.map((pin) => pin[0])).size === pins.length))
  );
}

// Walk only directional rules. An observed association alone never propagates.
export function connected(book: Mechanism, roots: string[], backward = false) {
  const seen = new Set(roots);
  const queue = roots.slice();
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i]!;
    for (const [effect, kind, inputs] of book.rows) {
      if (!rule(kind)) continue;
      const next = backward ? (effect === node ? inputs : []) : inputs.includes(node) ? [effect] : [];
      for (const name of next)
        if (!seen.has(name)) {
          queue.push(name);
          seen.add(name);
        }
    }
  }
  return queue;
}

type Reading = Map<string, Answer>;
const every = (values: Answer[]): Answer =>
  values.includes('no') ? 'no' : values.every((value) => value === 'yes') ? 'yes' : 'unknown';
const some = (values: Answer[]): Answer =>
  values.includes('yes') ? 'yes' : values.every((value) => value === 'no') ? 'no' : 'unknown';
function derive(rows: Row[], known: Reading, changed: boolean): Answer {
  const needed: Answer[] = [],
    causes: Answer[] = [],
    blocks: Answer[] = [];
  let positive = false,
    negative = false;
  for (const [, kind, inputs] of rows) {
    const values = inputs.map((name) => known.get(name) ?? 'unknown');
    if (kind === 'need') needed.push(some(values));
    if (kind === 'cause') causes.push(every(values));
    if (kind === 'block') blocks.push(every(values));
    if (!changed && kind === 'up') positive = true;
    if (!changed && kind === 'down') negative = true;
  }
  if (positive && negative) return 'conflict';
  const ready = every(needed),
    blocked = some(blocks),
    trigger = some(causes);
  // The identical asserted cause and inhibitor conflict. A different active
  // blocker is an exception to the trigger, not evidence against the rule.
  if (
    rows.some(
      ([, kind, inputs]) =>
        kind === 'cause' &&
        rows.some(
          ([, other, terms]) =>
            other === 'block' && terms.length === inputs.length && terms.every((name) => inputs.includes(name)),
        ),
    )
  )
    return 'conflict';
  if (blocked === 'yes' || ready === 'no') return positive ? 'conflict' : 'no';
  if (trigger === 'yes' && ready === 'yes' && blocked === 'no') return negative ? 'conflict' : 'yes';
  if (negative && trigger === 'no') return 'no';
  if (ready === 'unknown' || blocked === 'unknown') return 'unknown';
  if (positive) return 'yes';
  // Ready means that the listed requirements are met. We never infer safety
  // merely because a sufficient trigger is absent, nor a cause from its effect.
  return needed.length > 0 && causes.length === 0 ? 'yes' : 'unknown';
}

// Reasserting an existing state is not a repair. If the player already says
// the generator is up and the motor is broken, simply keeping power on cannot
// erase the report about the motor. A held intermediate cuts the upstream path.
function affected(book: Mechanism, pins: Pin[]) {
  if (!pins.length) return new Set<string>();
  const current = assess(book);
  const roots = pins.filter(([name, up]) => current.get(name) !== (up ? 'yes' : 'no')).map(([name]) => name);
  const edges = book.rows.filter(([effect]) => !pins.some(([name]) => name === effect));
  return new Set(connected({ ...book, rows: edges }, roots));
}

// A forced state cuts the incoming rules at that node. Leave the other root
// reports fixed. Recompute descendants rather than pinning their old outcomes.
// Iteration from unknown prevents cycles from manufacturing their own support.
export function assess(book: Mechanism, interventions: Pin[] = []): Reading {
  const changed = affected(book, interventions);
  const nodes = new Map<string, Row[]>();
  const results: Reading = new Map();
  for (const row of book.rows) {
    const [effect, , inputs] = row;
    if (!nodes.has(effect)) nodes.set(effect, []);
    nodes.get(effect)!.push(row);
    for (const name of [effect, ...inputs]) results.set(name, 'unknown');
  }
  for (const [name, enabled] of interventions) {
    const value = enabled ? 'yes' : 'no',
      prior = results.get(name);
    results.set(name, prior && prior !== 'unknown' && prior !== value ? 'conflict' : value);
  }
  for (let pass = 0; pass < nodes.size; pass++) {
    let added = false;
    for (const [name, rows] of nodes) {
      if (results.get(name) !== 'unknown') continue;
      const value = derive(rows, results, changed.has(name));
      if (value === 'unknown') continue;
      results.set(name, value);
      added = true;
    }
    if (!added) break;
  }
  return results;
}

export function gap(book: Mechanism, node: string, pins: Pin[] = []) {
  const states = assess(book, pins);
  const names = connected(book, [node], true).filter(
    (name) => states.get(name) === 'unknown' || states.get(name) === 'conflict',
  );
  return (
    names.find((name) => states.get(name) === 'conflict') ??
    names.find((name) => !book.rows.some(([effect, kind]) => effect === name && rule(kind))) ??
    names.at(-1)
  );
}

// Search small interventions on ancestors of the outcome. Favor smaller sets
// of independent inputs. Never solve by forcing a broken intermediate link.
export function remedy(book: Mechanism, node: string, want: boolean) {
  const current = assess(book);
  const names = connected(book, [node], true).slice(1);
  const independent = (name: string) => !book.rows.some(([effect, kind]) => effect === name && rule(kind));
  const options: Pin[] = [];
  for (const name of names.filter(independent)) {
    const seen = current.get(name);
    if (seen !== 'yes') options.push([name, true]);
    if (seen !== 'no') options.push([name, false]);
  }
  const works = (pins: Pin[]) => assess(book, pins).get(node) === (want ? 'yes' : 'no');
  for (const option of options) if (works([option])) return [option];
  // Never run an unbounded search in a radio handler.
  let attempts = 0;
  for (const [index, first] of options.entries())
    for (const second of options.slice(index + 1)) {
      if (first[0] !== second[0] && works([first, second])) return [first, second];
      if (++attempts === 64) return;
    }
  return;
}

// A proof is rebuilt from the current notes. It contains only active inputs,
// so an unused fallback cannot get credit for keeping a route available.
export function proof(book: Mechanism, node: string, pins: Pin[] = []) {
  const states = assess(book, pins);
  const changed = affected(book, pins);
  const queue = [node],
    visited = new Set<string>();
  const evidence: Row[] = [],
    assumptions: Pin[] = [],
    unresolved: string[] = [];
  for (let index = 0; index < queue.length; index++) {
    const name = queue[index]!;
    if (visited.has(name)) continue;
    visited.add(name);
    const forced = pins.filter((pin) => pin[0] === name);
    if (forced.length) {
      assumptions.push(...forced);
      continue;
    }
    const result = states.get(name) ?? 'unknown';
    if (result === 'unknown' || result === 'conflict') unresolved.push(name);
    for (const row of book.rows) {
      const [effect, kind, inputs] = row;
      if (name !== effect || kind === 'link') continue;
      const add = (through: string[]) => {
        evidence.push([effect, kind, inputs.slice(), row[3]]);
        queue.push(...through);
      };
      if (report(kind)) {
        if (!changed.has(name)) add([]);
      } else if (result === 'unknown' || result === 'conflict') add(inputs);
      else if (kind === 'need') {
        const route = inputs.find((other) => states.get(other) === 'yes');
        if (result === 'yes' && route) add([route]);
        if (result === 'no' && inputs.every((other) => states.get(other) === 'no')) add(inputs);
      } else if ((kind === 'cause') === (result === 'yes') && inputs.every((other) => states.get(other) === 'yes'))
        add(inputs);
      else if (result === 'yes' && kind === 'block') {
        const absent = inputs.find((other) => states.get(other) === 'no');
        if (absent) add([absent]);
      }
    }
  }
  return { answer: states.get(node) ?? 'unknown', evidence, assumptions, unresolved };
}
