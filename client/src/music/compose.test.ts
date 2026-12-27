import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GROUNDS } from '../platform/planetMusic.ts';
import { part } from './arrange.ts';
import { type Layer, LAYERS, type Note, PARTS, partBeats, phraseOf, sentence, under, voiced } from './compose.ts';
import { SECTIONS } from './sections.ts';
import { stingNotes, STINGS } from './stings.ts';
import { isBody, isDrum } from './struck.ts';
import { noteAt, SCALES, type Theme, themeOf } from './theme.ts';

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

test('all four parts of a chord survive a change of harmony, even in the highest register', () => {
  // The upper instrument in this phrase used to be given no pitch when the third voice rose too far.
  const example = themeOf('x0', 'spore');
  for (const theme of [example, ...themes])
    for (let index = 0; index < 8; index++) {
      const { chords } = phraseOf(theme, 3, index);
      for (const [low, high] of [
        [50, 76],
        [62, 86],
        [64, 88],
      ] as const)
        for (const [bar, notes] of voiced(theme, chords, low, high).entries()) {
          assert.equal(notes.length, 4);
          assert.ok(notes.every((note) => note >= low && note <= high));
          const colours = new Set(chords[bar]!.notes.map((step) => noteAt(theme, step) % 12));
          assert.deepEqual(new Set(notes.map((note) => note % 12)), colours);
          for (const [k, note] of notes.slice(0, 3).entries()) assert.ok(notes[k + 1]! - note >= (note < 55 ? 5 : 2));
        }
    }
  assert.ok(part(example, 3, 11).every(({ note }) => Number.isFinite(note)));
});

test('the quiet is as full as the soundtrack, and a second voice sings under every tune', () => {
  for (const theme of themes)
    for (let index = 0; index < 8; index++) {
      const quiet = part(theme, 5, index).filter((note) => note.layer === 'bed' || note.layer === 'tune');
      // The soundtrack's quiet pieces, as first arranged (tools/stargrim/aboardScore.cjs.in), have from 19 notes a bar.
      assert.ok(quiet.length / 4 > 12, `${theme.scale}, part ${index}: ${quiet.length / 4} a bar`);
      const phrase = phraseOf(theme, 5, Math.floor(index / PARTS)),
        tune = sentence(theme, phrase);
      for (const low of under(phrase, tune))
        for (const high of tune)
          if (high.at < low.at + low.beats && low.at < high.at + high.beats) assert.ok(low.step < high.step);
      if (phrase.says === 'nobody') continue;
      // Test what the players are actually given, after the tune and its answer have taken their octaves.
      const song = layer(quiet, 'tune'),
        melody = song.filter((note) => note.level > 0.2),
        harmony = song.filter((note) => note.pan === 0.3);
      assert.ok(melody.length && harmony.length);
      for (const low of harmony)
        for (const high of melody)
          if (high.at < low.at + low.beats && low.at < high.at + high.beats)
            assert.ok(low.note < high.note, `${low.player} crosses ${high.player} in ${theme.scale}`);
    }
});

test('a drum strikes once per mark and the way out plays between the fight’s drum hits', () => {
  for (const theme of themes)
    for (const index of [0, 1]) {
      const hits = part(theme, 3, index, true).filter(({ player }) => isDrum(player)),
        marks = hits.map(({ layer, player, at }) => `${layer} ${player} ${at.toFixed(5)}`);
      assert.equal(new Set(marks).size, marks.length);
      const fight = layer(hits, 'fight');
      for (const hit of layer(hits, 'last'))
        assert.ok(!fight.some((other) => other.player === hit.player && Math.abs(hit.at - other.at) < 1e-6));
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

test('the bright runs still climb, without piercing notes on planets in the highest keys', () => {
  for (const each of themes) {
    const theme = { ...each, tonic: 68 };
    for (const name of ['job.done', 'job.all', 'exit.here', 'mission.won'] as const) {
      const run = stingNotes(theme, name).filter(
        (note) => note.player === theme.glint && (name !== 'mission.won' || note.beats === 3),
      );
      assert.ok(run.length >= 4);
      assert.ok(run.at(-1)!.note <= 91);
      for (const [i, note] of run.slice(1).entries()) assert.ok(note.note > run[i]!.note);
    }
  }
});

test('each ground phrases the same starting notes differently and leaves air between its calls', () => {
  const theme = themeOf('briar', 'spore'),
    phrase = phraseOf(theme, 4, 0),
    rhythms = new Set<string>();
  for (const ground of GROUNDS) {
    const played = sentence({ ...theme, ground }, phrase);
    rhythms.add(played.map(({ at }) => at.toFixed(3)).join());
    for (const start of [0, 8, 16, 24]) {
      const call = played.filter(({ at }) => at >= start && at < start + 8),
        end = call.at(-1)!;
      assert.ok(call.length >= 2, ground);
      assert.ok(end.at + end.beats <= start + 7.51, ground);
    }
  }
  assert.equal(rhythms.size, GROUNDS.length);
});

test('the soloist joins notes within a breath and makes a new attack after a rest', () => {
  const theme = themeOf('rusk', 'cinder'),
    melody = layer(part(theme, 4, 0), 'tune').filter((note) => note.player === theme.lead && note.pan === -0.14);
  assert.ok(melody.length >= 4);
  assert.ok(melody.some((note) => note.fromPitch !== undefined));
  assert.ok(melody.filter((note) => note.fromPitch === undefined).length >= 2);
  for (const [index, note] of melody.entries()) {
    if (note.fromPitch === undefined) continue;
    assert.equal(note.note + note.fromPitch, melody[index - 1]!.note);
  }
});

test('each ground has its own harmonic path to the first cadence, in either of its keys', () => {
  const starts = new Set<string>();
  for (const ground of GROUNDS) {
    const scales = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const theme = themeOf('world' + i, ground);
      scales.add(theme.scale);
      const { chords } = phraseOf(theme, i, 0);
      assert.equal(chords[0]!.root, 0);
      assert.equal(chords.at(-1)!.root, 0);
      for (const { root } of chords) assert.equal(noteAt(theme, root + 4) - noteAt(theme, root), 7);
      starts.add(chords.map(({ root }) => root).join());
    }
    assert.equal(scales.size, 2);
  }
  assert.equal(starts.size, GROUNDS.length);
});

test('fighting strings and extraction answers have different rhythms on every ground', () => {
  for (const voice of ['fight', 'last'] as const) {
    const rhythms = new Set<string>();
    for (const ground of GROUNDS) {
      const theme = themeOf('briar', ground),
        bars = part(theme, 5, 0, true),
        times = layer(bars, voice)
          .filter(({ player }) => player === 'bow')
          .map((note) => note.at);
      assert.ok(
        times.length && times.every((beat) => Math.abs(beat * theme.grain - Math.round(beat * theme.grain)) < 1e-6),
      );
      rhythms.add(times.join());
      assert.equal(layer(bars, 'last').filter(({ player }) => player === 'bell').length, 1);
      assert.ok(layer(bars, 'pulse').every(({ player, at }) => player !== 'pin' || at % 4 > 3));
      assert.ok(layer(bars, 'tune').filter(({ player }) => player === theme.glint).length <= 4);
    }
    assert.equal(rhythms.size, GROUNDS.length, voice);
  }
});

test('the objective calls use the opening interval of the planet and the arrival resolves to its tonic', () => {
  for (const theme of themes) {
    const [first, leap] = stingNotes(theme, 'job.start');
    const opening = theme.tune.steps.slice(0, 2).map((step) => noteAt(theme, step));
    assert.equal(leap!.note - first!.note, opening[1]! - opening[0]!);
    const home = stingNotes(theme, 'exit.here').filter((note) => note.player === first!.player && note.pan === -0.16);
    assert.equal(home.length, 2);
    assert.equal(home[1]!.note % 12, theme.tonic % 12);
  }
});
