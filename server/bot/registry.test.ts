import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const REGISTRY = new URL('registry.ts', import.meta.url).href;
/** The files a file loads as it runs: its imports and re-exports, but for those of types alone. */
const loads = (file: string): string[] =>
  [...readFileSync(new URL(file), 'utf8').matchAll(/^(?:import|export) (?!type )(?:[^;'"]* from )?'(\.[^']+)';/gm)].map(
    (match) => new URL(match[1] ?? '', file).href,
  );

/** The way from `file` to the registry by what it loads, or null. */
function wayToRegistry(file: string): string[] | null {
  const reached = new Map<string, string[]>([[file, [file]]]);
  for (const [found, way] of reached) {
    if (found === REGISTRY) return way.map((step) => step.slice(step.lastIndexOf('/') + 1));
    for (const next of loads(found)) if (!reached.has(next)) reached.set(next, [...way, next]);
  }
  return null;
}

test('registry: no module loads the registry that names it, so any of them may be the first thing imported', () => {
  const modules = new URL('modules/', import.meta.url);
  const names = readdirSync(modules).filter((name) => /^\w+\.ts$/.test(name) && !name.includes('ForTests'));
  assert.ok(names.length > 20 && loads(REGISTRY).length > 20, 'the files and their imports are read');
  for (const name of names) assert.equal(wayToRegistry(new URL(name, modules).href), null, name);
});
