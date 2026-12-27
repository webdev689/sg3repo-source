// The page's score on a mission: the planet's music, its moments and its air, as they end, fail and start again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FromMusic, ToMusic } from '../music/composer.ts';
import type { Sting } from '../music/stings.ts';
import type { PlanetMusic } from '../platform/planetMusic.ts';
import { SOUNDS } from '../platform/soundSheet.ts';
import { AudioBank } from './audioBank.ts';
import type { AskMusic } from './soundThread.ts';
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

test('leaving a planet during decode releases its air without dropping the new recording', async () => {
  const { audio, load, files } = studio();
  const bank = new AudioBank(audio, load);
  const ice = bank.buffer('air/frost');
  bank.landscape('ocean');
  const waves = await bank.buffer('air/ocean');
  await ice;
  assert.ok(waves);
  assert.equal(bank.peek('air/frost'), undefined);
  bank.landscape('ocean');
  assert.equal(bank.peek('air/ocean'), waves);
  assert.deepEqual(files, ['air/frost', 'air/ocean']);
  assert.equal(bank.count, 1);
  bank.landscape();
  assert.equal(bank.count, 0);
  assert.equal(bank.peek('air/ocean'), undefined);
});

test('a mission loads only its own terrain soundscape', async () => {
  const { lab, score } = await mission((ask) => Promise.resolve(made(ask)));
  const environments = () => lab.files.filter((id) => id.startsWith('air/'));
  assert.deepEqual(environments(), ['air/spore']);
  score.planet({ ...planet, ground: 'crystal' });
  await settle();
  assert.deepEqual(environments(), ['air/spore', 'air/crystal']);
});

/** Play the actual transfer path with the clocked length expected by the home score. */
function crossing(fail = false, vessel = 115.2) {
  const { audio, context, load, voices } = studio();
  const decode = context.decodeAudioData.bind(context);
  context.decodeAudioData = async (bytes) => {
    const sound = await decode(bytes);
    const duration = sound.file === 'raum/transmit' ? 3.5 : sound.file === 'music/vessel' ? vessel : sound.duration;
    return { ...sound, duration, length: Math.round(duration * context.sampleRate) };
  };
  let attempts = 0;
  const score = new Score(
    (name) => {
      if (name === 'music/vessel') {
        attempts++;
        if (fail && attempts <= 2) return Promise.reject(Error('offline'));
      }
      return load(name);
    },
    (ask) => Promise.resolve(made(ask)),
  );
  score.unlock(audio);
  return {
    score,
    context,
    attempts: () => attempts,
    deck: () => voices.filter(({ buffer }) => buffer?.file === 'music/vessel'),
    board: () => {
      score.home('transmit');
      context.currentTime += 1.5;
      score.planet(null);
      score.cue('vessel');
    },
  };
}

test('only the scan back from a mission warms the deck and the cue reuses that decode', async () => {
  const { score, context, deck, attempts } = crossing();
  score.cue('vessel');
  await score.ready();
  assert.equal(deck()[0]!.offset, 0);
  score.home('transmit'); // Warp.
  score.planet(planet);
  score.home('transmit'); // Outbound.
  await settle();
  assert.equal(attempts(), 1);
  assert.equal(deck().length, 1);
  context.currentTime += 1.5;
  score.cue('planet.calm');
  await settle();
  context.currentTime += 11.13;
  score.home('transmit');
  await settle();
  assert.equal(attempts(), 2);
  assert.equal(deck().length, 1, 'the music waits until the scan covers the planet');
  context.currentTime += 1.5;
  score.planet(null);
  score.cue('vessel');
  await score.ready();
  assert.equal(attempts(), 2);
  assert.equal(deck().length, 2);
  assert.equal(deck()[1]!.offset, 0);
  assert.ok(Math.abs(deck()[1]!.startTime! - context.currentTime - 0.012) < 1e-6);
  score.pause(true);
  score.pause(false);
  score.cue('vessel');
  await score.ready();
  assert.equal(deck().length, 2);
  assert.equal(score.state().error, '');
});

test('the deck is warmed behind the title once it is said to come next, and the cue reuses that decode', async () => {
  const { score, deck, attempts } = crossing();
  score.cue('title');
  await score.ready();
  assert.equal(attempts(), 0, 'a new commander never needs it');
  score.fx('deck.next');
  await settle();
  assert.deepEqual([attempts(), deck().length], [1, 0]);
  score.cue('vessel');
  await score.ready();
  assert.deepEqual([attempts(), deck().length], [1, 1]);
});

test('the vessel answers each mission ending once, on the same downbeat as an ordinary return', async () => {
  const { score, context, deck, board } = crossing();
  for (const [ending, offset] of [
    ['mission.won', 38.4],
    ['mission.lost', 80],
  ] as const) {
    score.planet(planet);
    score.cue('planet.last');
    await settle();
    context.currentTime += 13.27;
    score.cue('planet.calm');
    score.fx(ending);
    await score.ready();
    board();
    score.fx('planet.cut'); // JobTrack leaves the finished run when the deck is made.
    score.pause(true);
    score.pause(false);
    await score.ready();
    const voice = deck().at(-1)!;
    assert.equal(voice.offset, offset);
    assert.ok(voice.loop);
    assert.ok(Math.abs(voice.startTime! - context.currentTime - 0.012) < 1e-6);
  }
  score.cue('terms');
  await score.ready();
  score.cue('vessel');
  await score.ready();
  assert.deepEqual(
    deck().map((voice) => voice.offset),
    [38.4, 80, 0],
  );
  assert.equal(score.state().error, '');
});

test('abandoning a retry or a new visit leaves no previous result on the bridge', async () => {
  const { score, deck, board } = crossing();
  for (const retry of [() => score.fx('planet.cut'), () => score.planet(planet)]) {
    score.planet(planet);
    score.cue('planet.calm');
    await settle();
    score.fx('mission.lost');
    retry();
    board();
    await score.ready();
  }
  assert.deepEqual(
    deck().map((voice) => voice.offset),
    [0, 0],
  );
});

test('a vessel recording of another length starts at the top even if the return point fits', async () => {
  const { score, deck, board } = crossing(false, 96);
  score.planet(planet);
  score.cue('planet.calm');
  await settle();
  score.fx('mission.won');
  board();
  await score.ready();
  assert.equal(deck()[0]!.offset, 0);
  assert.equal(score.state().error, '');
});

test('a failed deck prefetch stays silent and boarding retries the recording', async () => {
  const { score, deck, attempts } = crossing(true);
  score.planet(planet);
  score.cue('planet.fight');
  await settle();
  score.home('transmit');
  await settle();
  assert.equal(attempts(), 2);
  assert.equal(score.state().error, '');
  assert.equal(score.state().current, 'planet.fight');
  score.planet(null);
  score.cue('vessel');
  await score.ready();
  assert.equal(attempts(), 3);
  assert.equal(deck().length, 1);
  assert.equal(score.state().error, '');
});
