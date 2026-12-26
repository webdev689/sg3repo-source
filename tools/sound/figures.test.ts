import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { codeFiles, drawnIn, fingerprint } from './fingerprint.ts';
import { NOTED, type Heard, type Noted } from './heard.ts';
import { TAKES } from './moments.ts';

// What the player hears, as measure.ts measured it through the game's own sound code. A change to that code or to the
// art it plays fails here until it is measured again, so no change to the sound ships unheard.
interface Figures {
  fingerprint: string;
  art: string[];
  moments: Record<string, { peak: number; rms: number; curve: number[] }>;
  effects: { peak: number; each: Record<string, { peak: number; loudest: number } & Heard> };
}
const figures = JSON.parse(readFileSync(new URL('figures.json', import.meta.url), 'utf8')) as Figures;

test('the sound figures were measured on the sound as it stands', () => {
  assert.equal(
    figures.fingerprint,
    fingerprint(figures.art),
    'measure again: STARGRIM_REFERENCE=<staged builds> node tools/sound/measure.ts <mp3 folder>',
  );
});

test('a file counts as the sound’s code where another imports it or passes it on, and not for its types alone', () => {
  const text = `import { play } from './play.ts';
import type { Sound } from './sound.ts';
export { bank } from './bank.ts';
export type { Bank } from './types.ts';
export * from './all.ts';
export const later = () => import('./later.ts');
import { readFileSync } from 'node:fs';`;
  assert.deepEqual(drawnIn(text), ['./play.ts', './bank.ts', './all.ts', './later.ts']);
  assert.ok(codeFiles().includes('client/src/page/score.ts'), 'and the bench draws in the score');
});

test('nothing measured reaches full scale, and each effect sounds', () => {
  for (const [name, moment] of Object.entries(figures.moments)) assert.ok(moment.peak < 0, `${name}: ${moment.peak}`);
  for (const [name, effect] of Object.entries(figures.effects.each)) {
    assert.ok(effect.peak < 0, `${name}: ${effect.peak}`);
    assert.ok(effect.peak > -60, `${name} is silent`);
  }
});

/** The most seconds a sound takes to hit, where the sheet gives it no longer: later, it is off its moment. */
const AT_ONCE = 0.15;
/** How far from the loudness the sheet gives it a sound may be heard, dB. */
const NEAR = 1.5;
/** What is wrong with a sound as measured, by the sheet's line for it. */
function wrong(sound: Noted, found: Heard): string[] {
  const { hits = AT_ONCE, lasts = Infinity, heard = found.heard } = sound;
  return [
    ...(found.hits > hits ? [`it hits after ${found.hits} s, not ${hits}`] : []),
    ...(found.lasts > lasts ? [`it lasts ${found.lasts} s, not ${lasts}`] : []),
    ...(Math.abs(found.heard - heard) > NEAR ? [`it is heard at ${found.heard} LUFS, not ${heard}`] : []),
  ];
}

test('a sound that is late, too long or not as loud to the ear as it was set is caught', () => {
  const sound: Noted = { use: 'A step', level: 0, heard: -42, lasts: 0.3 };
  assert.deepEqual(wrong(sound, { hits: 0.03, lasts: 0.2, heard: -41 }), []);
  assert.equal(wrong(sound, { hits: 0.4, lasts: 0.47, heard: -34 }).length, 3);
  assert.deepEqual(wrong({ ...sound, hits: 0.5 }, { hits: 0.4, lasts: 0.2, heard: -42 }), []);
});

test('each take of a sound hits in time, is over in time and is as loud to the ear as the sound sheet gives it', () => {
  for (const [key, name] of TAKES) {
    const [sound, found] = [NOTED[name]!, figures.effects.each[key]!];
    assert.ok(sound.heard !== undefined, `${name}: the sheet gives no loudness for it`);
    const said = wrong(sound, found);
    if (sound.waits) assert.ok(said.length, `${name} fits now: take its waits off the sheet`);
    else assert.deepEqual(said, [], key);
  }
});
