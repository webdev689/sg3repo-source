import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fingerprint } from './fingerprint.ts';

// What the player hears, as measure.ts measured it through the game's own sound code. A change to that code or to the
// art it plays fails here until it is measured again, so no change to the sound ships unheard.
interface Figures {
  fingerprint: string;
  art: string[];
  moments: Record<string, { peak: number; rms: number; curve: number[] }>;
  effects: { peak: number; each: Record<string, { peak: number; loudest: number }> };
}
const figures = JSON.parse(readFileSync(new URL('figures.json', import.meta.url), 'utf8')) as Figures;

test('the sound figures were measured on the sound as it stands', () => {
  assert.equal(
    figures.fingerprint,
    fingerprint(figures.art),
    'measure again: STARGRIM_REFERENCE=<staged builds> node tools/sound/measure.ts <mp3 folder>',
  );
});

test('nothing measured reaches full scale, and each effect sounds', () => {
  for (const [name, moment] of Object.entries(figures.moments)) assert.ok(moment.peak < 0, `${name}: ${moment.peak}`);
  for (const [name, effect] of Object.entries(figures.effects.each)) {
    assert.ok(effect.peak < 0, `${name}: ${effect.peak}`);
    assert.ok(effect.peak > -60, `${name} is silent`);
  }
});
