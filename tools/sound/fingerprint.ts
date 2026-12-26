// What the sound figures (figures.json) were measured on: the bench's code and each file it imports in turn, their
// comments left out, and the art table's line for each file it loaded, hashed (FNV-1a) into one number. A change to
// any of them is a change to what the player may hear, so figures measured before it no longer pass for the sound.
import { readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { ART, type ArtName } from '../../client/src/platform/art.ts';

const ROOT = join(import.meta.dirname, '../..');
/** Held by its lines for the art loaded, as a change to an image is none to the sound. */
const ART_TABLE = 'client/src/platform/art.ts';

/** A file's code without its comment lines, so rewording a comment needs no measuring again. */
const codeOf = (text: string): string =>
  text
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\/\*\*|\*)/.test(line))
    .join('\n');

/** What a file's text says it imports or passes on for more than its types. */
export const drawnIn = (text: string): string[] =>
  [...text.matchAll(/(?:^(?:import|export) (?!type )[^;'=]*? from |import\()'(\.[^']+)'/gm)].map(([, path]) => path!);

/** The files the bench runs, from the repository's root: it, and what each draws in. */
export function codeFiles(): string[] {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file) || file === ART_TABLE) return;
    seen.add(file);
    for (const path of drawnIn(readFileSync(join(ROOT, file), 'utf8')))
      visit(relative(ROOT, join(ROOT, dirname(file), path)));
  };
  visit('tools/sound/bench.ts');
  return [...seen].sort();
}

/** The fingerprint of the sound as it stands, with `loaded` the art the figures were measured with. */
export function fingerprint(loaded: readonly string[]): string {
  const code = codeFiles().map((file) => [file, codeOf(readFileSync(join(ROOT, file), 'utf8'))]);
  const art = loaded.map((name) => [name, ART[name as ArtName] ?? null]);
  const text = JSON.stringify({ code, art });
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}
