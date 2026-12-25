// The page's score on a mission: the planet's music, its moments and its air, as they end, fail and start again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FromMusic, ToMusic } from '../music/composer.ts';
import type { Sting } from '../music/stings.ts';
import type { PlanetMusic } from '../platform/planetMusic.ts';
import { SOUNDS } from '../platform/soundSheet.ts';
import type { AskMusic } from './musicThread.ts';
import { Score } from './score.ts';
import { studio } from './scoreForTests.ts';

const planet: PlanetMusic = { id: 'briar', ground: 'spore', seed: 1 };
const wave = (length: number) => [new Float32Array(length), new Float32Array(length)] as [Float32Array, Float32Array];
/** What the music's thread answers, its stings ten seconds long. */
const made = (ask: ToMusic): FromMusic =>
  ask.ask === 'part'
    ? {
        turn: ask.turn,
        part: {
          ...{ index: ask.index, seconds: 8 },
          layers: { bed: wave(64), tune: wave(64), pulse: wave(64), fight: wave(64), last: null },
        },
      }
    : {
        turn: ask.turn,
        stings: { 'mission.lost': wave(320_000), 'job.done': wave(64) } satisfies Partial<Record<Sting, unknown>>,
      };
const settle = async () => {
  for (let turn = 0; turn < 12; turn++) await new Promise((done) => setTimeout(done, 2));
};

/** A score on `planet` in the quiet, its music made by `ask`. */
async function mission(ask: AskMusic) {
  const lab = studio(),
    score = new Score(lab.load, ask);
  score.unlock(lab.audio);
  score.planet(planet);
  score.cue('planet.calm');
  await settle();
  /** What `act` started, by when it is told to stop. */
  const started = async (act: () => void) => {
    const before = lab.voices.length;
    lab.context.currentTime += 5;
    act();
    await settle();
    return lab.voices.slice(before);
  };
  return { lab, score, started };
}

test('a mission lost and begun again, or left, takes its last music with it', async () => {
  for (const leave of [(score: Score) => score.fx('planet.cut'), (score: Score) => score.planet(null)]) {
    const { lab, score, started } = await mission((ask) => Promise.resolve(made(ask)));
    const [lament] = await started(() => score.fx('mission.lost'));
    assert.equal(lament!.stopTime, undefined);
    lab.context.currentTime += 2;
    leave(score);
    assert.ok(lament!.stopTime! < lab.context.currentTime + 2, 'the lament plays on');
  }
});

test('leaving a planet ends what sounded there, and nothing else', async () => {
  const { score, started } = await mission((ask) => Promise.resolve(made(ask)));
  const [done] = await started(() => score.fx('job.done')),
    [step] = await started(() => score.fx('step'));
  score.planet(null);
  assert.ok(done!.stopTime !== undefined);
  assert.equal(step!.stopTime, undefined);
});

test('where the music cannot be made, the album plays and the old sounds warn', async (t) => {
  t.mock.method(console, 'warn', () => undefined);
  const { score, started } = await mission(() => Promise.reject(Error('no thread')));
  assert.equal(score.state().layers, 1, 'nothing stands in for the music');
  for (const name of ['wave', 'job.done', 'job.all'])
    assert.equal((await started(() => score.fx(name))).length, 1, `${name} is silent`);
});

test('the album takes over from music that breaks off partway through a mission', async (t) => {
  t.mock.method(console, 'warn', () => undefined);
  let asked = 0;
  const { score } = await mission((ask) => (asked++ ? Promise.reject(Error('gone')) : Promise.resolve(made(ask))));
  score.cue('planet.fight');
  await settle();
  assert.equal(score.state().layers, 1);
});

test('what stands in for a moment is a sound of the sheet', () => {
  for (const [name, { standIn }] of Object.entries(SOUNDS)) if (standIn) assert.ok(SOUNDS[standIn], name);
});
