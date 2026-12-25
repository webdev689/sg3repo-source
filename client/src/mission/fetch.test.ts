import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ART, type ArtName } from '../platform/art.ts';
import { inflated } from './fetch.ts';

const sources = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(folder, entry.name))
      : entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')
        ? [join(folder, entry.name)]
        : [],
  );

test('a file packed with gzip comes back whole', async (t) => {
  const bytes = Uint8Array.from({ length: 4000 }, (_, i) => (i * 37) & 255);
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(gzipSync(bytes))));
  assert.deepEqual(new Uint8Array(await inflated('mission/keel/deck', 'gzip')), bytes);
});

test('each file of the art is fetched one way, but for the soldier taken in parts', () => {
  const own = sources(join(import.meta.dirname, '..')).filter((file) =>
    /fetch\(\s*artAt\(/.test(readFileSync(file, 'utf8')),
  );
  assert.deepEqual(own.map((file) => basename(file)).sort(), ['actorBank.ts', 'fetchArt.ts']);
});

test('each art name the game decodes as a picture names a picture in the art table', () => {
  const named = sources(join(import.meta.dirname, '..')).flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/artPicture\('([^']+)'\)/g)].map((m) => m[1] as ArtName),
  );
  assert.ok(named.length > 5);
  for (const name of named) assert.match(ART[name]?.[0] ?? 'missing', /\.(png|webp|jpe?g|avif)$/, name);
});
