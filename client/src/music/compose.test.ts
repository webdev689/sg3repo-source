import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GROUNDS } from '../platform/planetMusic.ts';
import { type Layer, LAYERS, type Note, part, partBeats, phraseOf } from './compose.ts';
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

test('every moment of a mission is told in the planet key too', () => {
  for (const theme of themes)
    for (const name of STINGS) {
      const notes = stingNotes(theme, name);
      assert.ok(notes.length > 1, name);
      for (const { player, note } of notes)
        if (sings(player)) assert.ok(inKey(theme, note), `${name}, ${theme.scale}: ${player} ${note}`);
    }
});
