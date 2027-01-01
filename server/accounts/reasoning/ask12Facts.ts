// Select and describe dated evidence without mutating its source.
import { article, singular } from '../commandConceptGrammar.ts';
import { overlap } from './ask12Words.ts';
import { cap, hit, unique } from './schema.ts';
import type { Fact } from './memory12.ts';

export interface Answer12 {
  text: string;
  fact?: Fact;
  subject?: string;
  uncertain?: boolean;
  verdict?: 'yes' | 'no';
}
const wordOnly = (name: string) => name.replace(/^(?:the|our|your|an?|some|their|its|my) /, '');
const bare = (name: string) => singular(wordOnly(name));
const title = (name: string) => name.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
export const label = (row: Fact) => row.relation.split(/ (?:when|at) /)[0]!;
const qualifier = (row: Fact) => row.relation.slice(label(row).length).trim();
export const current = (row: Fact) => !row.retired && !row.negative;
const roles = new Set([
  'inventor',
  'seller',
  'author',
  'host',
  'owner',
  'maker',
  'operator',
  'name',
  'designer',
  'keeper',
  'builder',
  'captain',
  'manager',
]);
export const vague = (text: string): Answer12 => ({ text, uncertain: true });
export const ambiguous = () => vague('That could refer to more than one thing. Which one do you mean?');
const owner = (name: string) => cap(name);
export const simple = (fact: Fact, text: string, subject = fact.subject): Answer12 => ({ text, fact, subject });
export const same = (left: string, right: string) => bare(left) === bare(right);
export const equivalent = (raw: string, known: string[]) => {
  const text = wordOnly(raw);
  if (known.includes(text)) return text;
  const variants = known.filter((name) => same(name, text));
  return variants.length === 1 ? variants[0] : undefined;
};

// These file a note and do not say what its subject does.
const unverbed = /^(?:via|count|selected|carried|visited|label|message|glossary)$/;
function phrase(row: Fact, name = row.subject) {
  const subject = owner(name);
  const value = row.object;
  const role = label(row);
  const condition = qualifier(row);
  const extra = condition ? ' ' + condition : '';
  const slot = roles.has(role) ? title(value) : value;
  if (row.negative) {
    if (role === 'can') return subject + ' cannot ' + value + '.';
    if (role === 'kind') return subject + ' isn’t ' + article(value) + '.';
    return 'You ruled out ' + slot + ' for ' + name + ' (' + role + ').';
  }
  switch (role) {
    case 'kind':
    case 'type':
      return subject + ' is ' + article(value) + '.';
    case 'can':
    case 'purpose':
    case 'function':
      return subject + ' can ' + value + extra + '.';
    case 'material':
      return subject + ' is made of ' + value + '.';
    case 'has':
    case 'contain':
      return subject + ' has ' + value + '.';
    case 'name':
      return 'You called ' + name + ' ' + slot + '.';
    case 'means':
      return (
        subject +
        ' means ' +
        value +
        (condition === 'at local dialect'
          ? ' around here.'
          : condition.startsWith('at ')
            ? '. You tied that to “' + condition.slice(3) + '”.'
            : extra + '.')
      );
    case 'cause':
      return subject + ' causes ' + value + '.';
    case 'condition':
      return 'The condition you gave for ' + name + ' was ' + value + '.';
    case 'reason':
      return 'The reason you gave for ' + name + ' was ' + value + '.';
    case 'owner':
      return slot + ' owns ' + name + '.';
    case 'maker':
      return slot + ' made ' + name + '.';
    case 'inventor':
      return slot + ' invented ' + name + '.';
    case 'author':
      return slot + ' wrote ' + name + '.';
    case 'seller':
      return slot + ' sold ' + name + '.';
    case 'operator':
    case 'host':
      return slot + ' runs ' + name + '.';
    case 'from':
      return subject + ' leaves from ' + title(value) + '.';
    case 'origin':
      return subject + ' is from ' + title(value) + '.';
    case 'destination':
      return subject + ' goes to ' + title(value) + '.';
    case 'time':
    case 'schedule':
      return 'You gave ' + value + ' as the time for ' + name + '.';
    case 'cargo':
    case 'carry':
      return subject + ' carries ' + value + '.';
    case 'ingredient':
    case 'spice':
      return 'You use ' + value + ' in ' + name + '.';
    case 'cost':
    case 'price':
      return subject + ' costs ' + value + '.';
    case 'score':
      return subject + ' is worth ' + value + extra + '.';
    case 'weight':
      return subject + ' weighs ' + value + '.';
    case 'duration':
      return subject + ' takes ' + value + '.';
    case 'eat':
    case 'food':
      return subject + ' eats ' + value + '.';
    case 'need':
    case 'require':
      return subject + ' needs ' + value + '.';
    case 'hide':
    case 'sleep':
      return subject + ' ' + role + 's ' + place(value) + extra + '.';
    case 'location':
    case 'where':
      return subject + ' is ' + place(value) + extra + '.';
    case 'in':
    case 'at':
      return subject + ' is ' + role + ' ' + value + extra + '.';
    case 'is':
    case 'color':
    case 'size':
    case 'shape':
      return subject + ' is ' + value + extra + '.';
    case 'profession':
      return subject + ' works as ' + article(value) + '.';
    default:
      if (/^[a-z]+$/.test(role) && !unverbed.test(role))
        return (
          subject +
          ' ' +
          (role.endsWith('y') && !/[aeiou]y$/.test(role)
            ? role.slice(0, -1) + 'ies'
            : role + (/(ch|sh|s|x|z|o)$/.test(role) ? 'es' : 's')) +
          ' ' +
          value +
          extra +
          '.'
        );
      return 'For ' + name + ', you gave “' + value + '”.';
  }
}
function place(value: string) {
  return /^(?:inside|under|outside|beside|near|by|in|on|at|above|below|over|behind|between|upstairs|downstairs|underground|north|south|east|west)\b/.test(
    value,
  )
    ? value
    : 'in ' + value;
}
export function compact(row: Fact, subject = row.subject) {
  const answer = phrase(row, subject);
  return answer.length <= 180 ? answer : cap(row.object) + '.';
}
export function qualifierMatch(row: Fact, probe: Set<string>) {
  const condition = qualifier(row);
  return !condition ? 0 : overlap(probe, condition);
}

// At each depth, a more specific statement defeats an inherited one. Never
// inherit a name, a holder, an address, or the actions of an individual.
const transferable = new Set([
  'can',
  'eat',
  'food',
  'purpose',
  'material',
  'require',
  'need',
  'function',
  'has',
  'color',
  'shape',
  'size',
  'cargo',
  'carry',
  'ingredient',
  'spice',
  'sleep',
  'hide',
  'score',
]);
export function inheritance(name: string, available: Fact[], subjects: string[]) {
  const grouped = new Map<string, Fact[]>();
  for (const row of available) {
    const list = grouped.get(row.subject) ?? [];
    list.push(row);
    grouped.set(row.subject, list);
  }
  const found = grouped.get(name)?.slice() ?? [];
  const visited = new Set([name]);
  let layer = [name];
  for (let depth = 0; depth < 5 && layer.length; depth++) {
    const next: string[] = [];
    for (const subject of layer) {
      for (const row of grouped.get(subject) ?? []) {
        if (!current(row) || !['kind', 'type'].includes(row.relation)) continue;
        const parent = equivalent(row.object, subjects);
        if (!parent || visited.has(parent)) continue;
        next.push(parent);
        visited.add(parent);
      }
    }
    const closer = found.slice();
    for (const parent of next) {
      for (const fact of grouped.get(parent) ?? []) {
        const key = label(fact);
        const named = grouped
          .get(parent)
          ?.some((row) => current(row) && row.relation === 'name' && row.object === name);
        if (!transferable.has(key) && !(named && ['time', 'location', 'from', 'destination', 'operator'].includes(key)))
          continue;
        const defeated = closer.some(
          (row) =>
            row.relation === fact.relation && (key === 'can' || key === 'has' ? same(row.object, fact.object) : true),
        );
        if (!defeated) found.push(fact);
      }
    }
    layer = next;
  }
  return found;
}
export function describe(name: string, values: Fact[]) {
  const rows = values.filter(current);
  const anchor = rows.find((row) => ['kind', 'type', 'is', 'means', 'name'].includes(row.relation));
  if (!anchor) return;
  const attrs = ['size', 'color', 'material', 'shape']
    .map((key) => rows.find((row) => row.relation === key)?.object)
    .filter((value): value is string => !!value && !hit(anchor.object, value));
  const goal = rows.find((row) => ['can', 'purpose', 'function'].includes(row.relation));
  const noun = [...unique(attrs), anchor.object].join(' ');
  const start = ['kind', 'type'].includes(anchor.relation)
    ? owner(name) + ' is ' + article(noun) + '.'
    : compact(anchor, name);
  const extra = goal ? ' It can ' + goal.object + '.' : '';
  const full = start + extra;
  return simple(anchor, full.length <= 180 ? full : start.length <= 180 ? start : compact(anchor, name), name);
}
export function oneValue(rows: Fact[], name: string, probe: Set<string>, old: boolean) {
  const qualifierScores = rows.map((row) => qualifierMatch(row, probe));
  const max = Math.max(0, ...qualifierScores);
  let matches = rows.filter((_item, index) => qualifierScores[index] === max);
  if (!max && matches.some((row) => !qualifier(row))) matches = matches.filter((row) => !qualifier(row));
  const best = matches[0];
  if (!best) return;
  const rival = matches.find(
    (row) =>
      row !== best &&
      row.relation === best.relation &&
      ((row.negative !== best.negative && same(row.object, best.object)) ||
        (!row.negative && !best.negative && !same(row.object, best.object))),
  );
  if (!old && rival) {
    if (
      ['can', 'has', 'eat', 'ingredient', 'cause', 'need'].includes(best.relation) &&
      !best.negative &&
      !rival.negative
    ) {
      const both = compact(best, name) + ' ' + compact(rival, name);
      if (both.length <= 180) return simple(best, both, name);
    }
    return vague('Those notes disagree. Which detail should I keep?');
  }
  if (!max && qualifier(best) && matches.some((row) => qualifier(row) !== qualifier(best))) {
    const descriptions = matches
      .slice(0, 2)
      .map((row) => compact(row, name))
      .join(' ');
    return descriptions.length <= 180 ? simple(best, descriptions, name) : ambiguous();
  }
  const text = compact(best, name);
  if (old) return simple(best, 'At the time, my notes said “' + text + '”', name);
  return simple(best, text, name);
}
export function pathToPlace(name: string, source: Fact[], facts: Fact[], subjects: string[]) {
  const related = source.find(
    (row) => current(row) && ['eat', 'food', 'cargo', 'carry', 'owner'].includes(row.relation),
  );
  if (!related) return;
  const thing = equivalent(related.object, subjects);
  if (!thing) return;
  const location = facts.find(
    (row) => current(row) && row.subject === thing && ['location', 'in', 'at', 'where'].includes(row.relation),
  );
  if (location) return simple(location, compact(related, name) + ' ' + compact(location), name);
  return;
}
