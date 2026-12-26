import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Note } from './compose.ts';
import { Composer } from './composer.ts';
import { Renderer } from './render.ts';
import { type Theme, themeOf } from './theme.ts';
import { filter, heard, RATE, type Stereo, strength } from './sound.ts';
import { STINGS, stingsOn } from './stings.ts';

const peak = (sound: Stereo) => sound[0].reduce((most, value) => Math.max(most, Math.abs(value)), 0);
const planet = { id: 'suture', ground: 'crystal', seed: 11 } as const;

test('a part is as loud as its layers are meant to be, whole and unbroken, and rings past its end', () => {
  const said = new Composer().answer({ turn: 4, planet, ask: 'part', index: 0, last: true });
  assert.ok('part' in said && said.turn === 4);
  const { seconds, layers } = said.part;
  assert.ok(seconds > 8 && seconds < 12);
  for (const [name, sound] of Object.entries(layers)) {
    assert.ok(sound, name);
    assert.ok(sound[0].every(Number.isFinite) && peak(sound) < 0.72, name);
    assert.ok(sound[0].length / RATE > seconds + 1, `${name} rings over the next`);
    const loud = heard(sound);
    assert.ok(loud > -35 && loud < -18, `${name}: ${loud}`);
  }
  assert.ok(heard(layers.fight!) > heard(layers.bed!) + 3, 'a fight stands over the quiet');
});

test('the lowest notes stand in the middle, as the soundtrack has them', () => {
  const said = new Composer().answer({ turn: 1, planet, ask: 'part', index: 1, last: false });
  assert.ok('part' in said);
  const [left, right] = said.part.layers.bed!,
    low = (mix: (one: number, other: number) => number) => {
      const wave = left.map((value, i) => mix(value, right[i]!));
      return strength([filter(filter(wave, 80), 80)]);
    };
  assert.ok(low((one, other) => one - other) < 0.35 * low((one, other) => one + other));
});

test('every moment of a mission is made, alike in loudness, and hits soon after it is asked for', () => {
  const said = new Composer().answer({ turn: 1, planet, ask: 'stings' });
  assert.ok('stings' in said);
  assert.deepEqual(Object.keys(said.stings), [...STINGS]);
  for (const [name, sound] of Object.entries(said.stings)) {
    assert.ok(Math.abs(heard(sound) + 20) < 1, `${name}: ${heard(sound)}`);
    const hits = sound[0].findIndex((value) => Math.abs(value) > 0.02) / RATE;
    assert.ok(hits >= 0 && hits < 0.25, `${name} hits after ${hits} s`);
  }
  assert.ok(!stingsOn('frost').some((name) => name.startsWith('air.')), 'only crystals sing');
});

test('a cached bow keeps the swell, pickup, duration and seat of each take', () => {
  const player = new Renderer(),
    plain: Note = { layer: 'pulse', player: 'bow', at: 0, note: 57, beats: 0.5, level: 0.2, pan: 0.21, swell: 0 },
    play = (renderer: Renderer, note: Note) => renderer.sound([note], 0.6, 1, 43),
    same = (first: Stereo, second: Stereo) =>
      first.every(
        (side, channel) =>
          side.length === second[channel]!.length && side.every((value, i) => value === second[channel]![i]),
      ),
    original = play(player, plain);
  // Change only one property at a time. The attack after a rest also differs from a unison slur.
  for (const change of [{ swell: 0.9 }, { fromPitch: -3 }, { fromPitch: 0 }, { pan: 0.23 }, { beats: 0.501 }]) {
    const next = { ...plain, ...change },
      wanted = play(new Renderer(), next);
    assert.ok(!same(original, wanted), JSON.stringify(change));
    assert.ok(same(play(player, next), wanted), JSON.stringify(change));
  }
  assert.ok(same(play(player, plain), original));
});

test('a changed ground revoices the same planet before the next part', (context) => {
  const composer = new Composer(),
    asked: Theme[] = [];
  // Capture the theme at the renderer boundary without synthesising two complete scores.
  context.mock.method(Renderer.prototype, 'part', (theme: Theme, _seed: number, index: number) => {
    asked.push(theme);
    return { index, seconds: 16 * theme.beat, layers: { bed: null, tune: null, pulse: null, fight: null, last: null } };
  });
  for (const [turn, ground] of (['crystal', 'frost', 'crystal'] as const).entries())
    composer.answer({ turn, planet: { ...planet, ground }, ask: 'part', index: 0, last: false });
  assert.deepEqual(asked, [themeOf(planet.id, 'crystal'), themeOf(planet.id, 'frost'), themeOf(planet.id, 'crystal')]);
});
