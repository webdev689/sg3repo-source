import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reels } from '../../platform/introStage.ts';
import { MUSIC, SOUNDS } from '../../platform/soundSheet.ts';
import { MARK, STRIKE } from './axisClock.ts';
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
  for (const cue of ['depart', 'axis', 'elegy', 'terms']) assert.equal(MUSIC[cue]?.starts, 'film', cue);
  const pieces = ['mend', 'depart', 'chase', 'tank', 'axis', 'elegy', 'terms'].map((cue) => MUSIC[cue]?.piece);
  assert.equal(new Set(pieces).size, pieces.length);
});

const axis = filmSound('axis')!;
const blow = MARK.strikes + STRIKE / 340;

test('the flash draws the ring and the Axis down without dropping or restarting their loops', () => {
  for (const [id, voice, back] of [
    ['ring', 'ring.hold', MARK.takes - 0.6],
    ['deep', 'axis.deep', MARK.struck],
    ['throat', 'axis.throat', MARK.struck],
  ] as const) {
    const gain = (time: number) => {
      const sound = axis.held!(time).find((part) => part.id === id);
      assert.ok(sound && sound.voice === voice && sound.gain > 0, `${id} cut out at ${time}`);
      return sound.gain;
    };
    const before = gain(MARK.strikes - 0.4);
    for (let t = MARK.strikes; t < back; t += 1 / 60) gain(t);
    const dip = gain(MARK.strikes + 0.45) / before;
    assert.ok(dip > 0.07 && dip < 0.18, `${id} kept ${dip} of its level after the flash`);
    assert.ok(gain(blow) < 0.2 * before, `${id} came back before the blow`);
    assert.ok(gain(back) > 0.8, `${id} did not recover by ${back}`);
  }
});

test('the blow follows the light, then the wave overtakes the crew after the transmat', () => {
  assert.equal(blow, 31 + 290 / 340);
  assert.deepEqual([MARK.takes, MARK.struck], [34, 35.4]);
  const first = (name: string) => axis.moments.find(([, voice]) => voice === name)?.[0];
  assert.equal(first('axis.strike'), blow);
  assert.equal(first('transmat'), MARK.takes);
  assert.equal(first('axis.crystal'), MARK.struck - 0.15);
  assert.deepEqual(
    axis.moments.filter(([, voice]) => voice === 'axis.front'),
    [[MARK.struck, 'axis.front', 0, 1]],
  );
  assert.equal(first('axis.flesh'), MARK.struck + 0.1);

  const wave = (t: number) => axis.held!(t).find((part) => part.voice === 'axis.wave')?.gain ?? 0;
  assert.equal(wave(blow), 0);
  const crest = wave(MARK.struck);
  assert.ok(crest > 0.6 && crest < 0.74, `wave peaked at ${crest}`);
  assert.ok(0 < wave(blow + 1) && wave(blow + 1) < wave(MARK.takes) && wave(MARK.takes) < crest);
  assert.ok(crest > wave(MARK.struck + 1) && wave(MARK.struck + 1) > wave(MARK.struck + 3));
  assert.equal(wave(MARK.struck + 4), 0);
});
