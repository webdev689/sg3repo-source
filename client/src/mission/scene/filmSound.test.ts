import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reels } from '../../platform/introStage.ts';
import { MUSIC, SOUNDS } from '../../platform/soundSheet.ts';
import { filmSound, heardBetween } from './filmSound.ts';

const films = ['depart', 'axis', 'boarding', 'foundries', 'meeting'];

test('every film of the finale has sounds of its own, each one the sheet’s, inside its reel', () => {
  for (const step of films) {
    const film = filmSound(step)!;
    assert.ok(film.moments.length, step);
    for (const [at, voice, pan, gain] of film.moments) {
      assert.ok(SOUNDS[voice], `${step} plays ${voice}, which is no sound`);
      assert.ok(at > 0 && at < reels[step]!, `${voice} at ${at} of ${step}`);
      assert.ok(Math.abs(pan) <= 1 && gain > 0, voice);
    }
    for (let u = 0; u <= reels[step]!; u += 0.1)
      for (const { id, voice, gain, rate } of film.held?.(u) ?? [])
        assert.ok(SOUNDS[voice] && gain > 0 && gain <= 1.2 && rate > 0.3, `${step} ${id} at ${u}`);
  }
  assert.equal(filmSound('chase'), undefined);
});

test('a film told in ticks of any length plays each of its sounds once', () => {
  for (const step of films)
    for (const tick of [1 / 60, 1 / 15, 0.4]) {
      const film = { ...filmSound(step)!, steps: () => [] };
      let heard = 0;
      for (let u = 0; u < reels[step]! + 1; u += tick) heard += heardBetween(film, u, u + tick).length;
      assert.equal(heard, film.moments.length, `${step} by ${tick}`);
    }
});

test('each film’s music is a piece of its own, played whole from its first frame', () => {
  for (const cue of ['depart', 'axis', 'elegy']) assert.equal(MUSIC[cue]?.starts, 'film', cue);
  const pieces = ['mend', 'depart', 'chase', 'tank', 'axis', 'elegy', 'terms'].map((cue) => MUSIC[cue]?.piece);
  assert.equal(new Set(pieces).size, pieces.length);
});
