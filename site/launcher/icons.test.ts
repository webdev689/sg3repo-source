import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('every icon the launcher names is one it can draw, and it holds no other', () => {
  const list = read('icons.js');
  const [, drawn = ''] = list.split('const icons = {'),
    held = [...drawn.slice(0, drawn.indexOf('\n};')).matchAll(/^ {2}(\w+):/gm)].map(([, name]) => name!);
  assert.ok(held.length > 20, `${held.length} icons read`);
  const pages = readdirSync(new URL('.', import.meta.url)).filter((file) => /\.(js|html)$/.test(file));
  const said = pages.map(read).join('\n');
  // Named in the page's own markup, in a call, or first in a list whose second is the button's words.
  const named = [
    ...said.matchAll(/data-icon="(\w+)"/g),
    ...[...said.matchAll(/icon\(([^)]*)\)/g)].flatMap(([, call]) => [...call!.matchAll(/[?:(]?\s*'(\w+)'(?!\s*\?)/g)]),
    ...said.matchAll(/: \['(\w+)', '/g),
  ].map(([, name]) => name!);
  assert.deepEqual([...new Set(named)].sort(), [...held].sort());
});
