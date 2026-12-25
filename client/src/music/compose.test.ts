import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GROUNDS } from '../platform/planetMusic.ts';
import { part } from './arrange.ts';
import { type Layer, LAYERS, type Note, partBeats, phraseOf, sentence, under } from './compose.ts';
import { SECTIONS } from './sections.ts';
import { stingNotes, STINGS } from './stings.ts';
import { isBody } from './struck.ts';
import { SCALES, type Theme, themeOf } from './theme.ts';

const themes = ['briar', 'tern', 'ember', 'moth'].flatMap((id) => GROUNDS.map((ground) => themeOf(id, ground)));
const inKey = ({ tonic, scale }: Theme, note: number) =>
  (SCALES[scale] as readonly number[]).includes((((note - tonic) % 12) + 12) % 12);
/** Whether a player has notes to play, which a drum and a cymbal do not. */
const sings = (player: Note['player']) => player === 'piano' || isBody(player) || Object.hasOwn(SECTIONS, player);
const layer = (notes: readonly Note[], name: Layer) => notes.filter((note) => note.layer === name);

test('every note any player is given is in the planet key, in time and heard', () => {
  for (const theme of themes)
    for (let index = 0; index < 8; index++)
      for (const note of part(theme, 5, index, true)) {
        const told = `${theme.scale}, part ${index}: ${note.player} ${note.note} at ${note.at}`;
        assert.ok(note.at >= 0 && note.at < partBeats && note.beats > 0, told);
        assert.ok(note.level > 0 && note.level < 1 && Math.abs(note.pan) <= 1, told);
        if (sings(note.player)) assert.ok(inKey(theme, note.note), told);
      }
});

test('every part has a bed, a pulse and a fight; what the way out adds is there only once it is called', () => {
  for (const theme of themes)
    for (let index = 0; index < 6; index++) {
      const [quiet, end] = [part(theme, 9, index), part(theme, 9, index, true)];
      for (const name of LAYERS) if (name !== 'tune' && name !== 'last') assert.ok(layer(quiet, name).length, name);
      assert.equal(layer(quiet, 'last').length, 0);
      assert.ok(layer(end, 'last').length > 0);
      // The rest is the same with it as without it, so it can come in at any part.
      assert.deepEqual(
        end.filter((note) => note.layer !== 'last'),
        quiet,
      );
    }
});

test('it goes on without saying the same thing twice, on one mission or on two', () => {
  for (const theme of themes) {
    const told = Array.from({ length: 24 }, (_none, index) => JSON.stringify(part(theme, 3, index)));
    assert.equal(new Set(told).size, told.length);
    assert.notDeepEqual(
      [0, 1, 2, 3].map((index) => part(theme, 3, index)),
      [0, 1, 2, 3].map((index) => part(theme, 4, index)),
    );
    assert.deepEqual(part(theme, 3, 7), part(theme, 3, 7), 'one part is the same whenever it is asked for');
  }
});

test('the tune is said first, then shared round, with room left between', () => {
  for (const theme of themes)
    for (const seed of [1, 2, 3]) {
      const says = Array.from({ length: 33 }, (_none, index) => phraseOf(theme, seed, index).says);
      assert.equal(says[0], 'lead');
      for (const who of ['lead', 'reply', 'both', 'nobody'] as const) assert.ok(says.includes(who), who);
      for (let i = 2; i < says.length; i++)
        assert.ok(!(says[i] === says[i - 1] && says[i] === says[i - 2]), `${says[i]} three times running`);
    }
});

test('the quiet is as full as the soundtrack, and a second voice sings under every tune', () => {
  for (const theme of themes)
    for (let index = 0; index < 8; index++) {
      const quiet = part(theme, 5, index).filter((note) => note.layer === 'bed' || note.layer === 'tune');
      // The soundtrack's own quiet pieces have from 19 notes a bar (tools/stargrim/aboardScore.cjs.in).
      assert.ok(quiet.length / 4 > 12, `${theme.scale}, part ${index}: ${quiet.length / 4} a bar`);
      const phrase = phraseOf(theme, 5, index),
        tune = sentence(theme, phrase);
      for (const low of under(phrase, tune))
        for (const high of tune)
          if (high.at < low.at + low.beats && low.at < high.at + high.beats) assert.ok(low.step < high.step);
    }
});

test('no noise is heard in the quiet: no moving air, and cymbals only in a fight', () => {
  for (const theme of themes)
    for (let index = 0; index < 8; index++)
      for (const { layer: name, player } of part(theme, 5, index, true))
        if (name === 'bed' || name === 'tune') assert.ok(sings(player) || player === 'sub', `${name}: ${player}`);
});

test('held notes do not rub a half step apart, in the quiet or in a fight', () => {
  for (const mood of [
    ['bed', 'tune'],
    ['bed', 'pulse', 'fight', 'last'],
  ]) {
    let [rubs, beats] = [0, 0];
    for (const theme of themes)
      for (let index = 0; index < 4; index++) {
        const held = part(theme, 5, index, true).filter((note) => mood.includes(note.layer) && sings(note.player));
        beats += partBeats;
        for (const [i, low] of held.entries())
          for (const high of held.slice(i + 1)) {
            if (low.player === 'sub' || high.player === 'sub' || Math.abs(low.note - high.note) % 12 !== 1) continue;
            const both = Math.min(low.at + low.beats, high.at + high.beats) - Math.max(low.at, high.at);
            if (both > 0.6) rubs += both;
          }
      }
    assert.ok(rubs / beats < (mood.includes('fight') ? 0.02 : 0.15), `${mood.join()}: ${rubs / beats} of the time`);
  }
});

test('every moment of a mission is told in the planet key too', () => {
  for (const theme of themes)
    for (const name of STINGS) {
      const notes = stingNotes(theme, name);
      assert.ok(notes.length > 1, name);
      for (const { player, note } of notes)
        if (sings(player)) assert.ok(inKey(theme, note), `${name}, ${theme.scale}: ${player} ${note}`);
    }
});
