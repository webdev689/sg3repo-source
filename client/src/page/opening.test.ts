import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FADE, STYLE } from './openingLook.ts';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('Begin plays the film from its first frame on every machine, one that asks for less motion too', () => {
  const player = source('./opening.ts');
  assert.match(player, /part\('enter'\)\.onclick = \(\) => void this\.launch\(0\);/);
  for (const text of [player, source('./main.ts')]) assert.doesNotMatch(text, /reduced-motion|reduced\b/);
});

test('the title fades out over the time the player waits for it, whatever is asked of motion', () => {
  assert.ok(STYLE.includes(`#screen.exit{opacity:0;transition:opacity ${FADE}s`));
  assert.doesNotMatch(STYLE, /reduced-motion:reduce\)\{[^}]*#screen/);
});
