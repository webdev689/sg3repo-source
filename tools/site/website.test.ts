import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name: string) => readFileSync(new URL(`../../site/${name}`, import.meta.url), 'utf8');

test('the press kit shows no file of its largest as the thumbnail', () => {
  // each row is a file's name, its path, its length and the picture shown for it
  const { groups } = JSON.parse(read('files.json')) as { groups: Record<string, [string, string, number, string][]> };
  const rows = Object.values(groups).flat();
  const bytes = new Map(rows.map(([, path, size]) => [path, size]));
  for (const [name, , , shown] of rows) assert.ok((bytes.get(shown) ?? 0) < 1_600_000, name);
});
