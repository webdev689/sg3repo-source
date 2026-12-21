import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ART, type ArtName } from '../platform/art.ts';

const sources = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(folder, entry.name))
      : entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')
        ? [join(folder, entry.name)]
        : [],
  );

test('each art name the game decodes as a picture names a picture in the art table', () => {
  const named = sources(join(import.meta.dirname, '..')).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/artPicture\('([^']+)'\)/g)].map((m) => m[1] as ArtName),
  );
  assert.ok(named.length > 5);
  for (const name of named) assert.match(ART[name]?.[0] ?? 'missing', /\.(png|webp|jpe?g|avif)$/, name);
});
