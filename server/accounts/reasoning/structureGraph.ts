import { type BaseBook, unique, list } from './schema.ts';
export function named(term: string) {
  if (
    /^(?:fuel|heat|light|power|air|oxygen|ice|rain|snow|water|steam|sunlight|gas|smoke|fire|electricity|food|pressure|flooding|noise|wind|gravity|money|time|energy|silence|darkness|trust|oil|wood|iron|sand|supply|coolant)$/.test(
      term,
    )
  )
    return term;
  return 'the ' + term;
}

// Each row is a typed hyperedge. Alternatives in one requirement are OR.
// Independent requirement rows are AND. A blocker is never a dependency.
type Edge = 'need' | 'cause' | 'block';
type Link = { relation: Edge; children: string[] };
export type Graph = Map<string, Link[]>;
type Cut = string[];
export type Reading = { root: string; cuts: Cut[]; complete: boolean };
export function graph(book: BaseBook) {
  const result: Graph = new Map();
  for (const [root, rel, items] of book.mechanisms?.rows ?? []) {
    if (rel === 'link' || rel === 'up' || rel === 'down') continue;
    if (!result.has(root)) result.set(root, []);
    result.get(root)!.push({ relation: rel, children: items.slice().sort() });
  }
  return result;
}
export const labels = (graphMap: Graph) =>
  unique([...graphMap.keys(), ...[...graphMap.values()].flatMap((links) => links.flatMap((row) => row.children))]);
const inside = (small: Cut, big: Cut) => small.every((value) => big.includes(value));
const results = (all: Cut[]) => {
  const sets: Cut[] = [];
  for (const cut of all.sort((a, b) => a.length - b.length || a.join(' ').localeCompare(b.join(' '))))
    if (!sets.some((part) => inside(part, cut))) sets.push(cut);
  return sets;
};
// Prime sets of component failures sufficient to cut the recorded supply.
// Derive from the graph each time. Never treat an unreported spare as a fact.
export function cutSets(graphMap: Graph, root: string): Reading {
  let budget = 768,
    complete = true;
  function visit(node: string, seen: string[]): Cut[] {
    if (seen.includes(node) || seen.length >= 9 || --budget < 0) {
      complete = false;
      return [];
    }
    const links = graphMap.get(node) ?? [];
    if (links.some((row) => row.relation !== 'need')) complete = false;
    const accumulated: Cut[] = [];
    for (const row of links) {
      if (row.relation !== 'need') continue;
      let alternatives: Cut[] = [[]];
      for (const source of row.children) {
        const options = [[source], ...visit(source, [...seen, node])];
        if (budget < 0 || alternatives.length * options.length > 128) {
          complete = false;
          return [];
        }
        budget -= alternatives.length * options.length;
        alternatives = results(
          alternatives.flatMap((left) => options.map((right) => unique([...left, ...right]).sort())),
        );
      }
      accumulated.push(...alternatives);
      if (accumulated.length > 128) {
        complete = false;
        return [];
      }
    }
    return results(accumulated);
  }
  const cuts = visit(root, []);
  return { root, cuts, complete };
}
export function family(edges: Link[]) {
  if (edges.length === 1 && edges[0]!.children.length === 1) return edges[0]!.relation;
  if (edges.every((x) => x.relation === 'need'))
    return edges.length === 1 ? 'alternatives' : edges.every((x) => x.children.length === 1) ? 'joint' : 'mixed';
  return 'composite';
}
export function clause(graphMap: Graph, root: string) {
  const text = (graphMap.get(root) ?? []).map(
    (row) =>
      ({ need: 'needs ', block: 'is blocked by ', cause: 'is triggered by ' })[row.relation] +
      list(row.children.map(named), row.relation === 'need' ? 'or' : 'and'),
  );
  return named(root) + ' ' + list(text);
}
// Canonicalize rooted structures independently of vocabulary, including the
// distinction between [A OR B] and [A AND B]. Explicitly check shared nodes,
// symmetric roles, repeated leaves and cycles before accepting a mapping.
type Match = { solutions: Map<string, string>[]; exhausted: boolean };
export function align(graphMap: Graph, a: string, b: string): Match {
  let budget = 1600;
  const solutions: Map<string, string>[] = [];
  type Job = [string, string];
  function solve(queue: Job[], forward: Map<string, string>, reverse: Map<string, string>) {
    if (--budget < 0 || solutions.length >= 32) {
      budget = -1;
      return;
    }
    if (!queue.length) {
      solutions.push(forward);
      return;
    }
    const [[left, right], ...remaining] = queue as [Job, ...Job[]];
    if (forward.has(left) || reverse.has(right)) {
      if (forward.get(left) === right && reverse.get(right) === left) solve(remaining, forward, reverse);
      return;
    }
    const one = graphMap.get(left) ?? [],
      two = graphMap.get(right) ?? [];
    if (one.length !== two.length) return;
    const forwardMap = new Map(forward).set(left, right),
      relationItem = new Map(reverse).set(right, left);
    function edges(offset: number, free: Link[], todo: Job[]) {
      if (--budget < 0) return;
      if (offset === one.length) {
        solve([...todo, ...remaining], forwardMap, relationItem);
        return;
      }
      const edge = one[offset]!;
      for (let i = 0; i < free.length && budget > 0; i++) {
        const other = free[i]!;
        if (other.relation !== edge.relation || other.children.length !== edge.children.length) continue;
        const pairs = (index: number, leftover: string[], pending: Job[]) => {
          if (--budget < 0) return;
          if (index === edge.children.length) {
            edges(
              offset + 1,
              free.filter((_unusedValue, j) => j !== i),
              pending,
            );
            return;
          }
          for (const value of leftover) {
            const term = edge.children[index]!;
            if ((graphMap.get(term)?.length ?? 0) !== (graphMap.get(value)?.length ?? 0)) continue;
            pairs(
              index + 1,
              leftover.filter((word) => word !== value),
              [...pending, [term, value]],
            );
          }
        };
        pairs(0, other.children, todo);
      }
    }
    edges(0, two, []);
  }
  solve([[a, b]], new Map(), new Map());
  return { solutions, exhausted: budget < 0 };
}
