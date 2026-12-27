// Every shader the client compiles, by the constant that is its code, for the crawl's Chrome to compile too. What
// `cargo xtask shaders` finds valid, Chrome's own compiler can still refuse: a derivative taken after a return that
// only some pixels take, for one. The game then stops, or draws without it.
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MADE = /createShaderModule\(\{ code: (\w+) \}\)/g;

export async function shaders(root: string): Promise<Record<string, string>> {
  const files = globSync('client/src/**/*.ts', { cwd: root }).filter((file) => !file.endsWith('.test.ts'));
  const texts = files.map((file) => [file, readFileSync(join(root, file), 'utf8')] as const);
  const names = new Set(texts.flatMap(([, text]) => Array.from(text.matchAll(MADE), ([, name]) => name!)));
  const found: Record<string, string> = {};
  for (const name of names) {
    const [file] = texts.find(([, text]) => new RegExp(`export const ${name}\\b`).test(text)) ?? [];
    if (!file) throw new Error(`${name}: no file of the client exports this shader`);
    const exported = (await import(pathToFileURL(join(root, file)).href)) as Record<string, unknown>;
    found[name] = String(exported[name]);
  }
  return found;
}
